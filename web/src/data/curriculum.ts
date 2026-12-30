/**
 * The course plan, made by pipeline/build_curriculum.py (data/curriculum.json).
 *
 * Each week: 6 puzzle days for one motif (easiest first), then a checkpoint day with
 * unseen puzzles of the motifs so far. `reserve` holds unseen puzzles of each motif,
 * for extra practice when a checkpoint shows a weak motif.
 */
import curriculumJson from '../../../data/curriculum.json'

export type CourseDay =
  | { day: number; week: number; stage: number; type: 'puzzles'; motif: string; puzzles: string[] }
  | { day: number; week: number; stage: number; type: 'checkpoint'; motifs: string[]; puzzles: string[] }

export type Curriculum = {
  version: 1
  days: CourseDay[]
  reserve: Record<string, string[]>
}

/**
 * Check the curriculum against the puzzle data. Throws on the first problem:
 * days out of order, an unknown puzzle id, or a puzzle used twice.
 */
export function checkCurriculum(c: Curriculum, exists: (id: string) => boolean): Curriculum {
  if (c.version !== 1) throw new Error(`Unknown curriculum version ${String(c.version)}`)
  c.days.forEach((d, i) => {
    if (d.day !== i + 1) throw new Error(`Curriculum day ${d.day} is at position ${i + 1}`)
  })
  const ids = [...c.days.flatMap((d) => d.puzzles), ...Object.values(c.reserve).flat()]
  const seen = new Set<string>()
  for (const id of ids) {
    if (!exists(id)) throw new Error(`Curriculum puzzle ${id} not found`)
    if (seen.has(id)) throw new Error(`Curriculum puzzle ${id} is used twice`)
    seen.add(id)
  }
  return c
}

export const curriculum = curriculumJson as Curriculum
