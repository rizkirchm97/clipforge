//! File logging and local crash reports. Nothing in this module touches the network:
//! sending an opted-in crash report is the license-server module's job.

use std::backtrace::Backtrace;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tracing_appender::non_blocking::WorkerGuard;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::EnvFilter;

use crate::AppError;

/// Daily `clipforge.<date>.log` files, last 7 kept. Level from `CLIPFORGE_LOG` (default `info`).
/// The returned guard flushes buffered lines on drop: keep it alive for the whole app.
pub fn init(log_dir: &Path) -> Result<WorkerGuard, AppError> {
    // The appender prunes old files before it creates the folder, which prints an error on first run.
    std::fs::create_dir_all(log_dir)?;
    let appender = RollingFileAppender::builder()
        .rotation(Rotation::DAILY)
        .filename_prefix("clipforge")
        .filename_suffix("log")
        .max_log_files(7)
        .build(log_dir)
        .map_err(|e| AppError::Io(std::io::Error::other(e)))?;
    let (writer, guard) = tracing_appender::non_blocking(appender);
    let filter =
        EnvFilter::try_from_env("CLIPFORGE_LOG").unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt()
        .with_writer(writer)
        .with_ansi(false)
        .with_env_filter(filter)
        .try_init()
        .map_err(|e| AppError::Io(std::io::Error::other(e)))?;
    Ok(guard)
}

/// Replaces the user's home directory with `~` so reports never carry the account name.
pub fn sanitize(text: &str, home: Option<&Path>) -> String {
    let Some(home) = home.and_then(Path::to_str).filter(|h| !h.is_empty()) else {
        return text.to_owned();
    };
    let backslash = home.replace('/', "\\");
    let slash = home.replace('\\', "/");
    text.replace(&backslash, "~").replace(&slash, "~")
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashReport {
    pub app_version: &'static str,
    pub os: &'static str,
    pub arch: &'static str,
    pub timestamp_ms: u128,
    pub message: String,
    pub location: Option<String>,
    pub backtrace: String,
}

impl CrashReport {
    pub fn new(
        message: String,
        location: Option<String>,
        backtrace: String,
        home: Option<&Path>,
        timestamp_ms: u128,
    ) -> Self {
        Self {
            app_version: env!("CARGO_PKG_VERSION"),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            timestamp_ms,
            message: sanitize(&message, home),
            location: location.map(|l| sanitize(&l, home)),
            backtrace: sanitize(&backtrace, home),
        }
    }
}

pub fn write_crash_report(dir: &Path, report: &CrashReport) -> std::io::Result<PathBuf> {
    std::fs::create_dir_all(dir)?;
    let path = dir.join(format!("crash-{}.json", report.timestamp_ms));
    let json = serde_json::to_vec_pretty(report).map_err(std::io::Error::other)?;
    std::fs::write(&path, json)?;
    Ok(path)
}

/// Every panic also leaves a local JSON report next to the logs; the default hook still runs.
pub fn install_panic_hook(log_dir: PathBuf, home: Option<PathBuf>) {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let payload = info.payload();
        let message = payload
            .downcast_ref::<&str>()
            .map(|s| (*s).to_owned())
            .or_else(|| payload.downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "non-string panic payload".to_owned());
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis());
        let report = CrashReport::new(
            message,
            info.location().map(ToString::to_string),
            Backtrace::force_capture().to_string(),
            home.as_deref(),
            now,
        );
        match write_crash_report(&log_dir, &report) {
            Ok(_) => tracing::error!(message = %report.message, "panic; crash report written"),
            Err(e) => eprintln!("could not write crash report: {e}"),
        }
        previous(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOME: &str = r"C:\Users\alice";

    #[test]
    fn sanitize_replaces_home_in_both_slash_styles() {
        let home = Path::new(HOME);
        assert_eq!(
            sanitize(r"open C:\Users\alice\Videos\x.mp4 failed", Some(home)),
            r"open ~\Videos\x.mp4 failed"
        );
        assert_eq!(
            sanitize("at C:/Users/alice/src/x.rs:1", Some(home)),
            "at ~/src/x.rs:1"
        );
        assert_eq!(sanitize("no paths here", Some(home)), "no paths here");
        assert_eq!(sanitize(r"C:\Users\alice\x", None), r"C:\Users\alice\x");
    }

    #[test]
    fn crash_report_sanitizes_every_text_field() {
        let report = CrashReport::new(
            r"cannot open C:\Users\alice\a.db".into(),
            Some(r"C:\Users\alice\src\db.rs:10:5".into()),
            r"0: C:\Users\alice\src\main.rs".into(),
            Some(Path::new(HOME)),
            42,
        );

        let json = serde_json::to_string(&report).unwrap();
        assert!(!json.contains("alice"), "{json}");
        assert_eq!(report.app_version, env!("CARGO_PKG_VERSION"));
        assert_eq!(report.timestamp_ms, 42);
    }

    #[test]
    fn crash_report_is_written_as_json_in_the_log_dir() {
        let dir = std::env::temp_dir().join(format!("clipforge-crash-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let report = CrashReport::new("boom".into(), None, String::new(), None, 7);

        let path = write_crash_report(&dir, &report).unwrap();

        assert_eq!(
            path.file_name().and_then(|n| n.to_str()),
            Some("crash-7.json")
        );
        let back: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(back["message"], "boom");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
