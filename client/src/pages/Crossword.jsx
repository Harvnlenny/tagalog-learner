import { useState, useEffect, useCallback, useRef } from 'react';
import { getWords } from '../api';
import T from '../components/T';

// ---------------------------------------------------------------------------
// Layout engine
// ---------------------------------------------------------------------------

function buildLayout(words) {
  // Sort words longest-first
  const sorted = [...words].sort((a, b) => b.length - a.length);

  // Each placed entry: { word, row, col, dir: 'across'|'down' }
  const placed = [];

  // Start with longest word horizontally, centered in a virtual grid
  const OFFSET = 20; // virtual center
  const first = sorted[0];
  placed.push({ word: first, row: OFFSET, col: OFFSET, dir: 'across' });

  for (let wi = 1; wi < sorted.length; wi++) {
    const candidate = sorted[wi];
    let bestPlacement = null;

    // Try to intersect with every already-placed word
    for (const existing of placed) {
      for (let ei = 0; ei < existing.word.length; ei++) {
        for (let ci = 0; ci < candidate.length; ci++) {
          if (existing.word[ei] !== candidate[ci]) continue;

          // We have a shared letter. Attempt perpendicular placement.
          let newRow, newCol, newDir;
          if (existing.dir === 'across') {
            // existing is across: existing letter at (existing.row, existing.col + ei)
            // candidate goes down: candidate letter ci at that cell
            newRow = existing.row - ci;
            newCol = existing.col + ei;
            newDir = 'down';
          } else {
            // existing is down: existing letter at (existing.row + ei, existing.col)
            // candidate goes across: candidate letter ci at that cell
            newRow = existing.row + ei;
            newCol = existing.col - ci;
            newDir = 'across';
          }

          if (canPlaceEntry(placed, candidate, newRow, newCol, newDir)) {
            bestPlacement = { word: candidate, row: newRow, col: newCol, dir: newDir };
            break;
          }
        }
        if (bestPlacement) break;
      }
      if (bestPlacement) break;
    }

    if (bestPlacement) {
      placed.push(bestPlacement);
    }
    // If we can't place it, skip it
  }

  return normalizePlacements(placed);
}

function entryCell(entry, i) {
  if (entry.dir === 'across') return { r: entry.row, c: entry.col + i };
  return { r: entry.row + i, c: entry.col };
}

function canPlaceEntry(placed, word, row, col, dir) {
  // Build a temporary map of all occupied cells from existing placements
  const cells = {}; // "r,c" -> letter

  for (const entry of placed) {
    for (let i = 0; i < entry.word.length; i++) {
      const { r, c } = entryCell(entry, i);
      cells[`${r},${c}`] = entry.word[i];
    }
  }

  // Check candidate cells
  for (let i = 0; i < word.length; i++) {
    const r = dir === 'across' ? row : row + i;
    const c = dir === 'across' ? col + i : col;
    const key = `${r},${c}`;
    if (cells[key] && cells[key] !== word[i]) return false;

    // Check adjacency: cells adjacent to the new word (perpendicular, non-intersecting)
    // should not be occupied by another word running in the same direction
    const adjR1 = dir === 'across' ? r - 1 : r;
    const adjC1 = dir === 'across' ? c : c - 1;
    const adjR2 = dir === 'across' ? r + 1 : r;
    const adjC2 = dir === 'across' ? c : c + 1;
    const adjKey1 = `${adjR1},${adjC1}`;
    const adjKey2 = `${adjR2},${adjC2}`;

    // Only block adjacency at non-intersection cells
    if (!cells[key]) {
      if (cells[adjKey1] || cells[adjKey2]) return false;
    }
  }

  // Check cells immediately before and after the word (same direction, should be empty)
  const beforeR = dir === 'across' ? row : row - 1;
  const beforeC = dir === 'across' ? col - 1 : col;
  const afterR = dir === 'across' ? row : row + word.length;
  const afterC = dir === 'across' ? col + word.length : col;
  if (cells[`${beforeR},${beforeC}`]) return false;
  if (cells[`${afterR},${afterC}`]) return false;

  return true;
}

function normalizePlacements(placed) {
  if (placed.length === 0) return { entries: [], gridRows: 0, gridCols: 0, rowOffset: 0, colOffset: 0 };

  let minR = Infinity, minC = Infinity, maxR = -Infinity, maxC = -Infinity;
  for (const entry of placed) {
    for (let i = 0; i < entry.word.length; i++) {
      const { r, c } = entryCell(entry, i);
      minR = Math.min(minR, r);
      minC = Math.min(minC, c);
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    }
  }

  const rowOffset = minR;
  const colOffset = minC;
  const gridRows = maxR - minR + 1;
  const gridCols = maxC - minC + 1;

  // Normalize coordinates
  const entries = placed.map((entry, idx) => ({
    ...entry,
    row: entry.row - rowOffset,
    col: entry.col - colOffset,
    number: null, // assigned below
    index: idx,
  }));

  // Assign clue numbers: number each starting cell in reading order
  const startCells = {};
  for (const entry of entries) {
    const key = `${entry.row},${entry.col}`;
    if (!startCells[key]) startCells[key] = [];
    startCells[key].push(entry);
  }

  // Sort cells top-to-bottom, left-to-right
  const sortedKeys = Object.keys(startCells).sort((a, b) => {
    const [ar, ac] = a.split(',').map(Number);
    const [br, bc] = b.split(',').map(Number);
    return ar !== br ? ar - br : ac - bc;
  });

  let num = 1;
  for (const key of sortedKeys) {
    for (const entry of startCells[key]) {
      entry.number = num;
    }
    num++;
  }

  return { entries, gridRows, gridCols, rowOffset, colOffset };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function Crossword() {
  const [entries, setEntries] = useState([]);
  const [gridRows, setGridRows] = useState(0);
  const [gridCols, setGridCols] = useState(0);
  const [userGrid, setUserGrid] = useState({}); // "r,c" -> { letter, state: 'empty'|'correct'|'wrong' }
  const [solvedEntries, setSolvedEntries] = useState(new Set());
  const [hideTagalog, setHideTagalog] = useState(false);
  const [loading, setLoading] = useState(true);
  const [congratulations, setCongratulations] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [selectedCell, setSelectedCell] = useState(null);
  const inputRef = useRef(null);

  // Build a set of valid cells and their expected letters
  const answerMap = {}; // "r,c" -> letter
  for (const entry of entries) {
    for (let i = 0; i < entry.word.length; i++) {
      const r = entry.dir === 'across' ? entry.row : entry.row + i;
      const c = entry.dir === 'across' ? entry.col + i : entry.col;
      answerMap[`${r},${c}`] = entry.word[i];
    }
  }

  const startNewGame = useCallback(async () => {
    setLoading(true);
    setCongratulations(false);
    setSolvedEntries(new Set());
    setUserGrid({});
    setSelectedEntry(null);
    setSelectedCell(null);
    setHideTagalog(false);

    try {
      const data = await getWords({ limit: 20, sort: 'frequency' });
      const usable = data
        .filter(w => w.english && w.word && !w.skipped && w.word.length >= 3 && w.word.length <= 12)
        .slice(0, 8);

      const wordStrings = usable.map(w => w.word.toLowerCase().replace(/\s+/g, ''));
      const { entries: newEntries, gridRows: gr, gridCols: gc } = buildLayout(wordStrings);

      // Attach original word metadata to entries
      const enriched = newEntries.map(entry => {
        const meta = usable.find(w => w.word.toLowerCase().replace(/\s+/g, '') === entry.word);
        return { ...entry, meta };
      });

      setEntries(enriched);
      setGridRows(gr);
      setGridCols(gc);
    } catch (err) {
      console.error('Failed to load words:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { startNewGame(); }, [startNewGame]);

  // Focus hidden input when a cell is selected
  useEffect(() => {
    if (selectedCell && inputRef.current) {
      inputRef.current.focus();
    }
  }, [selectedCell]);

  function handleCellClick(r, c) {
    if (!answerMap[`${r},${c}`]) return;

    // Find which entry(s) contain this cell
    const containingEntries = entries.filter(entry => {
      for (let i = 0; i < entry.word.length; i++) {
        const er = entry.dir === 'across' ? entry.row : entry.row + i;
        const ec = entry.dir === 'across' ? entry.col + i : entry.col;
        if (er === r && ec === c) return true;
      }
      return false;
    });

    if (containingEntries.length === 0) return;

    // If clicking the same cell again and there are multiple entries, cycle direction
    if (selectedCell && selectedCell.r === r && selectedCell.c === c && containingEntries.length > 1) {
      const currentIdx = containingEntries.findIndex(e => e === selectedEntry);
      const next = containingEntries[(currentIdx + 1) % containingEntries.length];
      setSelectedEntry(next);
    } else {
      // Prefer the currently selected entry's direction if available
      const preferred = containingEntries.find(e => e === selectedEntry) || containingEntries[0];
      setSelectedEntry(preferred);
      setSelectedCell({ r, c });
    }
    setSelectedCell({ r, c });
  }

  function handleKeyInput(letter) {
    if (!selectedCell || !selectedEntry) return;
    const key = `${selectedCell.r},${selectedCell.c}`;
    const expected = answerMap[key];
    if (!expected) return;

    const correct = letter.toLowerCase() === expected.toLowerCase();
    const newState = correct ? 'correct' : 'wrong';

    const newUserGrid = { ...userGrid, [key]: { letter: letter.toUpperCase(), state: newState } };
    setUserGrid(newUserGrid);

    if (!correct) {
      // Clear wrong letter after brief delay
      setTimeout(() => {
        setUserGrid(prev => {
          const updated = { ...prev };
          if (updated[key]?.state === 'wrong') {
            delete updated[key];
          }
          return updated;
        });
      }, 600);
    } else {
      // Check if this entry is now complete
      checkEntryCompletion(selectedEntry, newUserGrid);
      // Advance cursor to next cell in entry
      advanceCursor(selectedCell, selectedEntry);
    }
  }

  function checkEntryCompletion(entry, grid) {
    const allCorrect = entry.word.split('').every((letter, i) => {
      const r = entry.dir === 'across' ? entry.row : entry.row + i;
      const c = entry.dir === 'across' ? entry.col + i : entry.col;
      return grid[`${r},${c}`]?.state === 'correct';
    });

    if (allCorrect) {
      const newSolved = new Set(solvedEntries);
      newSolved.add(entry.index);
      setSolvedEntries(newSolved);
      if (newSolved.size === entries.length) {
        setTimeout(() => setCongratulations(true), 400);
      }
    }
  }

  function advanceCursor(cell, entry) {
    const nextR = entry.dir === 'across' ? cell.r : cell.r + 1;
    const nextC = entry.dir === 'across' ? cell.c + 1 : cell.c;
    const nextKey = `${nextR},${nextC}`;
    if (answerMap[nextKey] !== undefined) {
      setSelectedCell({ r: nextR, c: nextC });
    }
  }

  function handleBackspace() {
    if (!selectedCell || !selectedEntry) return;
    const key = `${selectedCell.r},${selectedCell.c}`;

    if (userGrid[key]) {
      const newUserGrid = { ...userGrid };
      delete newUserGrid[key];
      setUserGrid(newUserGrid);
    } else {
      // Move back one cell
      const prevR = selectedEntry.dir === 'across' ? selectedCell.r : selectedCell.r - 1;
      const prevC = selectedEntry.dir === 'across' ? selectedCell.c - 1 : selectedCell.c;
      const prevKey = `${prevR},${prevC}`;
      if (answerMap[prevKey] !== undefined) {
        setSelectedCell({ r: prevR, c: prevC });
        const newUserGrid = { ...userGrid };
        delete newUserGrid[prevKey];
        setUserGrid(newUserGrid);
      }
    }
  }

  // Build a map of cell number labels
  const cellNumbers = {};
  for (const entry of entries) {
    const key = `${entry.row},${entry.col}`;
    if (!cellNumbers[key] || entry.number < cellNumbers[key]) {
      cellNumbers[key] = entry.number;
    }
  }

  // Determine which cells are part of the selected entry
  const selectedEntryCells = new Set();
  if (selectedEntry) {
    for (let i = 0; i < selectedEntry.word.length; i++) {
      const r = selectedEntry.dir === 'across' ? selectedEntry.row : selectedEntry.row + i;
      const c = selectedEntry.dir === 'across' ? selectedEntry.col + i : selectedEntry.col;
      selectedEntryCells.add(`${r},${c}`);
    }
  }

  function getCellStyle(r, c) {
    const key = `${r},${c}`;
    const inAnswer = !!answerMap[key];
    if (!inAnswer) return null; // black cell

    const isSelected = selectedCell?.r === r && selectedCell?.c === c;
    const isInSelectedEntry = selectedEntryCells.has(key);
    const userState = userGrid[key]?.state;
    const isSolvedCell = entries.some(entry => {
      if (!solvedEntries.has(entry.index)) return false;
      for (let i = 0; i < entry.word.length; i++) {
        const er = entry.dir === 'across' ? entry.row : entry.row + i;
        const ec = entry.dir === 'across' ? entry.col + i : entry.col;
        if (er === r && ec === c) return true;
      }
      return false;
    });

    if (isSolvedCell) return 'bg-teal-200 border-teal-500 text-teal-900 font-black';
    if (userState === 'correct') return 'bg-teal-100 border-teal-400 text-teal-800 font-black';
    if (userState === 'wrong') return 'bg-red-100 border-red-400 text-red-700';
    if (isSelected) return 'bg-amber-300 border-amber-500 text-stone-900';
    if (isInSelectedEntry) return 'bg-amber-100 border-amber-300';
    return 'bg-white border-stone-300 text-stone-800';
  }

  const CELL_SIZE = 36;

  const acrossClues = entries.filter(e => e.dir === 'across').sort((a, b) => a.number - b.number);
  const downClues = entries.filter(e => e.dir === 'down').sort((a, b) => a.number - b.number);

  if (loading) {
    return (
      <div className="mt-8 text-center">
        <p className="text-lg font-bold text-teal-500"><T en="Building the puzzle...">Ginagawa ang palaisipan...</T></p>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="mt-8 text-center text-stone-500">
        <p><T en="No words yet. Add a song!">Walang salita pa. Magdagdag ng kanta!</T></p>
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-4">
      {/* Hidden input for mobile keyboard */}
      <input
        ref={inputRef}
        type="text"
        className="opacity-0 absolute w-0 h-0 pointer-events-none"
        onKeyDown={e => {
          if (e.key === 'Backspace') { e.preventDefault(); handleBackspace(); return; }
          if (e.key.length === 1 && /[a-zA-Z]/.test(e.key)) {
            e.preventDefault();
            handleKeyInput(e.key);
          }
        }}
        readOnly={false}
        value=""
        onChange={() => {}}
      />

      <div className="flex items-center justify-between w-full">
        <h2 className="text-2xl font-black text-stone-800"><T en="Puzzle ✏️">Palaisipan ✏️</T></h2>
        <span className="bg-teal-100 text-teal-700 font-bold px-3 py-1 rounded-full text-sm">
          {solvedEntries.size} / {entries.length} <T en="solved">nalutas</T>
        </span>
      </div>

      {congratulations && (
        <div className="w-full bg-gradient-to-br from-teal-400 to-teal-600 text-white rounded-2xl p-6 text-center shadow-xl">
          <p className="text-3xl font-black mb-1"><T en="Well done!">Magaling!</T></p>
          <p className="mb-4 opacity-90"><T en="You finished the puzzle!">Natapos mo ang palaisipan!</T></p>
          <button
            onClick={startNewGame}
            className="bg-white text-teal-700 font-bold px-6 py-3 rounded-2xl shadow-md active:translate-y-0.5 active:shadow-sm transition-all duration-150"
          >
            <T en="New Game">Bagong Laro</T>
          </button>
        </div>
      )}

      {/* Grid */}
      <div className="overflow-x-auto w-full flex justify-center">
        <div
          className="relative border border-stone-300 bg-stone-800 inline-block"
          style={{
            display: 'grid',
            gridTemplateRows: `repeat(${gridRows}, ${CELL_SIZE}px)`,
            gridTemplateColumns: `repeat(${gridCols}, ${CELL_SIZE}px)`,
          }}
        >
          {Array.from({ length: gridRows }, (_, r) =>
            Array.from({ length: gridCols }, (_, c) => {
              const key = `${r},${c}`;
              const inAnswer = !!answerMap[key];
              const cellStyle = getCellStyle(r, c);
              const number = cellNumbers[key];
              const userCell = userGrid[key];

              if (!inAnswer) {
                return (
                  <div
                    key={key}
                    className="bg-stone-800"
                    style={{ width: CELL_SIZE, height: CELL_SIZE }}
                  />
                );
              }

              return (
                <button
                  key={key}
                  onClick={() => handleCellClick(r, c)}
                  className={`relative flex items-center justify-center border text-sm font-bold uppercase transition-colors ${cellStyle}`}
                  style={{ width: CELL_SIZE, height: CELL_SIZE }}
                >
                  {number && (
                    <span
                      className="absolute top-0.5 left-0.5 text-stone-500 font-normal leading-none"
                      style={{ fontSize: 8 }}
                    >
                      {number}
                    </span>
                  )}
                  <span
                    className={
                      userCell?.state === 'wrong' ? 'text-red-600' :
                      userCell?.state === 'correct' ? 'text-teal-700' : ''
                    }
                  >
                    {userCell?.letter || ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {selectedEntry && (
        <div className="w-full bg-orange-50 border-2 border-orange-200 rounded-2xl px-4 py-3 text-orange-800 font-bold">
          {selectedEntry.number} {selectedEntry.dir === 'across' ? <T en="Across">Pahalang</T> : <T en="Down">Pababa</T>}:{' '}
          {selectedEntry.meta?.english || '?'}
          {hideTagalog ? '' : ` (${selectedEntry.word})`}
        </div>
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

      {/* Clues */}
      <div className="w-full grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Across */}
        <div className="bg-white rounded-2xl shadow-lg p-4">
          <h3 className="text-sm font-bold text-teal-600 uppercase tracking-wide mb-2"><T en="Across">Pahalang</T></h3>
          <ul className="space-y-1.5">
            {acrossClues.map(entry => (
              <li key={`across-${entry.index}`}>
                <button
                  onClick={() => {
                    setSelectedEntry(entry);
                    setSelectedCell({ r: entry.row, c: entry.col });
                  }}
                  className={`w-full text-left text-sm px-2 py-1.5 rounded-xl transition-colors ${
                    solvedEntries.has(entry.index)
                      ? 'bg-teal-50 text-teal-600 line-through'
                      : selectedEntry?.index === entry.index
                      ? 'bg-orange-50 text-orange-700 font-bold'
                      : 'text-stone-700 hover:bg-amber-50 active:bg-amber-100'
                  }`}
                >
                  <span className="font-semibold">{entry.number}.</span>{' '}
                  {entry.meta?.english || entry.word}
                  {!hideTagalog && !solvedEntries.has(entry.index) && (
                    <span className="text-xs text-stone-400 ml-1">({entry.word})</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Down */}
        <div className="bg-white rounded-2xl shadow-lg p-4">
          <h3 className="text-sm font-bold text-teal-600 uppercase tracking-wide mb-2"><T en="Down">Pababa</T></h3>
          <ul className="space-y-1.5">
            {downClues.map(entry => (
              <li key={`down-${entry.index}`}>
                <button
                  onClick={() => {
                    setSelectedEntry(entry);
                    setSelectedCell({ r: entry.row, c: entry.col });
                  }}
                  className={`w-full text-left text-sm px-2 py-1.5 rounded-xl transition-colors ${
                    solvedEntries.has(entry.index)
                      ? 'bg-teal-50 text-teal-600 line-through'
                      : selectedEntry?.index === entry.index
                      ? 'bg-orange-50 text-orange-700 font-bold'
                      : 'text-stone-700 hover:bg-amber-50 active:bg-amber-100'
                  }`}
                >
                  <span className="font-semibold">{entry.number}.</span>{' '}
                  {entry.meta?.english || entry.word}
                  {!hideTagalog && !solvedEntries.has(entry.index) && (
                    <span className="text-xs text-stone-400 ml-1">({entry.word})</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
