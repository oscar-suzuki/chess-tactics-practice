/**
 * Stockfish in the browser: a small wrapper around the WASM engine
 * (lite, single-threaded), which runs in a Web Worker and speaks UCI.
 *
 * The engine files are copied into public/engine/ by scripts/copy-engine.mjs.
 */

/** A score from the point of view of the side to move: centipawns, or mate in N (negative = getting mated). */
export type EngineScore = { type: 'cp'; value: number } | { type: 'mate'; value: number }

export type Analysis = {
  /** The best move in UCI, or null when the side to move has no legal move. */
  bestMove: string | null
  /** The principal variation (UCI moves), starting with bestMove. */
  pv: string[]
  /** null when the side to move has no legal move. */
  score: EngineScore | null
  depth: number
}

export type AnalyseOptions = {
  /** Search depth to reach (default 16). */
  depth?: number
  /** Stop after this many milliseconds even if the depth is not reached (default 1500). */
  movetime?: number
}

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish.js`

let worker: Worker | null = null
let ready: Promise<void> | null = null
/** Searches run one at a time; each new one waits for the previous one. */
let queue: Promise<unknown> = Promise.resolve()
let listener: ((line: string) => void) | null = null
let onFailure: ((error: Error) => void) | null = null

function reset(error: Error) {
  worker?.terminate()
  worker = null
  ready = null
  listener = null
  const fail = onFailure
  onFailure = null
  fail?.(error)
}

/** Send UCI commands and resolve when a line matching `done` arrives. */
function exchange(commands: string[], done: (line: string) => boolean, onLine?: (line: string) => void) {
  return new Promise<void>((resolve, reject) => {
    onFailure = reject
    listener = (line) => {
      onLine?.(line)
      if (done(line)) {
        listener = null
        onFailure = null
        resolve()
      }
    }
    for (const command of commands) worker!.postMessage(command)
  })
}

function start(): Promise<void> {
  if (ready) return ready
  worker = new Worker(ENGINE_URL)
  worker.onmessage = (event: MessageEvent) => {
    if (typeof event.data === 'string') listener?.(event.data)
  }
  worker.onerror = (event) => reset(new Error(`Stockfish failed to load: ${event.message}`))
  ready = exchange(['uci'], (line) => line === 'uciok').then(() =>
    exchange(['isready'], (line) => line === 'readyok'),
  )
  ready.catch(() => {}) // a failed start is reported to the caller of analyse()
  return ready
}

/** Read the score, depth and pv from a UCI "info" line, or null if it has none. */
export function parseInfo(line: string): Omit<Analysis, 'bestMove'> | null {
  if (!line.startsWith('info ') || / (lowerbound|upperbound)/.test(line)) return null
  const multipv = line.match(/ multipv (\d+)/)
  if (multipv && multipv[1] !== '1') return null
  const score = line.match(/ score (cp|mate) (-?\d+)/)
  const depth = line.match(/ depth (\d+)/)
  const pv = line.match(/ pv (.+)$/)
  if (!score || !depth || !pv) return null
  return {
    score: { type: score[1] as 'cp' | 'mate', value: Number(score[2]) },
    depth: Number(depth[1]),
    pv: pv[1].trim().split(/\s+/),
  }
}

/** Ask the engine for the best move in `fen`. */
export function analyse(fen: string, { depth = 16, movetime = 1500 }: AnalyseOptions = {}): Promise<Analysis> {
  const run = async (): Promise<Analysis> => {
    await start()
    let latest: Omit<Analysis, 'bestMove'> | null = null
    let bestMove: string | null = null
    await exchange(
      [`position fen ${fen}`, `go depth ${depth} movetime ${movetime}`],
      (line) => line.startsWith('bestmove'),
      (line) => {
        const info = parseInfo(line)
        if (info) latest = info
        const best = line.match(/^bestmove (\S+)/)
        if (best) bestMove = best[1] === '(none)' ? null : best[1]
      },
    )
    if (!bestMove) return { bestMove: null, pv: [], score: null, depth: 0 }
    const info = latest as Omit<Analysis, 'bestMove'> | null
    const pv = info && info.pv[0] === bestMove ? info.pv : [bestMove]
    return { bestMove, pv, score: info?.score ?? null, depth: info?.depth ?? 0 }
  }
  const result = queue.then(run, run)
  queue = result.catch(() => {})
  return result
}

/** Load the engine ahead of time, so the first analyse() answers quickly. Errors are ignored here. */
export function prepareEngine() {
  start().catch(() => {})
}

/** Stop the engine worker (e.g. when leaving the page). */
export function stopEngine() {
  reset(new Error('Stockfish was stopped'))
}
