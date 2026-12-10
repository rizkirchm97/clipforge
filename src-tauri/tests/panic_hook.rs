//! Own test binary: the panic hook is process-global.
mod common;

use clipforge_lib::logging;
use common::TempDir;

#[test]
fn a_panic_writes_a_sanitized_crash_report_and_still_unwinds() {
    let tmp = TempDir::new("panic-hook");
    let home = tmp.0.join("home-of-alice");
    logging::install_panic_hook(tmp.0.clone(), Some(home.clone()));

    let secret = home.join("Videos").join("private.mp4");
    let result = std::panic::catch_unwind(|| panic!("cannot open {}", secret.display()));

    assert!(result.is_err(), "the hook must not swallow the panic");
    let reports: Vec<_> = std::fs::read_dir(&tmp.0)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|x| x == "json"))
        .collect();
    assert_eq!(reports.len(), 1, "{reports:?}");
    let text = std::fs::read_to_string(&reports[0]).unwrap();
    let json: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert!(json["message"].as_str().unwrap().contains("private.mp4"));
    assert!(!text.contains("home-of-alice"), "{text}");
    assert_eq!(json["appVersion"], env!("CARGO_PKG_VERSION"));
}
