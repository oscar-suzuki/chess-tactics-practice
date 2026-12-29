import { useState } from 'react'
import { PuzzlePlayer } from './components/PuzzlePlayer'
import { puzzles } from './data/puzzles'
import './App.css'

function App() {
  const [index, setIndex] = useState(0)
  const puzzle = puzzles[index]

  return (
    <main className="app">
      <header>
        <h1>Chess Tactics Practice</h1>
        <p className="progress">
          Puzzle {index + 1} of {puzzles.length}
        </p>
      </header>
      <PuzzlePlayer
        key={puzzle.id}
        puzzle={puzzle}
        hasNext={index < puzzles.length - 1}
        onNext={() => setIndex((i) => i + 1)}
      />
    </main>
  )
}

export default App
