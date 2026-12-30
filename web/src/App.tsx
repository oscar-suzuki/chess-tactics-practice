import { useEffect, useState } from 'react'
import { Home } from './components/Home'
import { SessionPlayer } from './components/SessionPlayer'
import { Summary } from './components/Summary'
import { curriculum } from './data/curriculum'
import { getPuzzle } from './data/loadPuzzles'
import { initialLang, LangContext, saveLang, translate } from './i18n/lang'
import type { Lang } from './i18n/lang'
import { localDateKey } from './lib/dates'
import type { DateKey } from './lib/dates'
import { dayStatus, loadProgress, recordResult, saveProgress, seenPuzzles } from './lib/progress'
import type { Progress, SessionItem } from './lib/progress'
import {
  checkpointScores,
  extraPracticeItems,
  reserveAssignments,
  solveCurrent,
  summarize,
  todaySession,
} from './lib/sessionBuilder'
import type { Outcome } from './lib/srs'
import './App.css'

const course = curriculum.days
const exists = (id: string) => getPuzzle(id) !== undefined
const motifOf = (id: string) => getPuzzle(id)?.motifs[0]

/** The week and motifs of a checkpoint day, or null for any other day. */
function checkpointOf(day: number) {
  const d = course[day - 1]
  return d?.type === 'checkpoint' ? { week: d.week, motifs: d.motifs } : null
}

type Screen =
  | { kind: 'home' }
  | { kind: 'course' }
  | { kind: 'courseSummary' }
  | { kind: 'extra'; items: SessionItem[]; results: Outcome[] }
  | { kind: 'extraSummary'; items: SessionItem[]; results: Outcome[] }

/** Today's local date, updated when the date changes (checked every 30 s and when the tab is shown again). */
function useToday(): DateKey {
  const [today, setToday] = useState(localDateKey)
  useEffect(() => {
    const update = () => setToday(localDateKey())
    const timer = window.setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return today
}

function App() {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const [progress, setProgress] = useState<Progress>(() => loadProgress())
  const [screen, setScreen] = useState<Screen>({ kind: 'home' })
  const today = useToday()

  useEffect(() => saveProgress(progress), [progress])

  const setLang = (next: Lang) => {
    setLangState(next)
    saveLang(next)
  }

  const status = dayStatus(progress, today)
  const session = todaySession(progress, today, course, exists, curriculum.reserve)
  const saved = progress.session
  const todayMotif = session?.items.find((i) => i.kind === 'new')
  const goHome = () => setScreen({ kind: 'home' })

  function startCourse() {
    if (!session) return
    // Save the session as it starts, so a reload resumes the same puzzles.
    if (progress.session !== session) setProgress((p) => ({ ...p, session }))
    setScreen({ kind: 'course' })
  }

  function solveCourse(outcome: Outcome) {
    // Use the session's own date, so a session started before midnight stays on its day.
    setProgress((p) => (p.session ? solveCurrent(p, p.session, outcome, p.session.date, motifOf) : p))
  }

  function startExtra() {
    setScreen({ kind: 'extra', items: extraPracticeItems(seenPuzzles(progress).filter(exists)), results: [] })
  }

  function solveExtra(outcome: Outcome) {
    if (screen.kind !== 'extra') return
    const item = screen.items[screen.results.length]
    setProgress((p) => recordResult(p, item.id, 'extra', outcome, today))
    setScreen({ ...screen, results: [...screen.results, outcome] })
  }

  let body
  // The player stays up after the last solve until "Finish", so the result and explanation can be seen.
  if (screen.kind === 'course' && saved) {
    body = (
      <SessionPlayer
        items={saved.items}
        solvedCount={saved.results.length}
        onSolved={solveCourse}
        onDone={() => setScreen({ kind: 'courseSummary' })}
        onHome={goHome}
      />
    )
  } else if (screen.kind === 'courseSummary' && saved) {
    const cp = checkpointOf(saved.day)
    body = (
      <Summary
        summary={summarize(saved.items, saved.results)}
        day={saved.day}
        courseDays={course.length}
        checkpoint={
          cp && {
            week: cp.week,
            scores: checkpointScores(saved.items, saved.results, motifOf),
            reserveAdded: Object.fromEntries(
              reserveAssignments(curriculum.reserve, progress.weakMotifs)
                .filter((a) => a.day === saved.day)
                .map((a) => [a.motif, a.ids.length]),
            ),
          }
        }
        onHome={goHome}
      />
    )
  } else if (screen.kind === 'extra') {
    body = (
      <SessionPlayer
        items={screen.items}
        solvedCount={screen.results.length}
        onSolved={solveExtra}
        onDone={() => setScreen({ kind: 'extraSummary', items: screen.items, results: screen.results })}
        onHome={goHome}
      />
    )
  } else if (screen.kind === 'extraSummary') {
    body = <Summary summary={summarize(screen.items, screen.results)} day={null} courseDays={course.length} onHome={goHome} />
  } else {
    body = (
      <Home
        status={status}
        session={session}
        todayMotif={todayMotif ? (motifOf(todayMotif.id) ?? null) : null}
        checkpoint={status.kind === 'available' ? checkpointOf(status.day) : null}
        courseDays={course.length}
        seenCount={seenPuzzles(progress).length}
        hasTodaySummary={!!saved && saved.date === today && saved.results.length >= saved.items.length}
        onStart={startCourse}
        onExtra={startExtra}
        onSummary={() => setScreen({ kind: 'courseSummary' })}
      />
    )
  }

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <main className="app" lang={lang}>
        <header>
          <h1>{translate(lang, 'appTitle')}</h1>
          <div className="header-right">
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
        {body}
      </main>
    </LangContext.Provider>
  )
}

export default App
