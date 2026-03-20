import { useState, useEffect } from 'react';
import { getWords, recordProgress, skipWord, translateWords } from '../api';
import T from '../components/T';

export default function Flashcards() {
  const [words, setWords] = useState([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateMsg, setTranslateMsg] = useState('');
  const [untranslated, setUntranslated] = useState(0);

  function loadWords() {
    return getWords({ limit: 20, sort: 'frequency' }).then(data => {
      setWords(data);
      setIndex(0);
      setFlipped(false);
      setDone(false);
      setUntranslated(data.filter(w => !w.english).length);
    });
  }

  useEffect(() => { loadWords(); }, []);

  const word = words[index];

  function advance() {
    if (index + 1 >= words.length) {
      setDone(true);
    } else {
      setIndex(i => i + 1);
      setFlipped(false);
    }
  }

  function handleAnswer(correct) {
    if (word) recordProgress(word.id, correct);
    advance();
  }

  function handleSkip() {
    if (word) skipWord(word.id);
    advance();
  }

  async function handleTranslate() {
    setTranslating(true);
    setTranslateMsg('');
    try {
      const res = await translateWords();
      setTranslateMsg(`Translated ${res.translated} of ${res.total} words.`);
      await loadWords();
    } catch {
      setTranslateMsg('Translation failed. Try again.');
    } finally {
      setTranslating(false);
    }
  }

  if (words.length === 0) {
    return (
      <div className="mt-8 text-center text-stone-500">
        <p className="text-lg font-semibold"><T en="No words yet. Add a song!">Walang salita pa. Magdagdag ng kanta!</T></p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mt-8 text-center flex flex-col items-center gap-4">
        <p className="text-3xl font-black text-green-600"><T en="Well done! All done! 🎉">Magaling! Tapos na! 🎉</T></p>
        <button
          className="bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white rounded-2xl font-bold shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150 py-3 px-6 text-base"
          onClick={() => { setIndex(0); setFlipped(false); setDone(false); }}
        >
          <T en="Again">Ulit</T>
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-col items-center gap-4">

      {/* Translate banner */}
      {untranslated > 0 && (
        <div className="w-full bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-sm text-amber-800 font-semibold">
            {untranslated} word{untranslated > 1 ? 's' : ''} missing translations
          </p>
          <button
            onClick={handleTranslate}
            disabled={translating}
            className="text-sm bg-amber-400 hover:bg-amber-500 active:bg-amber-600 text-white px-3 py-1.5 rounded-xl font-bold shadow-sm active:translate-y-0.5 transition-all duration-150 disabled:opacity-50 whitespace-nowrap"
          >
            {translating ? 'Translating...' : 'Auto-translate'}
          </button>
        </div>
      )}
      {translateMsg && (
        <p className="text-sm text-stone-500 w-full text-center font-medium">{translateMsg}</p>
      )}

      {/* Progress pill */}
      <span className="bg-white border-2 border-stone-200 text-stone-600 rounded-full px-4 py-1 text-sm font-bold shadow-sm">
        {index + 1} / {words.length}
      </span>

      {/* 3D Flip Card */}
      <div className="card-scene" onClick={() => setFlipped(f => !f)}>
        <div className={`card-inner${flipped ? ' flipped' : ''}`}>
          {/* Front */}
          <div className="card-face bg-gradient-to-br from-orange-400 to-orange-600 shadow-lg cursor-pointer select-none">
            <button
              onClick={e => { e.stopPropagation(); handleSkip(); }}
              className="absolute top-3 right-3 text-xs text-orange-100 hover:text-white px-2 py-1 rounded-xl hover:bg-orange-700/30 transition font-bold"
            >
              <T en="Skip">Laktawan</T>
</button>
            <p className="text-4xl font-black text-white drop-shadow">{word?.word}</p>
            <p className="text-sm text-orange-100 mt-3 font-semibold"><T en="Tap to reveal">I-tap para malaman</T></p>
          </div>
          {/* Back */}
          <div className="card-face card-back bg-white shadow-lg cursor-pointer select-none">
            <button
              onClick={e => { e.stopPropagation(); handleSkip(); }}
              className="absolute top-3 right-3 text-xs text-stone-400 hover:text-red-400 px-2 py-1 rounded-xl hover:bg-red-50 transition font-bold"
            >
              <T en="Skip">Laktawan</T>
</button>
            <p className="text-2xl font-black text-teal-600">
              {word?.english || <span className="italic text-stone-400 font-semibold">No translation yet</span>}
            </p>
            {word?.part_of_speech && (
              <p className="text-sm text-stone-400 mt-2 font-semibold">{word.part_of_speech}</p>
            )}
          </div>
        </div>
      </div>

      <div className="text-xs text-stone-400 text-center w-full font-semibold">
        Frequency: {word?.frequency} &nbsp;|&nbsp; Difficulty: {word?.difficulty?.toFixed(2)}
      </div>

      {flipped ? (
        <div className="flex flex-col gap-2 w-full">
          <div className="flex gap-3 w-full">
            <button
              onClick={() => handleAnswer(false)}
              className="flex-1 bg-red-400 hover:bg-red-500 active:bg-red-600 text-white rounded-2xl py-3 font-bold text-lg shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150"
            >
              <T en="Not yet">Hindi pa</T>
            </button>
            <button
              onClick={() => handleAnswer(true)}
              className="flex-1 bg-teal-500 hover:bg-teal-600 active:bg-teal-700 text-white rounded-2xl py-3 font-bold text-lg shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150"
            >
              <T en="Got it!">Alam ko na!</T>
            </button>
          </div>
          <button
            onClick={advance}
            className="w-full bg-white border-2 border-stone-200 text-stone-600 rounded-2xl py-2.5 text-sm font-bold shadow-sm hover:bg-stone-50 active:translate-y-0.5 transition-all duration-150"
          >
            <T en="Next →">Susunod →</T>
          </button>
        </div>
      ) : (
        <button
          onClick={advance}
          className="w-full bg-white border-2 border-stone-200 text-stone-600 rounded-2xl py-2.5 text-sm font-bold shadow-sm hover:bg-stone-50 active:translate-y-0.5 transition-all duration-150"
        >
          <T en="Next →">Susunod →</T>
        </button>
      )}
    </div>
  );
}
