import { useState, useEffect } from 'react';
import { getSongs, addSong, deleteSong, toggleSong } from '../api';
import T from '../components/T';

const MODES = ['auto', 'url', 'paste'];
const MODE_LABELS = { auto: 'Auto-fetch', url: 'Paste URL', paste: 'Paste lyrics' };

export default function Songs({ onViewLyrics }) {
  const [songs, setSongs] = useState([]);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [mode, setMode] = useState('auto');
  const [url, setUrl] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    getSongs().then(setSongs);
  }, []);

  async function handleDelete(id) {
    if (!window.confirm('Alisin ang kantang ito?')) return;
    await deleteSong(id);
    setSongs(await getSongs());
  }

  async function handleToggle(id, active) {
    await toggleSong(id, active);
    setSongs(prev => prev.map(s => s.id === id ? { ...s, active: active ? 1 : 0 } : s));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const result = await addSong({
        title,
        artist: artist || undefined,
        url: mode === 'url' ? url : undefined,
        lyrics: mode === 'paste' ? lyrics : undefined,
      });
      setSuccess(`Added! Found ${result.wordCount} unique words.`);
      setTitle('');
      setArtist('');
      setUrl('');
      setLyrics('');
      setSongs(await getSongs());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="text-xl font-black text-stone-800 mt-4 mb-3"><T en="Add a Song">Magdagdag ng Kanta</T></h2>
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-lg p-5 flex flex-col gap-3">
        <input
          className="border-2 border-stone-200 rounded-xl px-4 py-3 w-full focus:outline-none focus:border-orange-400 transition font-semibold text-stone-800 placeholder:text-stone-400"
          placeholder="Pamagat ng kanta"
          value={title}
          onChange={e => setTitle(e.target.value)}
          required
        />
        <input
          className="border-2 border-stone-200 rounded-xl px-4 py-3 w-full focus:outline-none focus:border-orange-400 transition font-semibold text-stone-800 placeholder:text-stone-400"
          placeholder="Artist"
          value={artist}
          onChange={e => setArtist(e.target.value)}
        />

        {/* Mode selector — pill/segmented control */}
        <div className="flex rounded-2xl overflow-hidden border-2 border-stone-200 text-sm bg-stone-100">
          {MODES.map(m => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 py-2 font-bold transition-all duration-150 ${
                mode === m
                  ? 'bg-orange-500 text-white shadow-inner'
                  : 'bg-transparent text-stone-500 hover:text-stone-700'
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {mode === 'auto' && (
          <p className="text-xs text-stone-400 font-semibold">Will try to fetch lyrics automatically using the artist name.</p>
        )}
        {mode === 'url' && (
          <input
            className="border-2 border-stone-200 rounded-xl px-4 py-3 w-full text-sm focus:outline-none focus:border-orange-400 transition font-semibold text-stone-800 placeholder:text-stone-400"
            placeholder="https://lyricstranslate.com/..."
            value={url}
            onChange={e => setUrl(e.target.value)}
            required
          />
        )}
        {mode === 'paste' && (
          <textarea
            className="border-2 border-stone-200 rounded-xl px-4 py-3 w-full h-40 text-sm focus:outline-none focus:border-orange-400 transition font-semibold text-stone-800 placeholder:text-stone-400"
            placeholder="Paste lyrics here..."
            value={lyrics}
            onChange={e => setLyrics(e.target.value)}
            required
          />
        )}

        {error && (
          <p className="bg-red-100 text-red-600 border border-red-300 rounded-xl px-4 py-2 text-sm font-bold">
            {error}
          </p>
        )}
        {success && (
          <p className="bg-green-100 text-green-700 border border-green-300 rounded-xl px-4 py-2 text-sm font-bold">
            {success}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white rounded-2xl font-bold shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150 py-3 px-6 text-base disabled:opacity-50"
        >
          {loading ? 'Fetching lyrics...' : <T en="Add +">Magdagdag +</T>}
        </button>
      </form>

      {songs.length > 0 && (
        <div className="mt-6">
          <h2 className="text-xl font-black text-stone-800 mb-3"><T en="Your Songs">Mga Kanta Mo</T></h2>
          <ul className="flex flex-col gap-2">
            {songs.map(s => (
              <li
                key={s.id}
                className={`bg-white rounded-2xl shadow-md px-5 py-4 flex items-center justify-between border-l-4 ${s.active ? 'border-orange-400' : 'border-stone-200 opacity-60'}`}
              >
                <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={!!s.active}
                    onChange={e => handleToggle(s.id, e.target.checked)}
                    className="w-5 h-5 accent-orange-500 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-stone-800 truncate">{s.title}</p>
                    {s.artist && <p className="text-sm text-stone-500 font-semibold">{s.artist}</p>}
                  </div>
                </label>
                {(s.lyrics) && (
                  <button
                    onClick={() => onViewLyrics(s.id)}
                    className="text-sm text-orange-600 font-bold px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 active:bg-orange-200 transition shrink-0"
                  >
                    Lyrics
                  </button>
                )}
                <button
                  onClick={() => handleDelete(s.id)}
                  className="ml-4 bg-red-400 hover:bg-red-500 active:bg-red-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm active:translate-y-0.5 transition-all duration-150"
                  title="Remove song"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
