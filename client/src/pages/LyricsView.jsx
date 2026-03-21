import { useState, useEffect } from 'react';
import { getSong, translateLyrics } from '../api';

export default function LyricsView({ songId, onBack }) {
  const [song, setSong] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(
    () => localStorage.getItem('showTranslation') === 'true'
  );
  const [translatedLines, setTranslatedLines] = useState(null);

  useEffect(() => {
    getSong(songId).then(data => {
      setSong(data);
      if (data.lyrics_translated) {
        setTranslatedLines(data.lyrics_translated.split('\n'));
      }
    });
  }, [songId]);

  async function handleTranslate() {
    setTranslating(true);
    try {
      const res = await translateLyrics(songId);
      setTranslatedLines(res.lyrics_translated.split('\n'));
      setShowTranslation(true);
      localStorage.setItem('showTranslation', 'true');
    } finally {
      setTranslating(false);
    }
  }

  if (!song) return (
    <div className="mt-8 text-center text-stone-500 font-semibold">
      <p>Naglo-load...</p>
    </div>
  );

  const lyricsLines = song.lyrics ? song.lyrics.split('\n') : [];

  return (
    <div className="mt-4 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="bg-white border-2 border-stone-200 text-stone-600 rounded-2xl font-bold shadow-sm px-4 py-2 text-sm active:translate-y-0.5 transition-all duration-150"
        >
          ← Bumalik
        </button>
        <div className="min-w-0">
          <h2 className="text-xl font-black text-stone-800 truncate">{song.title}</h2>
          {song.artist && <p className="text-sm text-stone-500 font-semibold">{song.artist}</p>}
        </div>
      </div>

      {/* Controls */}
      <div className="flex gap-3">
        {!translatedLines ? (
          <button
            onClick={handleTranslate}
            disabled={translating}
            className="flex-1 bg-teal-500 text-white rounded-2xl font-bold shadow-md py-3 active:translate-y-0.5 active:shadow-sm transition-all duration-150 disabled:opacity-50"
          >
            {translating ? 'Isinasalin...' : 'Isalin sa Ingles'}
          </button>
        ) : (
          <button
            onClick={() => {
              const next = !showTranslation;
              setShowTranslation(next);
              localStorage.setItem('showTranslation', next);
            }}
            className="flex-1 bg-teal-500 text-white rounded-2xl font-bold shadow-md py-3 active:translate-y-0.5 active:shadow-sm transition-all duration-150"
          >
            {showTranslation ? 'Itago ang Salin' : 'Ipakita ang Salin'}
          </button>
        )}
        {song.url && (
          <a
            href={song.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-orange-100 text-orange-700 border-2 border-orange-200 rounded-2xl font-bold px-4 py-3 text-sm active:bg-orange-200 transition-all duration-150"
          >
            Source ↗
          </a>
        )}
      </div>

      {translating && (
        <p className="text-sm text-stone-400 font-semibold text-center">
          Isinasalin ang bawat linya... ito ay maaaring tumagal ng ilang segundo.
        </p>
      )}

      {/* Lyrics */}
      <div className="bg-white rounded-2xl shadow-lg p-5 flex flex-col gap-1">
        {lyricsLines.map((line, i) => {
          const isEmpty = !line.trim();
          const engLine = translatedLines?.[i] || '';

          if (isEmpty) {
            return <div key={i} className="h-3" />;
          }

          return (
            <div key={i} className="flex flex-col">
              <p className="text-stone-800 font-semibold leading-snug">{line}</p>
              {showTranslation && engLine && (
                <p className="text-teal-600 text-sm font-medium leading-snug mb-1">{engLine}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
