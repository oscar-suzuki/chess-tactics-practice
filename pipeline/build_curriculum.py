"""Build the course plan (data/curriculum.json) from the selected puzzles.

Each week has 6 puzzle days for one motif and a checkpoint on day 7. For each motif:
- Puzzles are sorted by rating (easiest first).
- Some puzzles are held out, evenly spread across the rating range, for checkpoints
  and the reserve (extra practice for a motif that scores under 70% at a checkpoint).
- The rest are the new puzzles, split into 6 days, getting harder through the week.

Checkpoint puzzles are put in a fixed mixed order, so their difficulty and motif
can't be guessed from their position.

Example:
    python3 pipeline/build_curriculum.py

Only the Python standard library is used. Run it again after changing WEEKS.
"""

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUZZLES = ROOT / "data" / "puzzles"
EXPLANATIONS = ROOT / "data" / "explanations"
OUT = ROOT / "data" / "curriculum.json"

PUZZLE_DAYS_PER_WEEK = 6

# One entry per week. `checkpoint` = how many unseen puzzles of each motif the day-7 checkpoint uses.
WEEKS = [
    {"week": 1, "stage": 1, "motif": "hangingPiece", "new_per_day": 10, "checkpoint": {"hangingPiece": 15}},
    {"week": 2, "stage": 1, "motif": "mateIn1", "new_per_day": 11, "checkpoint": {"hangingPiece": 5, "mateIn1": 10}},
]


def stable_order(puzzle_id: str) -> str:
    """A fixed pseudo-random order, so the same input always gives the same course."""
    return hashlib.sha1(puzzle_id.encode()).hexdigest()


def evenly_spaced(n: int, k: int) -> list[int]:
    """k indexes spread evenly over range(n), e.g. evenly_spaced(9, 3) == [1, 4, 7]."""
    return [int((i + 0.5) * n / k) for i in range(k)]


def deal(items: list, counts: dict[str, int]) -> dict[str, list]:
    """Deal items (in order) into buckets of the given sizes, so each bucket gets an even spread."""
    assert sum(counts.values()) == len(items), (counts, len(items))
    out: dict[str, list] = {name: [] for name in counts}
    for j, item in enumerate(items):
        # The bucket furthest behind its fair share so far gets the next item.
        name = max(counts, key=lambda b: (counts[b] * (j + 1) / len(items) - len(out[b]), counts[b]))
        out[name].append(item)
    return out


def split_days(ids: list[str], days: int) -> list[list[str]]:
    """Split ids into `days` parts in order, as even as possible (earlier days get the extra one)."""
    out, start = [], 0
    for d in range(days):
        size = len(ids) // days + (1 if d < len(ids) % days else 0)
        out.append(ids[start : start + size])
        start += size
    return out


def load_motif(motif: str) -> list[dict]:
    puzzles = json.loads((PUZZLES / f"{motif}.json").read_text())["puzzles"]
    explanations = json.loads((EXPLANATIONS / f"{motif}.json").read_text())["explanations"]
    missing = [p["id"] for p in puzzles if p["id"] not in explanations]
    if missing:
        sys.exit(f"{motif}: no explanation for {', '.join(missing)}")
    return sorted(puzzles, key=lambda p: (p["rating"], p["id"]))


def build() -> dict:
    motifs = sorted({w["motif"] for w in WEEKS} | {m for w in WEEKS for m in w["checkpoint"]})
    pools = {m: load_motif(m) for m in motifs}

    # For each motif: new puzzles, plus the held-out puzzles dealt to checkpoints and the reserve.
    new_ids: dict[str, list[str]] = {}
    held: dict[str, dict[str, list[str]]] = {}
    for m, pool in pools.items():
        weeks_new = [w for w in WEEKS if w["motif"] == m]
        n_new = sum(w["new_per_day"] * PUZZLE_DAYS_PER_WEEK for w in weeks_new)
        counts = {f"week{w['week']}": w["checkpoint"][m] for w in WEEKS if m in w["checkpoint"]}
        n_held = len(pool) - n_new
        counts["reserve"] = n_held - sum(counts.values())
        if counts["reserve"] < 0:
            sys.exit(f"{m}: {len(pool)} puzzles are not enough ({n_new} new + checkpoints {counts})")
        held_idx = set(evenly_spaced(len(pool), n_held))
        held[m] = deal([p["id"] for i, p in enumerate(pool) if i in held_idx], counts)
        new_ids[m] = [p["id"] for i, p in enumerate(pool) if i not in held_idx]

    days = []
    for w in WEEKS:
        first = (w["week"] - 1) * (PUZZLE_DAYS_PER_WEEK + 1) + 1
        start = sum(x["new_per_day"] * PUZZLE_DAYS_PER_WEEK for x in WEEKS if x["motif"] == w["motif"] and x["week"] < w["week"])
        week_ids = new_ids[w["motif"]][start : start + w["new_per_day"] * PUZZLE_DAYS_PER_WEEK]
        for i, ids in enumerate(split_days(week_ids, PUZZLE_DAYS_PER_WEEK)):
            days.append({"day": first + i, "week": w["week"], "stage": w["stage"], "type": "puzzles", "motif": w["motif"], "puzzles": ids})
        checkpoint = sorted((i for m in w["checkpoint"] for i in held[m][f"week{w['week']}"]), key=stable_order)
        days.append(
            {
                "day": first + PUZZLE_DAYS_PER_WEEK,
                "week": w["week"],
                "stage": w["stage"],
                "type": "checkpoint",
                "motifs": sorted(w["checkpoint"]),
                "puzzles": checkpoint,
            }
        )

    reserve = {m: held[m]["reserve"] for m in motifs}
    all_ids = [i for d in days for i in d["puzzles"]] + [i for ids in reserve.values() for i in ids]
    assert len(all_ids) == len(set(all_ids)), "a puzzle is used twice"
    assert len(all_ids) == sum(len(p) for p in pools.values()), "a puzzle is unused"
    return {
        "version": 1,
        "note": "Generated by pipeline/build_curriculum.py. Don't edit by hand.",
        "days": days,
        "reserve": reserve,
    }


def main() -> int:
    curriculum = build()
    OUT.write_text(json.dumps(curriculum, ensure_ascii=False, indent=1) + "\n")
    for d in curriculum["days"]:
        label = d.get("motif") or "checkpoint: " + ", ".join(d["motifs"])
        print(f"  day {d['day']:2} (week {d['week']}): {len(d['puzzles']):2} puzzles  {label}", file=sys.stderr)
    for m, ids in curriculum["reserve"].items():
        print(f"  reserve {m}: {len(ids)}", file=sys.stderr)
    print(f"Wrote {OUT.relative_to(ROOT)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
