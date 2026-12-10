//! Typed access to the `settings` table. Values are stored as JSON text.

use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::AppError;

pub fn get<T: DeserializeOwned>(conn: &Connection, key: &str) -> Result<Option<T>, AppError> {
    let raw: Option<String> = conn
        .query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
            row.get(0)
        })
        .optional()?;
    raw.map(|json| {
        serde_json::from_str(&json).map_err(|_| AppError::InvalidSetting(key.to_owned()))
    })
    .transpose()
}

pub fn set<T: Serialize + ?Sized>(conn: &Connection, key: &str, value: &T) -> Result<(), AppError> {
    let json =
        serde_json::to_string(value).map_err(|_| AppError::InvalidSetting(key.to_owned()))?;
    conn.execute(
        "INSERT INTO settings(key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, json),
    )?;
    Ok(())
}
