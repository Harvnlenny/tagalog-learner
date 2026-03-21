const BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';

export async function getSongs() {
  const res = await fetch(`${BASE}/songs`);
  return res.json();
}

export async function addSong(data) {
  const res = await fetch(`${BASE}/songs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

export async function getWords(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE}/words?${qs}`);
  return res.json();
}

export async function recordProgress(word_id, correct) {
  await fetch(`${BASE}/progress`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ word_id, correct }),
  });
}

export async function skipWord(word_id) {
  await fetch(`${BASE}/words/${word_id}/skip`, { method: 'POST' });
}

export async function translateWords() {
  const res = await fetch(`${BASE}/words/translate`, { method: 'POST' });
  return res.json();
}

export async function deleteSong(id) {
  const res = await fetch(`${BASE}/songs/${id}`, { method: 'DELETE' });
  return res.json();
}

export async function toggleSong(id, active) {
  await fetch(`${BASE}/songs/${id}/active`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active }),
  });
}

export async function getSong(id) {
  const res = await fetch(`${BASE}/songs/${id}`);
  return res.json();
}

export async function translateLyrics(id) {
  const res = await fetch(`${BASE}/songs/${id}/translate-lyrics`, { method: 'POST' });
  return res.json();
}

export async function getStats() {
  const res = await fetch(`${BASE}/stats`);
  return res.json();
}
