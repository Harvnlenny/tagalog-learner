import { useState, useEffect, useRef } from 'react';
import phrases from '../data/phrases';

function randomIndex(exclude) {
  let i;
  do { i = Math.floor(Math.random() * phrases.length); } while (i === exclude);
  return i;
}

export default function PhraseBanner() {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * phrases.length));
  const [visible, setVisible] = useState(true);
  const timerRef = useRef(null);

  function cycleTo(nextIdx) {
    setVisible(false);
    setTimeout(() => {
      setIdx(nextIdx);
      setVisible(true);
    }, 400);
  }

  useEffect(() => {
    timerRef.current = setInterval(() => {
      cycleTo(randomIndex(idx));
    }, 9000);
    return () => clearInterval(timerRef.current);
  }, [idx]);

  const phrase = phrases[idx];

  return (
    <div
      className="w-full bg-white/60 backdrop-blur-sm border border-orange-100 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer shadow-sm"
      onClick={() => {
        clearInterval(timerRef.current);
        cycleTo(randomIndex(idx));
      }}
      title="Tap for a new phrase"
    >
      <div
        className="flex flex-col gap-0.5 transition-opacity duration-300"
        style={{ opacity: visible ? 1 : 0 }}
      >
        <span className="text-base font-black text-orange-600 leading-tight">
          {phrase.tagalog}
        </span>
        <span className="text-xs font-semibold text-stone-400 leading-tight">
          {phrase.english}
        </span>
      </div>
      <span className="text-stone-300 text-lg select-none">💬</span>
    </div>
  );
}
