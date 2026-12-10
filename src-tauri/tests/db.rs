mod common;

use clipforge_lib::{AppError, db, settings};
use common::TempDir;

#[test]
fn fresh_db_creates_parent_dir_and_reaches_latest_schema_with_wal() {
    let tmp = TempDir::new("fresh");
    let path = tmp.0.join("nested").join("clipforge.db");

    let conn = db::open(&path).unwrap();

    assert!(path.exists());
    assert_eq!(db::schema_version(&conn).unwrap(), db::LATEST_VERSION);
    let mode: String = conn
        .query_row("PRAGMA journal_mode", [], |r| r.get(0))
        .unwrap();
    assert_eq!(mode, "wal");
    let fk: i64 = conn
        .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
        .unwrap();
    assert_eq!(fk, 1);
}

#[test]
fn reopening_is_idempotent_and_keeps_data() {
    let tmp = TempDir::new("reopen");
    let path = tmp.0.join("clipforge.db");

    {
        let conn = db::open(&path).unwrap();
        settings::set(&conn, "locale", &"id").unwrap();
    }
    let conn = db::open(&path).unwrap();

    assert_eq!(db::schema_version(&conn).unwrap(), db::LATEST_VERSION);
    assert_eq!(
        settings::get::<String>(&conn, "locale").unwrap().as_deref(),
        Some("id")
    );
}

#[test]
fn settings_round_trip_typed_values() {
    let tmp = TempDir::new("settings");
    let conn = db::open(&tmp.0.join("clipforge.db")).unwrap();

    assert_eq!(
        settings::get::<bool>(&conn, "crash_report_opt_in").unwrap(),
        None
    );
    settings::set(&conn, "crash_report_opt_in", &true).unwrap();
    assert_eq!(
        settings::get::<bool>(&conn, "crash_report_opt_in").unwrap(),
        Some(true)
    );
    settings::set(&conn, "crash_report_opt_in", &false).unwrap();
    assert_eq!(
        settings::get::<bool>(&conn, "crash_report_opt_in").unwrap(),
        Some(false)
    );
}

#[test]
fn corrupt_setting_value_is_an_error_not_a_panic() {
    let tmp = TempDir::new("corrupt");
    let conn = db::open(&tmp.0.join("clipforge.db")).unwrap();
    conn.execute(
        "INSERT INTO settings(key, value) VALUES ('crash_report_opt_in', 'not json')",
        [],
    )
    .unwrap();

    let err = settings::get::<bool>(&conn, "crash_report_opt_in").unwrap_err();

    assert!(matches!(err, AppError::InvalidSetting(_)), "{err:?}");
}
