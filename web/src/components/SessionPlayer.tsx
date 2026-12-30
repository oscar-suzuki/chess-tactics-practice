import { useState } from 'react'
import { getPuzzle } from '../data/loadPuzzles'
import { useLang } from '../i18n/lang'
import type { MessageKey } from '../i18n/en'
import type { PlayKind, SessionItem } from '../lib/progress'
import type { Outcome } from '../lib/srs'
import { PuzzlePlayer } from './PuzzlePlayer'

const sectionKey: Record<PlayKind, MessageKey> = {
  review: 'section_review',
  new: 'section_new',
  checkpoint: 'section_checkpoint',
  reserve: 'section_reserve',
  extra: 'section_extra',
}

type Props = {
  items: SessionItem[]
  /** How many items are already solved; the session starts at the next one. */
  solvedCount: number
  onSolved: (outcome: Outcome) => void
  onDone: () => void
  onHome: () => void
}

/** Plays a session's puzzles in order. Results go to the parent as each puzzle is first solved. */
export function SessionPlayer({ items, solvedCount, onSolved, onDone, onHome }: Props) {
  const { t } = useLang()
  const [index, setIndex] = useState(Math.min(solvedCount, items.length - 1))
  const item = items[index]
  const puzzle = getPuzzle(item.id)

  // Position within the item's own section (reviews, then new puzzles).
  const section = items.filter((i) => i.kind === item.kind)
  const posInSection = items.slice(0, index + 1).filter((i) => i.kind === item.kind).length
  const isLast = index === items.length - 1

  const next = () => (isLast ? onDone() : setIndex(index + 1))

  return (
    <section>
      <div className="session-bar">
        <button className="link" onClick={onHome}>
          {t('home_back')}
        </button>
        <span className="progress">
          {t(sectionKey[item.kind], { n: posInSection, total: section.length })} · {index + 1}/{items.length}
        </span>
      </div>
      {puzzle ? (
        <PuzzlePlayer
          key={`${index}-${item.id}`}
          puzzle={puzzle}
          hasNext
          nextLabel={isLast ? t('finish') : undefined}
          onNext={next}
          onSolved={onSolved}
        />
      ) : (
        // Saved sessions only hold existing ids, but don't get stuck if the data changed.
        <button onClick={next}>{t('next')}</button>
      )}
    </section>
  )
}
