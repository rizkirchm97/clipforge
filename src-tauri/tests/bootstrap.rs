mod common;

use clipforge_lib::bootstrap::{AppState, Route};
use clipforge_lib::{AppError, settings};
use common::TempDir;

#[test]
fn fresh_install_has_no_locale_opt_out_and_starts_at_login() {
    let tmp = TempDir::new("boot-fresh");
    let state = AppState::init(&tmp.0);

    let boot = state.bootstrap().unwrap();

    assert_eq!(boot.locale, None);
    assert!(!boot.crash_report_opt_in);
    assert_eq!(boot.route, Route::Login);
    let json = serde_json::to_value(&boot).unwrap();
    assert_eq!(json["route"], "login");
    assert_eq!(json["crashReportOptIn"], false);
}

#[test]
fn saved_settings_are_returned() {
    let tmp = TempDir::new("boot-saved");
    let state = AppState::init(&tmp.0);
    state
        .with_db(|conn| {
            settings::set(conn, "locale", "en")?;
            settings::set(conn, "crash_report_opt_in", &true)
        })
        .unwrap();

    let boot = state.bootstrap().unwrap();

    assert_eq!(boot.locale.as_deref(), Some("en"));
    assert!(boot.crash_report_opt_in);
}

#[test]
fn unusable_data_dir_fails_bootstrap_with_original_code_instead_of_panicking() {
    let tmp = TempDir::new("boot-broken");
    std::fs::create_dir_all(&tmp.0).unwrap();
    let not_a_dir = tmp.0.join("blocker");
    std::fs::write(&not_a_dir, b"a file where the data dir should be").unwrap();

    let state = AppState::init(&not_a_dir);
    let err = state.bootstrap().unwrap_err();

    assert_eq!(err.code(), "io");
    assert!(matches!(err, AppError::Startup { .. }));
}

#[test]
fn set_locale_persists_supported_locales_only() {
    let tmp = TempDir::new("boot-locale");
    let state = AppState::init(&tmp.0);

    state.set_locale("id").unwrap();
    assert_eq!(state.bootstrap().unwrap().locale.as_deref(), Some("id"));

    let err = state.set_locale("de").unwrap_err();
    assert_eq!(err.code(), "invalid_setting");
    assert_eq!(state.bootstrap().unwrap().locale.as_deref(), Some("id"));
}

#[test]
fn crash_report_opt_in_is_persisted() {
    let tmp = TempDir::new("boot-optin");
    let state = AppState::init(&tmp.0);

    state.set_crash_report_opt_in(true).unwrap();
    assert!(state.bootstrap().unwrap().crash_report_opt_in);
    state.set_crash_report_opt_in(false).unwrap();
    assert!(!state.bootstrap().unwrap().crash_report_opt_in);
}
