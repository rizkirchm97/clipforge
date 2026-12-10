//! Local SQLite database: one file in the local app-data dir, WAL mode, migrations on open.
//! Each module appends its own migration to `MIGRATIONS_SLICE`; never edit a shipped one.

use std::path::Path;
use std::time::Duration;

use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

use crate::AppError;

const MIGRATIONS_SLICE: &[M<'_>] = &[M::up(include_str!("../migrations/0001_init.sql"))];
const MIGRATIONS: Migrations<'_> = Migrations::from_slice(MIGRATIONS_SLICE);

pub const LATEST_VERSION: u32 = MIGRATIONS_SLICE.len() as u32;

pub fn open(path: &Path) -> Result<Connection, AppError> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut conn = Connection::open(path)?;
    // Later modules open a second connection for background jobs; wait instead of failing.
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.pragma_update_and_check(None, "journal_mode", "WAL", |row| row.get::<_, String>(0))?;
    conn.pragma_update(None, "foreign_keys", true)?;
    MIGRATIONS.to_latest(&mut conn)?;
    Ok(conn)
}

pub fn schema_version(conn: &Connection) -> Result<u32, AppError> {
    Ok(conn.pragma_query_value(None, "user_version", |row| row.get(0))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_apply_cleanly_one_by_one() {
        assert!(MIGRATIONS.validate().is_ok());
    }
}
