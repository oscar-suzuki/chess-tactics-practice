import { useState } from 'react'
import { PuzzlePlayer } from './components/PuzzlePlayer'
import { coursePuzzles as puzzles } from './data/loadPuzzles'
import { initialLang, LangContext, saveLang, translate } from './i18n/lang'
import type { Lang } from './i18n/lang'
import './App.css'

function App() {
  const [index, setIndex] = useState(0)
  const [lang, setLangState] = useState<Lang>(initialLang)
  const puzzle = puzzles[index]

  const setLang = (next: Lang) => {
    setLangState(next)
    saveLang(next)
  }

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <main className="app" lang={lang}>
        <header>
          <h1>{translate(lang, 'appTitle')}</h1>
          <div className="header-right">
            <p className="progress">{translate(lang, 'puzzleOf', { n: index + 1, total: puzzles.length })}</p>
            <div className="lang-toggle" role="group" aria-label="Language">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
                EN
              </button>
              <button className={lang === 'ja' ? 'active' : ''} onClick={() => setLang('ja')}>
                日本語
              </button>
            </div>
          </div>
        </header>
        <PuzzlePlayer
          key={puzzle.id}
          puzzle={puzzle}
          hasNext={index < puzzles.length - 1}
          onNext={() => setIndex((i) => i + 1)}
        />
      </main>
    </LangContext.Provider>
  )
}

export default App
