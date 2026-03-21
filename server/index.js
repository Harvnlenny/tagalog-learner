import express from 'express';
import cors from 'cors';
import axios from 'axios';
import * as cheerio from 'cheerio';
import db, { initDb } from './db.js';

const app = express();
app.use(cors());
app.use(express.json());

// Scrape lyrics from a URL
async function scrapeUrl(url) {
  const res = await axios.get(url, {
    timeout: 10000,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TagalogLearner/1.0)' },
  });
  const $ = cheerio.load(res.data);
  const selectors = [
    '.ltf', '.lyrics-body', '#lyrics-body-text', '.lyric-body-text',
    '.lyrics', '[class*="Lyrics__Container"]', '.songtext-container',
    '.song-text', '[data-lyrics-container]',
  ];
  for (const sel of selectors) {
    const el = $(sel).first();
    if (el.length) {
      el.find('br').replaceWith('\n');
      const text = el.text().trim();
      if (text.length > 50) return text;
    }
  }
  throw new Error('Could not find lyrics on that page. Try pasting the lyrics manually.');
}

async function fetchLyrics(artist, title) {
  const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
  const res = await axios.get(url, { timeout: 8000 });
  return res.data.lyrics;
}

function extractWords(lyrics) {
  return lyrics
    .toLowerCase()
    .replace(/[^a-zA-ZàáâãäåæçèéêëìíîïñòóôõöùúûüÑÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜ\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1);
}

function scoreDifficulty(word) {
  const syllables = word.replace(/[^aeiouAEIOU]/g, '').length || 1;
  return Math.min(1, (syllables * 0.15) + (word.length * 0.03));
}

async function googleTranslate(word) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=tl&tl=en&dt=t&q=${encodeURIComponent(word)}`;
  const res = await axios.get(url, { timeout: 6000 });
  return res.data?.[0]?.[0]?.[0] || null;
}

// POST /api/songs
app.post('/api/songs', async (req, res) => {
  const { title, artist, lyrics: manualLyrics, url } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });

  let lyrics = manualLyrics;

  if (!lyrics && url) {
    try { lyrics = await scrapeUrl(url); }
    catch (e) { return res.status(422).json({ error: e.message }); }
  }

  if (!lyrics && artist) {
    try { lyrics = await fetchLyrics(artist, title); }
    catch (e) { return res.status(422).json({ error: 'Lyrics not found. Try pasting them or provide a URL.' }); }
  }

  if (!lyrics) return res.status(422).json({ error: 'Provide a URL, artist name, or paste lyrics directly.' });

  const existing = await db.execute({ sql: 'SELECT id FROM songs WHERE title = ?', args: [title] });
  if (existing.rows.length > 0) return res.status(409).json({ error: 'Song already exists.' });

  const songResult = await db.execute({
    sql: 'INSERT INTO songs (title, artist, lyrics, url) VALUES (?, ?, ?, ?)',
    args: [title, artist || null, lyrics, url || null],
  });
  const songId = Number(songResult.lastInsertRowid);

  const words = extractWords(lyrics);
  const wordCounts = {};
  words.forEach(w => { wordCounts[w] = (wordCounts[w] || 0) + 1; });

  for (const [word, count] of Object.entries(wordCounts)) {
    await db.execute({
      sql: `INSERT INTO words (word, frequency, difficulty)
            VALUES (?, ?, ?)
            ON CONFLICT(word) DO UPDATE SET frequency = frequency + excluded.frequency`,
      args: [word, count, scoreDifficulty(word)],
    });
    await db.execute({
      sql: `INSERT INTO song_words (song_id, word_id, count)
            VALUES (?, (SELECT id FROM words WHERE word = ?), ?)
            ON CONFLICT DO NOTHING`,
      args: [songId, word, count],
    });
  }

  res.json({ songId, wordCount: Object.keys(wordCounts).length });
});

// GET /api/songs
app.get('/api/songs', async (req, res) => {
  const result = await db.execute('SELECT id, title, artist, active, url, lyrics_translated, created_at, CASE WHEN lyrics IS NOT NULL AND lyrics != \'\' THEN 1 ELSE 0 END as has_lyrics FROM songs');
  res.json(result.rows);
});

// PATCH /api/songs/:id/active — toggle active state
app.patch('/api/songs/:id/active', async (req, res) => {
  const { active } = req.body;
  await db.execute({ sql: 'UPDATE songs SET active = ? WHERE id = ?', args: [active ? 1 : 0, req.params.id] });
  res.json({ ok: true });
});

// DELETE /api/songs/:id
app.delete('/api/songs/:id', async (req, res) => {
  const { id } = req.params;
  await db.execute({ sql: 'DELETE FROM song_words WHERE song_id = ?', args: [id] });
  await db.execute({ sql: 'DELETE FROM songs WHERE id = ?', args: [id] });
  res.json({ ok: true });
});

// GET /api/songs/:id — full song data including lyrics
app.get('/api/songs/:id', async (req, res) => {
  const result = await db.execute({ sql: 'SELECT * FROM songs WHERE id = ?', args: [req.params.id] });
  if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
});

// POST /api/songs/:id/translate-lyrics
app.post('/api/songs/:id/translate-lyrics', async (req, res) => {
  const songResult = await db.execute({ sql: 'SELECT * FROM songs WHERE id = ?', args: [req.params.id] });
  if (songResult.rows.length === 0) return res.status(404).json({ error: 'Not found' });
  const song = songResult.rows[0];

  // Return cached translation if available
  if (song.lyrics_translated) {
    return res.json({ lyrics_translated: song.lyrics_translated });
  }

  if (!song.lyrics) return res.status(422).json({ error: 'No lyrics to translate' });

  const lines = song.lyrics.split('\n');
  const translated = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      translated.push('');
      continue;
    }
    try {
      const eng = await googleTranslate(trimmed);
      translated.push(eng || '');
      await new Promise(r => setTimeout(r, 120));
    } catch {
      translated.push('');
    }
  }

  const lyrics_translated = translated.join('\n');
  await db.execute({
    sql: 'UPDATE songs SET lyrics_translated = ? WHERE id = ?',
    args: [lyrics_translated, req.params.id],
  });

  res.json({ lyrics_translated });
});

// GET /api/stats
app.get('/api/stats', async (req, res) => {
  const songStats = await db.execute('SELECT COUNT(*) as total, SUM(active) as active FROM songs');
  const wordStats = await db.execute(`
    SELECT COUNT(DISTINCT w.id) as count FROM words w
    INNER JOIN song_words sw ON sw.word_id = w.id
    INNER JOIN songs s ON s.id = sw.song_id
    WHERE w.skipped = 0 AND s.active = 1
  `);
  res.json({
    totalSongs: Number(songStats.rows[0].total),
    activeSongs: Number(songStats.rows[0].active),
    wordCount: Number(wordStats.rows[0].count),
  });
});

// GET /api/words — only from active songs
app.get('/api/words', async (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  const offset = parseInt(req.query.offset) || 0;
  const sort = ['frequency', 'difficulty', 'word'].includes(req.query.sort) ? req.query.sort : 'frequency';
  const result = await db.execute({
    sql: `SELECT DISTINCT w.* FROM words w
          INNER JOIN song_words sw ON sw.word_id = w.id
          INNER JOIN songs s ON s.id = sw.song_id
          WHERE w.skipped = 0 AND s.active = 1
          ORDER BY w.${sort} DESC LIMIT ? OFFSET ?`,
    args: [limit, offset],
  });
  res.json(result.rows);
});

// PATCH /api/words/:id
app.patch('/api/words/:id', async (req, res) => {
  const { english, part_of_speech } = req.body;
  await db.execute({
    sql: 'UPDATE words SET english = ?, part_of_speech = ? WHERE id = ?',
    args: [english || null, part_of_speech || null, req.params.id],
  });
  res.json({ ok: true });
});

// POST /api/words/:id/skip
app.post('/api/words/:id/skip', async (req, res) => {
  await db.execute({ sql: 'UPDATE words SET skipped = 1 WHERE id = ?', args: [req.params.id] });
  res.json({ ok: true });
});

// POST /api/words/translate
app.post('/api/words/translate', async (req, res) => {
  const result = await db.execute('SELECT id, word FROM words WHERE english IS NULL AND skipped = 0');
  const words = result.rows;
  if (words.length === 0) return res.json({ translated: 0 });

  let translated = 0;
  for (const w of words) {
    try {
      const english = await googleTranslate(w.word);
      if (english && english.toLowerCase() !== w.word.toLowerCase()) {
        await db.execute({ sql: 'UPDATE words SET english = ? WHERE id = ?', args: [english, w.id] });
        translated++;
      }
      await new Promise(r => setTimeout(r, 150));
    } catch { /* skip failed */ }
  }

  res.json({ translated, total: words.length });
});

// POST /api/progress
app.post('/api/progress', async (req, res) => {
  const { word_id, correct } = req.body;
  await db.execute({
    sql: `INSERT INTO user_progress (word_id, correct, incorrect, last_seen)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(word_id) DO UPDATE SET
            correct = correct + excluded.correct,
            incorrect = incorrect + excluded.incorrect,
            last_seen = CURRENT_TIMESTAMP`,
    args: [word_id, correct ? 1 : 0, correct ? 0 : 1],
  });
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3001;

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
