import Database from "better-sqlite3";

export function openDb(file = ":memory:") {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      secret_hash TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      tz TEXT NOT NULL DEFAULT 'Africa/Cairo',
      meds_json TEXT NOT NULL DEFAULT '[]',
      synced_at INTEGER,
      code TEXT,
      code_expires INTEGER
    );
    CREATE INDEX IF NOT EXISTS patients_code ON patients(code);
    CREATE TABLE IF NOT EXISTS relatives (
      id TEXT PRIMARY KEY,
      secret_hash TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      fcm_token TEXT
    );
    CREATE TABLE IF NOT EXISTS links (
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      relative_id TEXT NOT NULL REFERENCES relatives(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (patient_id, relative_id)
    );
    CREATE TABLE IF NOT EXISTS taken (
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      dose_key TEXT NOT NULL,
      taken_at INTEGER NOT NULL,
      PRIMARY KEY (patient_id, dose_key)
    );
    CREATE TABLE IF NOT EXISTS med_seen (
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      slot TEXT NOT NULL,
      first_seen INTEGER NOT NULL,
      PRIMARY KEY (patient_id, slot)
    );
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      dose_key TEXT NOT NULL,
      med_name TEXT NOT NULL,
      dose TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      reason TEXT,
      reason_note TEXT,
      reason_at INTEGER,
      resolved_at INTEGER,
      UNIQUE (patient_id, dose_key)
    );
  `);
  return db;
}
