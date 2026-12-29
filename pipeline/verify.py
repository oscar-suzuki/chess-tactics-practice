"""Check written explanations against the board and the engine facts.

An explanation file looks like this (one entry per puzzle id, in the shape of the
`Explanation` type in web/src/data/puzzles.ts):

    {"motif": "hangingPiece", "explanations": {"xi9HI": {"hint": ..., "observations": [...],
                                                        "steps": [...], "alternatives": [...]}}}

The puzzles (id, fen, moves) come from a facts file written by analyze.py. A plain
puzzles file with only id, fen and moves also works; then the alternatives are not
compared with the engine.

Checks, per puzzle:
  - shape: required fields, both `en` and `ja` filled in (`ja` written in Japanese),
    one step per move
  - squares: highlights and arrows name real squares; an arrow starts on a piece
  - pieces: "the knight on c3" / 「c3のナイト」 matches the board (and the colour,
    when the text says white/black/your/their or 白/黒/あなたの/相手の)
  - moves: every move written in SAN (Rxd1+, Nc7, bxc3, O-O) is legal, and a written
    "+" or "#" is right
  - checkmate: a step that says "checkmate" / 「チェックメイト」 is about a mating move,
    and a mating move says so
  - undefended: "the rook on d1 is undefended" / 「d1のルークは守られていない」 only
    when no piece of its own side defends it
  - alternatives: legal at a player move, listed in the facts, and the refutation
    matches the engine's line

Which positions a sentence may talk about:
  - hint and observations: any position of the solution line (they describe the plan)
  - steps[i]: the positions just before and just after moves[i]
  - an alternative: the position where it is played, after it, and after each
    refutation move

Example:
    pipeline/.venv/bin/python pipeline/verify.py data/explanations/hangingPiece.json
"""

import argparse
import json
import re
import sys
from pathlib import Path

import chess

PIECES_EN = {"king": chess.KING, "queen": chess.QUEEN, "rook": chess.ROOK, "bishop": chess.BISHOP, "knight": chess.KNIGHT, "pawn": chess.PAWN}
PIECES_JA = {"キング": chess.KING, "クイーン": chess.QUEEN, "ルーク": chess.ROOK, "ビショップ": chess.BISHOP, "ナイト": chess.KNIGHT, "ポーン": chess.PAWN}

SQ = r"[a-h][1-8]"
SQUARE_RE = re.compile(rf"^{SQ}$")
# Moves in SAN. A bare pawn push like "f4" is read as a square, not a move.
SAN_RE = re.compile(r"(?<![A-Za-z0-9])(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN])([+#]?)(?![A-Za-z0-9])")

EN_SQ_LIST = rf"{SQ}(?:(?:, and |, | and ){SQ})*"
PIECE_ON_EN = re.compile(rf"\b(?:(white|black|your|their)(?:'s)? )?(king|queen|rook|bishop|knight|pawn)(s?) on ({EN_SQ_LIST})", re.IGNORECASE)
JA_SQ_LIST = rf"{SQ}(?:[・、と]{SQ})*"
PIECE_ON_JA = re.compile(rf"({JA_SQ_LIST})の(白の|黒の|白|黒|あなたの|相手の)?(キング|クイーン|ルーク|ビショップ|ナイト|ポーン)")

UNDEFENDED_EN = [
    re.compile(rf"\b(?:undefended|unprotected) (?:(?:white|black|your|their)(?:'s)? )?(?:king|queen|rook|bishop|knight|pawn) on ({SQ})", re.IGNORECASE),
    re.compile(rf"\b({SQ}) is (?:now |still |left )?(?:undefended|unprotected)", re.IGNORECASE),
]
UNDEFENDED_JA = [
    re.compile(rf"({SQ})(?:の[^\s、。]{{0,8}}?)?(?:は|が)(?:もう|今|まだ)?(?:無防備|守られていない|守られていません)"),
    re.compile(rf"(?:無防備な|守られていない)({SQ})の"),
]

CHECKMATE_EN = re.compile(r"\bcheckmate\b", re.IGNORECASE)
CHECKMATE_JA = re.compile(r"チェックメイト")
JAPANESE_RE = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")


def split_squares(text: str) -> list[str]:
    return re.findall(SQ, text)


class Checker:
    def __init__(self, puzzle: dict, expl: dict):
        self.puzzle = puzzle
        self.expl = expl
        self.errors: list[str] = []
        self.board0 = chess.Board(puzzle["fen"])
        self.player = not self.board0.turn  # the opponent plays moves[0]
        self.boards = [self.board0.copy()]
        self.moves: list[chess.Move] = []
        for uci in puzzle["moves"]:
            b = self.boards[-1].copy()
            m = chess.Move.from_uci(uci)
            if m not in b.legal_moves:
                raise ValueError(f"solution move {uci} is illegal")
            self.moves.append(m)
            b.push(m)
            self.boards.append(b)
        # Facts from analyze.py: alternatives per move index, if present.
        self.fact_alts = {p["index"]: p.get("alternatives", []) for p in puzzle.get("plies", []) if p.get("by") == "player"}

    def err(self, where: str, msg: str) -> None:
        self.errors.append(f"{where}: {msg}")

    # ---------- shape ----------

    def localized(self, where: str, value) -> bool:
        if not isinstance(value, dict) or not isinstance(value.get("en"), str) or not isinstance(value.get("ja"), str):
            self.err(where, "needs {en, ja} strings")
            return False
        if not value["en"].strip() or not value["ja"].strip():
            self.err(where, "empty text")
            return False
        if not JAPANESE_RE.search(value["ja"]):
            self.err(where, "ja text has no Japanese in it")
        if JAPANESE_RE.search(value["en"]):
            self.err(where, "en text has Japanese in it")
        return True

    def squares(self, where: str, squares) -> list[str]:
        if not isinstance(squares, list) or not all(isinstance(s, str) and SQUARE_RE.match(s) for s in squares):
            self.err(where, f"not a list of squares: {squares!r}")
            return []
        return squares

    def arrows(self, where: str, arrows, boards: list[chess.Board]) -> None:
        if not isinstance(arrows, list):
            self.err(where, "arrows must be a list")
            return
        for a in arrows:
            if not (isinstance(a, list) and len(a) == 2 and all(isinstance(s, str) and SQUARE_RE.match(s) for s in a)):
                self.err(where, f"bad arrow {a!r}")
                continue
            sq = chess.parse_square(a[0])
            if not any(b.piece_at(sq) for b in boards):
                self.err(where, f"arrow {a[0]}->{a[1]} starts on an empty square")

    # ---------- text ----------

    def text(self, where: str, value: dict, boards: list[chess.Board]) -> None:
        for lang in ("en", "ja"):
            t = value[lang]
            self.pieces(f"{where}.{lang}", t, lang, boards)
            self.san_moves(f"{where}.{lang}", t, boards)
            self.undefended(f"{where}.{lang}", t, lang, boards)

    def color_word(self, word: str | None) -> chess.Color | None:
        if not word:
            return None
        w = word.lower().removesuffix("の")
        return {"white": chess.WHITE, "白": chess.WHITE, "black": chess.BLACK, "黒": chess.BLACK,
                "your": self.player, "あなた": self.player, "their": not self.player, "相手": not self.player}.get(w)

    def pieces(self, where: str, t: str, lang: str, boards: list[chess.Board]) -> None:
        if lang == "en":
            # Only a plural ("pawns on f7, g7 and h7") takes a list of squares.
            found = [(m.group(1), PIECES_EN[m.group(2).lower()], m.group(4) if m.group(3) else m.group(4)[:2])
                     for m in PIECE_ON_EN.finditer(t)]
        else:
            found = [(m.group(2), PIECES_JA[m.group(3)], m.group(1)) for m in PIECE_ON_JA.finditer(t)]
        for color_text, ptype, sq_text in found:
            color = self.color_word(color_text)
            for name in split_squares(sq_text):
                sq = chess.parse_square(name)

                def ok(b: chess.Board) -> bool:
                    p = b.piece_at(sq)
                    return p is not None and p.piece_type == ptype and (color is None or p.color == color)

                if not any(ok(b) for b in boards):
                    label = (f"{chess.COLOR_NAMES[color]} " if color is not None else "") + chess.piece_name(ptype)
                    self.err(where, f"says {label} on {name}, but the board doesn't have that")

    def san_moves(self, where: str, t: str, boards: list[chess.Board]) -> None:
        for m in SAN_RE.finditer(t):
            san, suffix = m.group(1), m.group(2)
            # The same move can be check in one position and mate in another: collect all.
            found = []
            for b in boards:
                for side in (b, self.flipped(b)):
                    if side is None:
                        continue
                    try:
                        found.append(side.san(side.parse_san(san)))
                    except ValueError:
                        continue
            if not found:
                self.err(where, f"move {san}{suffix} is not legal here")
            elif suffix and not any(f.endswith(suffix) for f in found):
                self.err(where, f"writes {san}{suffix}, but the move is {found[0]}")

    @staticmethod
    def flipped(b: chess.Board) -> chess.Board | None:
        """The same position with the other side to move (for "next you play ..." sentences)."""
        if b.is_check():
            return None
        f = b.copy()
        f.push(chess.Move.null())
        return f

    def undefended(self, where: str, t: str, lang: str, boards: list[chess.Board]) -> None:
        patterns = UNDEFENDED_EN if lang == "en" else UNDEFENDED_JA
        for pat in patterns:
            for m in pat.finditer(t):
                sq = chess.parse_square(m.group(1))
                with_piece = [b for b in boards if b.piece_at(sq)]
                if not with_piece:
                    continue  # an empty square: the sentence is about the square, not a piece
                if not any(not b.attackers(b.piece_at(sq).color, sq) for b in with_piece):
                    self.err(where, f"says {m.group(1)} is undefended, but it is defended")

    def checkmate_claim(self, where: str, value: dict, is_mate: bool, mate_in_line: bool) -> None:
        says = bool(CHECKMATE_EN.search(value["en"])), bool(CHECKMATE_JA.search(value["ja"]))
        if is_mate and not all(says):
            self.err(where, "the move is checkmate, but the text doesn't say so in " + " and ".join(l for l, s in zip(("en", "ja"), says) if not s))
        if not is_mate and any(says) and not mate_in_line:
            self.err(where, "mentions checkmate, but there is no checkmate in this line")

    # ---------- parts ----------

    def run(self) -> list[str]:
        e = self.expl
        for key in ("hint", "observations", "steps", "alternatives"):
            if key not in e:
                self.err("explanation", f"missing {key}")
        if self.errors:
            return self.errors

        line_mates = self.boards[-1].is_checkmate()

        if self.localized("hint", e["hint"]):
            self.text("hint", e["hint"], self.boards)

        if not isinstance(e["observations"], list) or not e["observations"]:
            self.err("observations", "needs at least one")
        else:
            for i, o in enumerate(e["observations"]):
                w = f"observations[{i}]"
                if self.localized(f"{w}.text", o.get("text")):
                    self.text(f"{w}.text", o["text"], self.boards)
                if "highlight" in o:
                    self.squares(f"{w}.highlight", o["highlight"])

        steps = e["steps"]
        if not isinstance(steps, list) or len(steps) != len(self.moves):
            self.err("steps", f"needs {len(self.moves)} steps (one per move), has {len(steps) if isinstance(steps, list) else '?'}")
        else:
            for i, s in enumerate(steps):
                w = f"steps[{i}]"
                ctx = [self.boards[i], self.boards[i + 1]]
                if self.localized(f"{w}.why", s.get("why")):
                    self.text(f"{w}.why", s["why"], ctx)
                    self.checkmate_claim(f"{w}.why", s["why"], self.boards[i + 1].is_checkmate(), line_mates)
                if "arrows" in s:
                    self.arrows(f"{w}.arrows", s["arrows"], ctx)
                if "highlight" in s:
                    self.squares(f"{w}.highlight", s["highlight"])

        if not isinstance(e["alternatives"], list):
            self.err("alternatives", "must be a list")
        else:
            for i, a in enumerate(e["alternatives"]):
                self.alternative(f"alternatives[{i}]", a, line_mates)
        return self.errors

    def alternative(self, w: str, a: dict, line_mates: bool) -> None:
        at = a.get("atMove")
        if not isinstance(at, int) or not 0 <= at < len(self.moves):
            self.err(w, f"bad atMove {at!r}")
            return
        board = self.boards[at]
        if board.turn != self.player:
            self.err(w, f"atMove {at} is the opponent's move")
            return
        try:
            move = chess.Move.from_uci(a.get("move", ""))
        except ValueError:
            move = None
        if move is None or move not in board.legal_moves:
            self.err(w, f"move {a.get('move')!r} is not legal at move {at}")
            return
        if move == self.moves[at]:
            self.err(w, "the alternative is the solution move")

        ctx = [board]
        b = board.copy()
        b.push(move)
        ctx.append(b.copy())
        refutation = a.get("refutation", [])
        for uci in refutation:
            try:
                r = chess.Move.from_uci(uci)
            except ValueError:
                r = None
            if r is None or r not in b.legal_moves:
                self.err(w, f"refutation move {uci!r} is not legal")
                break
            b.push(r)
            ctx.append(b.copy())

        if at in self.fact_alts:
            fact = next((f for f in self.fact_alts[at] if f["uci"] == a["move"]), None)
            if fact is None:
                self.err(w, f"{a['move']} is not one of the alternatives in the facts")
            else:
                # Compare the refutation with the engine's line (in SAN).
                rb = board.copy()
                rb.push(move)
                ours = []
                for uci in refutation:
                    r = chess.Move.from_uci(uci)
                    if r not in rb.legal_moves:
                        break
                    ours.append(rb.san(r))
                    rb.push(r)
                engine = fact.get("refutation", [])
                if ours != engine[: len(ours)]:
                    self.err(w, f"refutation {ours} differs from the engine's {engine}")

        if self.localized(f"{w}.why", a.get("why")):
            self.text(f"{w}.why", a["why"], ctx)
            refutation_mates = ctx[-1].is_checkmate()
            says = CHECKMATE_EN.search(a["why"]["en"]) or CHECKMATE_JA.search(a["why"]["ja"])
            if says and not (line_mates or refutation_mates):
                self.err(f"{w}.why", "mentions checkmate, but neither the solution nor the refutation mates")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("explanations", type=Path, help="an explanation file (data/explanations/*.json)")
    p.add_argument("--facts", type=Path, help="facts or puzzles file (default: data/facts/<same name>)")
    args = p.parse_args()

    facts_path = args.facts or args.explanations.parent.parent / "facts" / args.explanations.name
    puzzles = {pz["id"]: pz for pz in json.loads(facts_path.read_text())["puzzles"]}
    explanations = json.loads(args.explanations.read_text())["explanations"]

    failed = 0
    for pid, expl in explanations.items():
        if pid not in puzzles:
            print(f"{pid}: not in {facts_path}")
            failed += 1
            continue
        try:
            errors = Checker(puzzles[pid], expl).run()
        except ValueError as exc:
            errors = [str(exc)]
        if errors:
            failed += 1
            print(f"{pid}: {len(errors)} problem(s)")
            for e in errors:
                print(f"  - {e}")

    missing = len(puzzles) - len(set(puzzles) & set(explanations))
    print(f"\nChecked {len(explanations)} explanations: {len(explanations) - failed} OK, {failed} with problems. "
          f"{missing} of {len(puzzles)} puzzles have no explanation yet.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
