// Copy the Stockfish WASM engine (lite, single-threaded) from node_modules
// into public/engine/, so Vite serves it as a static Web Worker script.
// The copies are gitignored: the engine binary is never committed.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(web, 'node_modules', 'stockfish')
const dest = join(web, 'public', 'engine')

const files = [
  ['bin/stockfish-19-lite-single.js', 'stockfish.js'],
  ['bin/stockfish-19-lite-single.wasm', 'stockfish.wasm'],
  ['Copying.txt', 'COPYING.txt'], // Stockfish is GPL-3.0
]

mkdirSync(dest, { recursive: true })
for (const [from, to] of files) copyFileSync(join(src, from), join(dest, to))
console.log(`copy-engine: Stockfish copied to ${dest}`)
