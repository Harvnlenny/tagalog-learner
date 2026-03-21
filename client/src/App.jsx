import { useState } from 'react';
import Songs from './pages/Songs';
import Flashcards from './pages/Flashcards';
import WordSearch from './pages/WordSearch';
import Crossword from './pages/Crossword';
import PhraseBanner from './components/PhraseBanner';
import T from './components/T';
import LyricsView from './pages/LyricsView';

const TABS = [
  { id: 'Songs', label: <T en="Songs">Mga Kanta</T>, icon: '🎵' },
  { id: 'Flashcards', label: <T en="Flashcards">Mga Flashcard</T>, icon: '🃏' },
  { id: 'Word Search', label: <T en="Find it">Hanapin</T>, icon: '🔍' },
  { id: 'Crossword', label: <T en="Puzzle">Palaisipan</T>, icon: '✏️' },
];

export default function App() {
  const [tab, setTab] = useState('Songs');
  const [lyricsId, setLyricsId] = useState(null);

  return (
    <div className="min-h-screen bg-amber-50 text-stone-800">
      {/* Header */}
      <header className="bg-orange-500 text-white px-5 pt-6 pb-4 shadow-lg">
        <h1
          className="text-2xl font-black tracking-wide cursor-pointer active:opacity-75 transition-opacity"
          onClick={() => { setTab('Songs'); setLyricsId(null); }}
        >Tagalog Learner 🌴</h1>
        <p className="text-orange-100 text-sm font-medium mt-0.5"><T en="Let's learn! 🌺">Matuto tayo! 🌺</T></p>
      </header>

      {/* Content */}
      <main className="max-w-2xl mx-auto px-4 pb-24 pt-4">
        <PhraseBanner />
        {lyricsId ? (
          <LyricsView songId={lyricsId} onBack={() => setLyricsId(null)} />
        ) : (
          <>
            {tab === 'Songs' && <Songs onViewLyrics={setLyricsId} />}
            {tab === 'Flashcards' && <Flashcards />}
            {tab === 'Word Search' && <WordSearch />}
            {tab === 'Crossword' && <Crossword />}
          </>
        )}
      </main>

      {/* Fixed bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t-2 border-stone-100 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] z-50">
        <div className="max-w-2xl mx-auto flex">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 flex flex-col items-center justify-center py-3 gap-0.5 transition-all duration-150 ${
                tab === t.id
                  ? 'text-orange-500'
                  : 'text-stone-400 active:text-stone-600'
              }`}
            >
              <span className="text-xl leading-none">{t.icon}</span>
              <span className={`text-xs font-bold ${tab === t.id ? 'text-orange-500' : 'text-stone-400'}`}>
                {t.label}
              </span>
              {tab === t.id && (
                <span className="absolute top-0 w-8 h-0.5 bg-orange-500 rounded-full" />
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
