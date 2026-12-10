//! App startup: opens the database and answers the frontend's first question, "where do I go?".
//! A failed startup never panics: the window still opens and `app_bootstrap` returns the error,
//! which the frontend shows as a "failed to start" screen.

use std::path::Path;
use std::sync::{Mutex, PoisonError};

use rusqlite::Connection;
use serde::Serialize;

use crate::error::guard;
use crate::{AppError, db, settings};

/// Must match `locales` in project.inlang/settings.json.
pub const LOCALES: &[&str] = &["en", "id"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Route {
    Login,
    Onboarding,
    Workspace,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub locale: Option<String>,
    pub crash_report_opt_in: bool,
    pub route: Route,
}

pub struct AppState {
    /// AppError is not Clone, so a startup failure is kept as its (code, message).
    db: Result<Mutex<Connection>, (&'static str, String)>,
}

impl AppState {
    pub fn init(data_dir: &Path) -> Self {
        let db = db::open(&data_dir.join("clipforge.db"))
            .map(Mutex::new)
            .map_err(|e| {
                tracing::error!(code = e.code(), "database unavailable at startup: {e}");
                (e.code(), e.to_string())
            });
        Self { db }
    }

    pub fn failed(err: &AppError) -> Self {
        Self {
            db: Err((err.code(), err.to_string())),
        }
    }

    pub fn with_db<T>(
        &self,
        f: impl FnOnce(&Connection) -> Result<T, AppError>,
    ) -> Result<T, AppError> {
        match &self.db {
            // A panic elsewhere while holding the lock leaves the connection itself intact.
            Ok(conn) => f(&conn.lock().unwrap_or_else(PoisonError::into_inner)),
            Err((code, message)) => Err(AppError::Startup {
                code,
                message: message.clone(),
            }),
        }
    }

    pub fn set_locale(&self, locale: &str) -> Result<(), AppError> {
        if !LOCALES.contains(&locale) {
            return Err(AppError::InvalidSetting("locale".to_owned()));
        }
        self.with_db(|conn| settings::set(conn, "locale", locale))
    }

    pub fn set_crash_report_opt_in(&self, enabled: bool) -> Result<(), AppError> {
        self.with_db(|conn| settings::set(conn, "crash_report_opt_in", &enabled))
    }

    pub fn bootstrap(&self) -> Result<Bootstrap, AppError> {
        self.with_db(|conn| {
            Ok(Bootstrap {
                locale: settings::get(conn, "locale")?,
                crash_report_opt_in: settings::get(conn, "crash_report_opt_in")?.unwrap_or(false),
                // licensing / onboarding decide the real route once they exist.
                route: Route::Login,
            })
        })
    }
}

#[tauri::command]
pub async fn app_bootstrap(state: tauri::State<'_, AppState>) -> Result<Bootstrap, AppError> {
    guard(|| state.bootstrap())
}

#[tauri::command]
pub async fn set_locale(state: tauri::State<'_, AppState>, locale: String) -> Result<(), AppError> {
    guard(|| state.set_locale(&locale))
}

#[tauri::command]
pub async fn set_crash_report_opt_in(
    state: tauri::State<'_, AppState>,
    enabled: bool,
) -> Result<(), AppError> {
    guard(|| state.set_crash_report_opt_in(enabled))
}

/// Debug builds only: proves the panic hook writes a crash report.
#[cfg(debug_assertions)]
#[tauri::command]
pub async fn debug_panic() -> Result<(), AppError> {
    guard(|| panic!("debug_panic invoked"))
}
