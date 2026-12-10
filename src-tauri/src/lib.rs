pub mod bootstrap;
pub mod db;
mod error;
pub mod logging;
pub mod settings;

pub use error::AppError;

use tauri::Manager;

/// Keeps the non-blocking log writer alive (and flushing) for the app's lifetime.
struct LogGuard(#[allow(dead_code)] tracing_appender::non_blocking::WorkerGuard);

/// Debug builds only: E2E tests point the app at a throwaway folder instead of the real data.
fn data_dir_override() -> Option<std::path::PathBuf> {
    #[cfg(debug_assertions)]
    return std::env::var_os("CLIPFORGE_DATA_DIR").map(Into::into);
    #[cfg(not(debug_assertions))]
    None
}

pub fn run() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Logging first, so a failing database open below is recorded.
            let override_dir = data_dir_override();
            let log_dir = match &override_dir {
                Some(dir) => Ok(dir.join("logs")),
                None => app.path().app_log_dir(),
            };
            match log_dir {
                Ok(dir) => {
                    logging::install_panic_hook(dir.clone(), app.path().home_dir().ok());
                    match logging::init(&dir) {
                        Ok(guard) => {
                            app.manage(LogGuard(guard));
                        }
                        Err(e) => eprintln!("file logging disabled: {e}"),
                    }
                }
                Err(e) => eprintln!("no log directory, logging disabled: {e}"),
            }
            tracing::info!(version = env!("CARGO_PKG_VERSION"), "ClipForge starting");

            let data_dir = match override_dir {
                Some(dir) => Ok(dir),
                None => app.path().app_local_data_dir(),
            };
            let state = match data_dir {
                Ok(dir) => bootstrap::AppState::init(&dir),
                Err(e) => bootstrap::AppState::failed(&AppError::Io(std::io::Error::other(e))),
            };
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap::app_bootstrap,
            bootstrap::set_locale,
            bootstrap::set_crash_report_opt_in,
            #[cfg(debug_assertions)]
            bootstrap::debug_panic,
        ])
        .run(tauri::generate_context!());

    // Reaching here means the WebView itself could not start (e.g. WebView2 missing), so there is
    // no window to show the error in.
    if let Err(err) = result {
        tracing::error!("ClipForge failed to start: {err}");
        eprintln!("ClipForge failed to start: {err}");
        std::process::exit(1);
    }
}
