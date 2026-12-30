# Chess Tactics Practice — Plan

A personal web app that teaches a beginner tactics up to **Chess.com 1500** in **6 months**, with step-by-step explanations of *why* each move works. Explanations are in **English and Japanese**.

## 1. Decisions

| Item | Decision |
|---|---|
| Goal | Beginner → Chess.com 1500 (≈ Lichess 1700) in 6 months |
| Use | Personal use; public GitHub repo, no license concerns for our own code |
| Platform | Web app first (Vite + React + TypeScript), runs locally |
| Explanation language | English and Japanese (`{ "en": ..., "ja": ... }`) |
| Course | 26 weeks: 6 puzzle days + 1 checkpoint/rest day per week |
| Daily load | ~40 min: ~12 new puzzles + up to ~20 spaced-repetition reviews (capped) |
| Puzzles | ~1,800 scheduled + ~400 reserve for weak motifs |
| Unlocking | Next day unlocks on the next calendar day (local midnight) |

## 2. What makes it different

Each puzzle has three explanation layers:

1. **Observations (before the move):** what a strong player notices first (undefended pieces, king safety, overloaded defenders).
2. **Step-by-step solution:** each move with its purpose, the opponent's best reply, and why that reply is forced.
3. **Why the tempting alternatives fail:** the refutation line plus a short explanation.

Learning features:

- **Hint ladder:** 1) the motif name, 2) highlight the key piece or square, 3) show the move. Using hints lowers the score for that puzzle.
- **Wrong-move feedback:** show the opponent's punishing reply and explain it.
- **Walkthrough player:** arrows and highlights stay in sync with the explanation text.
- **Threat-awareness puzzles:** "What is your opponent threatening?"
- **Later:** guided (Socratic) mode, personal puzzles from your own games.

## 3. Explanation pipeline

The engine and a rules layer produce facts; the LLM only turns those facts into prose. This avoids confident but wrong chess analysis.

```
Puzzle (FEN + solution)
  → ① Stockfish: eval per move, best replies, refutations of tempting wrong moves
  → ② Fact extractor (python-chess): attacked/defended pieces, pins, forks,
       overloaded defenders, king escape squares, material per move
  → ③ Explanation writer (LLM, facts only) → JSON, EN + JA
  → ④ Verifier: every square/piece/move in the text is checked against the board and engine
  → ⑤ Stored explanation JSON (generated offline, shown for free)
```

- **MVP:** explanations are written in Claude Code sessions (no extra cost).
- **Full course:** Claude Batch API (50% cheaper). Compare Haiku 5.5 and Sonnet 5.5 on 20–30 puzzles first, especially the Japanese quality.

## 4. Tech stack

| Area | Choice |
|---|---|
| Frontend | Vite + React + TypeScript |
| Board | `react-chessboard` (MIT) |
| Chess rules | `chess.js` (frontend), `python-chess` (pipeline) |
| Engine | Stockfish 19 (native, pipeline); Stockfish WASM in the browser for wrong-move feedback |
| UI strings | Small `en.ts` / `ja.ts` dictionaries (no i18n library yet) |
| Progress | Browser localStorage (no backend) |
| Puzzle source | Lichess puzzle database (CC0), filtered by theme tag and rating |

## 5. Folder layout

```
chess-tactics-practice/
├── docs/PLAN.md
├── web/                       # React app
│   └── src/
│       ├── components/        # Board, PuzzlePlayer, HintLadder, Walkthrough
│       ├── data/              # puzzles, explanations, curriculum.json
│       ├── i18n/              # en.ts, ja.ts
│       └── lib/               # puzzle logic, sessionBuilder.ts, progress.ts
├── pipeline/                  # Python
│   ├── select_puzzles.py      # filter the Lichess CSV by theme and rating
│   ├── analyze.py             # Stockfish analysis + tactical facts
│   ├── verify.py              # check explanations against the board
│   └── build_curriculum.py    # assign puzzles to course days
└── data/raw/                  # Lichess download (gitignored)
```

## 6. Data formats

**Puzzle + explanation**

```json
{
  "id": "00sHx",
  "fen": "...",
  "solution": ["e1e7", "d8e7", "c3d5"],
  "motifs": ["fork"],
  "rating": 850,
  "observations": [
    { "text": { "en": "The knight on c3 can reach d5...", "ja": "c3のナイトはd5に行けます…" },
      "highlight": ["c3", "d5"] }
  ],
  "steps": [
    { "move": "c3d5",
      "why": { "en": "Forks the queen and rook.", "ja": "クイーンとルークを同時に攻撃（フォーク）します。" },
      "arrows": [["c3", "d5"]] }
  ],
  "alternatives": [
    { "move": "...", "refutation": "...", "why": { "en": "...", "ja": "..." } }
  ],
  "hints": [ { "en": "Look for a fork.", "ja": "フォークを探しましょう。" } ]
}
```

**Course day** (`curriculum.json`)

```json
{ "day": 12, "week": 2, "stage": 1, "lesson": "fork-intro",
  "newPuzzles": ["00sHx", "..."], "mixedFrom": ["hanging", "mate1"] }
```

## 7. Course (26 weeks)

| Weeks | Stage (Lichess puzzle rating) | Motifs |
|---|---|---|
| 1–5 | Stage 1 (~400–900) | Week 1 hanging pieces, week 2 mate in 1, week 3 counting attackers/defenders, week 4 forks, week 5 pins |
| 6–11 | Stage 2 (~900–1300) | Skewers, discovered attacks, back-rank mate, removing the defender, threat awareness |
| 12–18 | Stage 3 (~1300–1600) | Deflection, decoy, overloading, in-between moves, f7/f2 attacks |
| 19–24 | Stage 4 (~1600–1900) | X-ray, interference, clearance, desperado, multi-motif combinations, 3–4 move calculation |
| 25–26 | Final review | Mixed puzzles from all stages, final test |

Lichess has no tag for counting attackers/defenders, so week 3 uses hanging-piece puzzles where the capture is defended, or hand-picked puzzles.

Also covered across the stages: mating patterns (ladder mate, queen + king, smothered mate, simple mate in 2), promotion tactics, trapped pieces, double check.

### A day's session (~40 min)

1. Warm-up reviews (~10): spaced-repetition puzzles due today
2. Lesson (only when a new motif starts): short explanation + 2–3 examples
3. New puzzles (~12): today's motif, getting harder, with full explanations
4. Mixed puzzles (~5): earlier motifs, unlabeled
5. Threat check (1–2): "What is your opponent threatening?"
6. Summary: accuracy, mistakes, course progress, reminder to play 3–4 rapid games a week

### Rules

- **Weekly checkpoint (day 7):** ~15 mixed puzzles. A motif under 70% gets reserve puzzles added to next week.
- **Review cap:** at most ~20 reviews a day; overdue reviews spread over the next days.
- **Calendar unlock:** only one new day per calendar day; missed days don't pile up, and the course waits where you stopped.
- **Extra practice:** after today's session, redo seen puzzles without advancing the course or changing the review schedule.

## 8. Steps

Each step is small; stop for review after each.

| # | Step | Status |
|---|---|---|
| 0 | Setup: Node.js, Stockfish, zstd, git, empty Vite app, public GitHub repo | ✅ Done |
| 1 | Puzzle player: board + 3 hand-entered puzzles, move checking, opponent replies | ✅ Done |
| 2 | Explanations UI: walkthrough player, hint ladder, EN/JA toggle, 3 handwritten explanations | ✅ Done |
| 3 | Puzzle selection: Lichess CSV → puzzles for the first 2 weeks (`data/puzzles/`, 90 hanging pieces + 90 mate in 1) | ✅ Done |
| 4 | Analysis: Stockfish + fact extraction (`pipeline/analyze.py` → `data/facts/`, 180 puzzles) | ✅ Done |
| 5 | Explanations: write EN + JA from the facts, verify with `verify.py` (`data/explanations/`, 180 puzzles) | ✅ Done |
| 6 | Wrong-move feedback: Stockfish WASM in the browser (`web/src/lib/engine.ts`, stored refutations first) | ✅ Done |
| 7 | Daily session + progress: spaced repetition, review cap, calendar unlock (`web/src/lib/srs.ts`, `progress.ts`, `sessionBuilder.ts`; placeholder 16-day course until step 8) | ✅ Done |
| 8 | Course plan for weeks 1–2 + weekly checkpoint | |

After step 8, use the first two weeks for real, then scale up to all 26 weeks.

## 9. Cost

| Item | Cost |
|---|---|
| Tools, libraries, Lichess data, local hosting | Free |
| MVP explanations (written in Claude Code) | Included in the Claude plan |
| Full course explanations (~2,200 puzzles, Batch API, incl. ~25% regeneration) | ~$2 (Haiku 5.5) to ~$35 (Sonnet 5.5), one-time; API minimum purchase $5 |
| Running cost | $0 a month |

## 10. Cautions

- Never commit `.env` (API keys) or `data/raw/`; both are gitignored.
- If the browser Stockfish files are committed, include Stockfish's GPL license file.
- Lichess puzzle ratings don't equal game ratings; Chess.com 1500 ≈ Lichess 1700.
