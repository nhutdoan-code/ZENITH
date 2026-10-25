import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname, "..", "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, "zenith.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  unique_key TEXT,
  created_at TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ledger_unique ON ledger(user_id, unique_key) WHERE unique_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ledger_user ON ledger(user_id, created_at);
CREATE TABLE IF NOT EXISTS hot (story_id TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (story_id, day));
CREATE TABLE IF NOT EXISTS reads (user_id TEXT NOT NULL, story_id TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, story_id));
CREATE TABLE IF NOT EXISTS unlocks (user_id TEXT NOT NULL, chapter_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, chapter_id));
CREATE TABLE IF NOT EXISTS point_profiles (user_id TEXT PRIMARY KEY, data TEXT NOT NULL);
`);

const qGet = db.prepare("SELECT value FROM kv WHERE key = ?");
const qSet = db.prepare("INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at");
const qDel = db.prepare("DELETE FROM kv WHERE key = ?");
const qChanged = db.prepare("SELECT key FROM kv WHERE updated_at > ?");

export function kvGet(key, fallback = null) {
  const row = qGet.get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}
export const kvHas = (key) => !!qGet.get(key);
export const kvSet = (key, value) => qSet.run(key, JSON.stringify(value), Date.now());
export const kvDelete = (key) => qDel.run(key);
export const kvChangedKeys = (since) => qChanged.all(since).map((r) => r.key);

// Múi giờ tính "ngày" (điểm danh, độ hot): mặc định giờ Việt Nam
export const APP_TZ = process.env.APP_TZ || "Asia/Ho_Chi_Minh";
export const dayOf = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: APP_TZ });
export const monthOf = (d = new Date()) => dayOf(d).slice(0, 7);
