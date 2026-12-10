pub mod db;
mod error;
pub mod settings;

pub use error::AppError;

pub fn run() {
    // Reaching here means the WebView itself could not start (e.g. WebView2 missing), so there is
    // no window to show the error in. Task 10 routes this to the log file as well.
    if let Err(err) = tauri::Builder::default().run(tauri::generate_context!()) {
        eprintln!("ClipForge failed to start: {err}");
        std::process::exit(1);
    }
}
