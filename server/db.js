import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_URL || 'file:tagalog.db',
  authToken: process.env.TURSO_AUTH_TOKEN || undefined,
});

export async function initDb() {
  await db.execute(`CREATE TABLE IF NOT EXISTS songs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    artist TEXT,
    lyrics TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT UNIQUE NOT NULL,
    english TEXT,
    part_of_speech TEXT,
    frequency INTEGER DEFAULT 0,
    difficulty REAL DEFAULT 0.5,
    skipped INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS song_words (
    song_id INTEGER REFERENCES songs(id),
    word_id INTEGER REFERENCES words(id),
    count INTEGER DEFAULT 1,
    PRIMARY KEY (song_id, word_id)
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS user_progress (
    word_id INTEGER PRIMARY KEY REFERENCES words(id),
    correct INTEGER DEFAULT 0,
    incorrect INTEGER DEFAULT 0,
    last_seen DATETIME
  )`);

  // Migrations
  try {
    await db.execute('ALTER TABLE words ADD COLUMN skipped INTEGER DEFAULT 0');
  } catch { /* column already exists */ }
  try {
    await db.execute('ALTER TABLE songs ADD COLUMN active INTEGER DEFAULT 1');
  } catch { /* column already exists */ }
  try {
    await db.execute('ALTER TABLE songs ADD COLUMN url TEXT');
  } catch { /* exists */ }
  try {
    await db.execute('ALTER TABLE songs ADD COLUMN lyrics_translated TEXT');
  } catch { /* exists */ }
}

export default db;
