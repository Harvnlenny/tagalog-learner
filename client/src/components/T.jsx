import { useState, useRef } from 'react';

/**
 * Tap-to-translate wrapper. Wraps any Tagalog UI text and shows
 * a tooltip with the English translation when tapped/clicked.
 *
 * Usage: <T en="Add Song">Magdagdag ng Kanta</T>
 */
export default function T({ children, en }) {
  const [show, setShow] = useState(false);
  const timerRef = useRef(null);

  function handleTap(e) {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    setShow(true);
    timerRef.current = setTimeout(() => setShow(false), 2500);
  }

  return (
    <span className="relative inline-block" onClick={handleTap}>
      {/* Dotted underline signals the word is tappable */}
      <span className="border-b border-dotted border-orange-400 cursor-pointer leading-normal">
        {children}
      </span>

      {/* Tooltip bubble */}
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-stone-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap z-[100] shadow-xl pointer-events-none animate-fade-in">
          {en}
          {/* Arrow */}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-[5px] border-transparent border-t-stone-800" />
        </span>
      )}
    </span>
  );
}
