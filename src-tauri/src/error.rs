//! Error type returned by every Tauri command.
//!
//! Serialized as `{ code, message }`. `code` is a stable contract: the frontend maps it to the
//! i18n key `error_<code>`, so never rename an existing code.

use serde::ser::SerializeStruct;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("file system error: {0}")]
    Io(#[from] std::io::Error),
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("database migration error: {0}")]
    Migration(#[from] rusqlite_migration::Error),
    #[error("invalid setting value: {0}")]
    InvalidSetting(String),
    /// Startup failed earlier; replays the original error's code and message.
    #[error("{message}")]
    Startup { code: &'static str, message: String },
    /// A command panicked; details are in the crash report, not sent to the frontend.
    #[error("internal error")]
    Internal,
}

/// Wraps every command body. Without it a panicking command never answers: the IPC request
/// drops, Tauri's JS retries over its fallback channel (running the command twice), then hangs.
pub fn guard<T>(body: impl FnOnce() -> Result<T, AppError>) -> Result<T, AppError> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(body)).unwrap_or(Err(AppError::Internal))
}

impl AppError {
    pub const fn code(&self) -> &'static str {
        match self {
            Self::Io(_) => "io",
            Self::Db(_) => "db",
            Self::Migration(_) => "db_migration",
            Self::InvalidSetting(_) => "invalid_setting",
            Self::Startup { code, .. } => code,
            Self::Internal => "internal",
        }
    }
}

impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        let mut st = s.serialize_struct("AppError", 2)?;
        st.serialize_field("code", self.code())?;
        st.serialize_field("message", &self.to_string())?;
        st.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn json(err: &AppError) -> serde_json::Value {
        serde_json::to_value(err).unwrap()
    }

    #[test]
    fn guard_turns_a_panic_into_an_internal_error() {
        let err = guard::<()>(|| panic!("boom")).unwrap_err();
        assert_eq!(err.code(), "internal");
        assert_eq!(guard(|| Ok(7)).unwrap(), 7);
    }

    #[test]
    fn serializes_to_code_and_message_only() {
        let v = json(&AppError::InvalidSetting("locale".into()));
        assert_eq!(v["code"], "invalid_setting");
        assert_eq!(v["message"], "invalid setting value: locale");
        assert_eq!(v.as_object().map(|o| o.len()), Some(2));
    }

    #[test]
    fn io_errors_have_a_stable_code() {
        let err = AppError::from(std::io::Error::other("disk full"));
        assert_eq!(err.code(), "io");
        assert_eq!(json(&err)["message"], "file system error: disk full");
    }
}
