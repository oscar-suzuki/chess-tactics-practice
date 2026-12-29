"""Select puzzles from the Lichess puzzle database for one motif.

Reads data/raw/lichess_db_puzzle.csv.zst directly (through `zstd -dc`), keeps
well-tested puzzles, and picks an even spread across rating bands, easiest first.

Example:
    python3 pipeline/select_puzzles.py --motif hangingPiece --min-rating 400 --max-rating 900 \
        --bands 3 --per-band 30 --exclude-themes mate --out data/puzzles/hangingPiece.json

Only the Python standard library is used. Lichess puzzle data is CC0.
"""

import argparse
import csv
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "data" / "raw" / "lichess_db_puzzle.csv.zst"


def read_rows(db: Path):
    """Stream CSV rows from the compressed database."""
    proc = subprocess.Popen(["zstd", "-dc", str(db)], stdout=subprocess.PIPE)
    assert proc.stdout is not None
    yield from csv.DictReader(io.TextIOWrapper(proc.stdout, encoding="utf-8"))
    proc.wait()


def stable_order(puzzle_id: str) -> str:
    """A fixed pseudo-random order, so the same command always picks the same puzzles."""
    return hashlib.sha1(puzzle_id.encode()).hexdigest()


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--motif", required=True, help="Lichess theme tag, e.g. hangingPiece, mateIn1, fork, pin")
    p.add_argument("--min-rating", type=int, required=True)
    p.add_argument("--max-rating", type=int, required=True)
    p.add_argument("--bands", type=int, default=3, help="number of equal rating bands")
    p.add_argument("--per-band", type=int, default=30, help="puzzles to pick in each band")
    p.add_argument("--max-moves", type=int, default=4, help="max moves in the line, incl. the opponent's first move")
    p.add_argument("--exclude-themes", nargs="*", default=[], help="skip puzzles with any theme starting with these")
    p.add_argument("--max-rd", type=int, default=80, help="max rating deviation (lower = rating is more certain)")
    p.add_argument("--min-popularity", type=int, default=90, help="Lichess popularity, -100..100")
    p.add_argument("--min-plays", type=int, default=300)
    p.add_argument("--db", type=Path, default=DEFAULT_DB)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()

    width = (args.max_rating - args.min_rating) / args.bands
    bands: list[list[dict]] = [[] for _ in range(args.bands)]
    seen_fens: set[str] = set()
    scanned = 0

    for row in read_rows(args.db):
        scanned += 1
        themes = row["Themes"].split()
        rating = int(row["Rating"])
        moves = row["Moves"].split()
        if args.motif not in themes:
            continue
        if not (args.min_rating <= rating < args.max_rating):
            continue
        if len(moves) > args.max_moves:
            continue
        if any(t.startswith(x) for t in themes for x in args.exclude_themes):
            continue
        if int(row["RatingDeviation"]) > args.max_rd:
            continue
        if int(row["Popularity"]) < args.min_popularity or int(row["NbPlays"]) < args.min_plays:
            continue
        if row["FEN"] in seen_fens:
            continue
        seen_fens.add(row["FEN"])
        band = min(args.bands - 1, int((rating - args.min_rating) / width))
        bands[band].append(
            {
                "id": row["PuzzleId"],
                "fen": row["FEN"],
                "moves": moves,
                "rating": rating,
                "themes": themes,
                "popularity": int(row["Popularity"]),
                "plays": int(row["NbPlays"]),
                "gameUrl": row["GameUrl"],
            }
        )

    picked: list[dict] = []
    print(f"Scanned {scanned:,} puzzles. Motif '{args.motif}':", file=sys.stderr)
    for i, candidates in enumerate(bands):
        lo = round(args.min_rating + i * width)
        hi = round(args.min_rating + (i + 1) * width)
        chosen = sorted(candidates, key=lambda c: stable_order(c["id"]))[: args.per_band]
        chosen.sort(key=lambda c: c["rating"])
        print(f"  band {lo}-{hi}: {len(candidates):,} candidates, picked {len(chosen)}", file=sys.stderr)
        if len(chosen) < args.per_band:
            print(f"  WARNING: band {lo}-{hi} has fewer than {args.per_band} puzzles", file=sys.stderr)
        picked.extend(chosen)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    result = {
        "motif": args.motif,
        "source": "Lichess puzzle database (CC0), https://database.lichess.org/#puzzles",
        "filters": {k: (str(v) if isinstance(v, Path) else v) for k, v in vars(args).items() if k not in ("db", "out")},
        "puzzles": picked,
    }
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
    print(f"Wrote {len(picked)} puzzles to {args.out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
