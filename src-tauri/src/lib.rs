pub mod bootstrap;
pub mod db;
mod error;
pub mod settings;

pub use error::AppError;

use tauri::Manager;

pub fn run() {
    let result = tauri::Builder::default()
        .setup(|app| {
            let state = match app.path().app_local_data_dir() {
                Ok(dir) => bootstrap::AppState::init(&dir),
                Err(e) => bootstrap::AppState::failed(&AppError::Io(std::io::Error::other(e))),
            };
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap::app_bootstrap,
            bootstrap::set_locale
        ])
        .run(tauri::generate_context!());

    // Reaching here means the WebView itself could not start (e.g. WebView2 missing), so there is
    // no window to show the error in. Task 10 routes this to the log file as well.
    if let Err(err) = result {
        eprintln!("ClipForge failed to start: {err}");
        std::process::exit(1);
    }
}
