pub fn run() {
    // Task 4 replaces this with proper error reporting; a failed boot has no window to show it in.
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running ClipForge");
}
