import { useState, useEffect, useRef } from 'react';
import { getWords } from '../api';
import T from '../components/T';

const GRID_SIZE = 12;
// Filipino-appropriate filler letters (heavy on vowels and common consonants)
const FILLER_LETTERS = 'aaaaeeeeiiiiooouubbddgghhkkllmmnnpprrssttwyy'.split('');

function randomLetter() {
  return FILLER_LETTERS[Math.floor(Math.random() * FILLER_LETTERS.length)];
}

// All 8 directions: [rowDelta, colDelta]
const DIRECTIONS = [
  [0, 1],   // right
  [0, -1],  // left
  [1, 0],   // down
  [-1, 0],  // up
  [1, 1],   // down-right
  [1, -1],  // down-left
  [-1, 1],  // up-right
  [-1, -1], // up-left
];

function canPlace(grid, word, row, col, dr, dc) {
  for (let i = 0; i < word.length; i++) {
    const r = row + i * dr;
    const c = col + i * dc;
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
    if (grid[r][c] !== '' && grid[r][c] !== word[i]) return false;
  }
  return true;
}

function placeWord(grid, word, row, col, dr, dc) {
  for (let i = 0; i < word.length; i++) {
    grid[row + i * dr][col + i * dc] = word[i];
  }
}

function generateGrid(words) {
  // grid[r][c] = letter or ''
  const grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(''));
  const placements = []; // { word, cells: [{r,c}] }

  for (const word of words) {
    const w = word.toLowerCase();
    let placed = false;
    // Shuffle directions and positions for variety
    const dirs = [...DIRECTIONS].sort(() => Math.random() - 0.5);
    // Try up to 200 random positions per word
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      const dr = dirs[attempt % dirs.length][0];
      const dc = dirs[attempt % dirs.length][1];
      const row = Math.floor(Math.random() * GRID_SIZE);
      const col = Math.floor(Math.random() * GRID_SIZE);
      if (canPlace(grid, w, row, col, dr, dc)) {
        placeWord(grid, w, row, col, dr, dc);
        const cells = [];
        for (let i = 0; i < w.length; i++) {
          cells.push({ r: row + i * dr, c: col + i * dc });
        }
        placements.push({ word, cells });
        placed = true;
      }
    }
    // If still not placed, try exhaustively
    if (!placed) {
      outer: for (const [dr, dc] of DIRECTIONS) {
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            if (canPlace(grid, w, r, c, dr, dc)) {
              placeWord(grid, w, r, c, dr, dc);
              const cells = [];
              for (let i = 0; i < w.length; i++) {
                cells.push({ r: r + i * dr, c: c + i * dc });
              }
              placements.push({ word, cells });
              placed = true;
              break outer;
            }
          }
        }
      }
    }
  }

  // Fill remaining empty cells with random filler
  const filled = grid.map(row => row.map(cell => cell === '' ? randomLetter() : cell));
  return { filled, placements };
}

function cellKey(r, c) {
  return `${r},${c}`;
}

// Get all cells between two points if they form a valid straight line
function getCellsBetween(start, end) {
  if (!start || !end) return [];
  const dr = end.r - start.r;
  const dc = end.c - start.c;
  // Must be horizontal, vertical, or diagonal
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return [];
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  if (steps === 0) return [start];
  const stepR = dr === 0 ? 0 : dr / Math.abs(dr);
  const stepC = dc === 0 ? 0 : dc / Math.abs(dc);
  const cells = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ r: start.r + i * stepR, c: start.c + i * stepC });
  }
  return cells;
}

export default function WordSearch() {
  const [grid, setGrid] = useState([]);
  const [placements, setPlacements] = useState([]);
  const [wordList, setWordList] = useState([]);
  const [foundWords, setFoundWords] = useState(new Set());
  const [foundCells, setFoundCells] = useState({}); // cellKey -> true
  const [selectStart, setSelectStart] = useState(null);
  const [selectEnd, setSelectEnd] = useState(null);
  const [hideTagalog, setHideTagalog] = useState(false);
  const [loading, setLoading] = useState(true);
  const [congratulations, setCongratulations] = useState(false);

  const allWordsRef = useRef([]);
  const usedIdsRef = useRef(new Set());

  function startNewGame() {
    const all = allWordsRef.current;
    if (all.length === 0) return;

    let unused = all.filter(w => !usedIdsRef.current.has(w.id));
    if (unused.length < 8) {
      // All words used — reset the pool
      usedIdsRef.current = new Set();
      unused = [...all];
    }

    const shuffled = [...unused].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.min(8, shuffled.length));
    chosen.forEach(w => usedIdsRef.current.add(w.id));

    const words = chosen.map(w => w.word.toLowerCase().replace(/\s+/g, ''));
    const { filled, placements: newPlacements } = generateGrid(words);

    setGrid(filled);
    setPlacements(newPlacements);
    setWordList(chosen);
    setFoundWords(new Set());
    setFoundCells({});
    setSelectStart(null);
    setSelectEnd(null);
    setCongratulations(false);
    setHideTagalog(false);
    setLoading(false);
  }

  useEffect(() => {
    getWords({ limit: 1000, sort: 'frequency' })
      .then(data => {
        allWordsRef.current = data.filter(
          w => w.english && w.word && w.word.length <= 10 && !w.skipped
        );
        startNewGame();
      })
      .catch(err => {
        console.error('Failed to load words:', err);
        setLoading(false);
      });
  }, []);

  function handleCellClick(r, c) {
    if (congratulations) return;

    if (!selectStart) {
      setSelectStart({ r, c });
      setSelectEnd(null);
    } else {
      // Second click — evaluate
      const end = { r, c };
      setSelectEnd(end);
      evaluateSelection(selectStart, end);
      setSelectStart(null);
      setSelectEnd(null);
    }
  }

  function evaluateSelection(start, end) {
    const cells = getCellsBetween(start, end);
    if (cells.length < 2) return;

    const selectedLetters = cells.map(({ r, c }) => grid[r][c]).join('');

    for (const placement of placements) {
      if (foundWords.has(placement.word)) continue;
      const placedLetters = placement.cells.map(({ r, c }) => grid[r][c]).join('');
      // Check forward and reverse
      if (
        selectedLetters === placedLetters ||
        selectedLetters === placedLetters.split('').reverse().join('')
      ) {
        // Check cells actually match
        const cellsMatch =
          (cells.every((cell, i) => cell.r === placement.cells[i].r && cell.c === placement.cells[i].c)) ||
          (cells.every((cell, i) => {
            const rev = placement.cells[placement.cells.length - 1 - i];
            return cell.r === rev.r && cell.c === rev.c;
          }));
        if (cellsMatch) {
          const newFound = new Set(foundWords);
          newFound.add(placement.word);
          setFoundWords(newFound);

          const newFoundCells = { ...foundCells };
          placement.cells.forEach(({ r, c }) => { newFoundCells[cellKey(r, c)] = true; });
          setFoundCells(newFoundCells);

          if (newFound.size === placements.length) {
            setTimeout(() => setCongratulations(true), 400);
          }
          return;
        }
      }
    }
  }

  const selectedCells = selectStart ? getCellsBetween(selectStart, selectEnd || selectStart) : [];
  const selectedKeys = new Set(selectedCells.map(({ r, c }) => cellKey(r, c)));

  function getCellClass(r, c) {
    const key = cellKey(r, c);
    if (foundCells[key]) return 'bg-teal-200 border-teal-400 text-teal-800 font-black';
    if (selectedKeys.has(key)) return 'bg-amber-200 border-amber-400 text-stone-800';
    if (selectStart && selectStart.r === r && selectStart.c === c) return 'bg-amber-200 border-amber-400 text-stone-800';
    return 'bg-white border border-stone-200 text-stone-700';
  }

  if (loading) {
    return (
      <div className="mt-8 text-center">
        <p className="text-lg font-bold text-orange-500"><T en="Loading...">Naglo-load...</T></p>
      </div>
    );
  }

  if (wordList.length === 0) {
    return (
      <div className="mt-8 text-center text-stone-500">
        <p><T en="No words yet. Add a song!">Walang salita pa. Magdagdag ng kanta!</T></p>
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-4">
      <div className="flex items-center justify-between w-full">
        <h2 className="text-2xl font-black text-stone-800"><T en="Find the Word 🔍">Hanapin ang Salita 🔍</T></h2>
        <span className="bg-orange-100 text-orange-700 font-bold px-3 py-1 rounded-full text-sm">
          {foundWords.size} / {placements.length} <T en="found">nahanap</T>
        </span>
      </div>

      {congratulations && (
        <div className="w-full bg-gradient-to-br from-orange-400 to-amber-400 text-white rounded-2xl p-6 text-center shadow-xl">
          <p className="text-2xl font-bold mb-1"><T en="You're ready! 🎉">Handa ka na! 🎉</T></p>
          <p className="mb-4 opacity-90"><T en="You found them all!">Nahanap mo lahat!</T></p>
          <button
            onClick={startNewGame}
            className="bg-white text-orange-600 font-bold px-6 py-3 rounded-2xl shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150"
          >
            <T en="New Game">Bagong Laro</T>
          </button>
        </div>
      )}

      {/* Grid */}
      <div
        className="select-none"
        style={{ touchAction: 'none' }}
      >
        <div
          className="grid border border-stone-200 rounded-xl overflow-hidden shadow-lg"
          style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
        >
          {grid.map((row, r) =>
            row.map((letter, c) => (
              <button
                key={cellKey(r, c)}
                onClick={() => handleCellClick(r, c)}
                className={`flex items-center justify-center text-sm font-bold uppercase border transition-colors ${getCellClass(r, c)}`}
                style={{ width: 36, height: 36, minWidth: 36, minHeight: 36 }}
              >
                {letter}
              </button>
            ))
          )}
        </div>
      </div>

      {selectStart && !selectEnd && (
        <p className="text-sm text-orange-600 font-bold">
          Start selected — now tap the end letter
        </p>
      )}

      {/* Controls */}
      <div className="flex gap-3 w-full">
        <button
          onClick={() => setHideTagalog(h => !h)}
          className="flex-1 bg-teal-500 text-white rounded-2xl font-bold shadow-md py-3 px-5 active:translate-y-0.5 active:shadow-sm transition-all duration-150"
        >
          {hideTagalog ? <T en="Show Tagalog">Ipakita ang Tagalog</T> : <T en="Hide Tagalog">Itago ang Tagalog</T>}
        </button>
        <button
          onClick={startNewGame}
          className="flex-1 bg-orange-500 text-white rounded-2xl font-bold shadow-md py-3 px-5 active:translate-y-0.5 active:shadow-sm transition-all duration-150"
        >
          <T en="New Game">Bagong Laro</T>
        </button>
      </div>

      {/* Word list */}
      <div className="w-full bg-white rounded-2xl shadow-lg p-4">
        <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wide mb-3">Find These Words</h3>
        <ul className="grid grid-cols-2 gap-2">
          {wordList.map(w => {
            const wordKey = w.word.toLowerCase().replace(/\s+/g, '');
            const isFound = foundWords.has(wordKey);
            return (
              <li
                key={w.id}
                className={`flex flex-col rounded-xl px-3 py-2 ${
                  isFound
                    ? 'bg-green-100 text-green-700 line-through'
                    : 'bg-amber-50 text-stone-700'
                }`}
              >
                <span className={`font-semibold ${isFound ? 'line-through text-green-700' : 'text-stone-800'}`}>
                  {hideTagalog && !isFound ? '••••••' : w.word}
                </span>
                <span className="text-xs text-stone-500 mt-0.5">{w.english}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
