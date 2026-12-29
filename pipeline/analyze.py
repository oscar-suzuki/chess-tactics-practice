"""Analyze selected puzzles with Stockfish and extract tactical facts.

For every puzzle this records, move by move:
  - engine checks: Stockfish's top moves at each of the player's moves, whether the
    solution move is the best one, and whether it is the only clearly winning move
  - board facts: what was captured and whether it was defended, checks, checkmate,
    pieces attacked after the move, hanging pieces, pins, the enemy king's escape
    squares, and the material count
  - tempting alternatives: the player's other captures and checks, with the
    engine's answer to each (these become the "why not?" explanations)

The explanations in step 5 are written only from these facts.

Example:
    pipeline/.venv/bin/python pipeline/analyze.py data/puzzles/hangingPiece.json --limit 12 \
        --out data/facts/hangingPiece.json
"""

import argparse
import json
import sys
import time
from pathlib import Path

import chess
import chess.engine

VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
NAMES = {chess.PAWN: "pawn", chess.KNIGHT: "knight", chess.BISHOP: "bishop", chess.ROOK: "rook", chess.QUEEN: "queen", chess.KING: "king"}

# A move counts as "clearly winning" at +2 pawns or more for the player.
WINNING_CP = 200
MAX_ALTERNATIVES = 5


def color_name(color: chess.Color) -> str:
    return "white" if color == chess.WHITE else "black"


def piece_info(board: chess.Board, square: chess.Square) -> dict:
    piece = board.piece_at(square)
    assert piece is not None
    return {"piece": NAMES[piece.piece_type], "color": color_name(piece.color), "square": chess.square_name(square)}


def score_json(score: chess.engine.PovScore, pov: chess.Color) -> dict:
    s = score.pov(pov)
    if s.is_mate():
        return {"mate": s.mate()}
    return {"cp": s.score()}


def score_value(score: dict) -> int:
    """Turn a score into one number for comparing (mates count as huge)."""
    if "mate" in score:
        m = score["mate"]
        return 100_000 - m if m > 0 else -100_000 - m
    return score["cp"]


def material(board: chess.Board, pov: chess.Color) -> dict:
    mine = sum(VALUES[p.piece_type] for p in board.piece_map().values() if p.color == pov)
    theirs = sum(VALUES[p.piece_type] for p in board.piece_map().values() if p.color != pov)
    return {"player": mine, "opponent": theirs, "balance": mine - theirs}


def hanging_pieces(board: chess.Board, color: chess.Color) -> list[dict]:
    """Pieces of `color` that are attacked and either undefended or attacked by a cheaper piece."""
    result = []
    for square, piece in board.piece_map().items():
        if piece.color != color or piece.piece_type == chess.KING:
            continue
        attackers = board.attackers(not color, square)
        if not attackers:
            continue
        defenders = board.attackers(color, square)
        cheapest = min(VALUES[board.piece_type_at(a)] for a in attackers)
        if not defenders or cheapest < VALUES[piece.piece_type]:
            info = piece_info(board, square)
            info["attackedBy"] = [piece_info(board, a) for a in attackers]
            info["defendedBy"] = [piece_info(board, d) for d in defenders]
            result.append(info)
    return result


def pinned_pieces(board: chess.Board, color: chess.Color) -> list[dict]:
    """Pieces of `color` pinned to their own king."""
    result = []
    for square, piece in board.piece_map().items():
        if piece.color == color and piece.piece_type != chess.KING and board.is_pinned(color, square):
            info = piece_info(board, square)
            pinner = board.pin(color, square) & board.occupied_co[not color]
            info["pinnedBy"] = [piece_info(board, s) for s in pinner if board.piece_at(s) and board.piece_type_at(s) != chess.KING]
            result.append(info)
    return result


def king_escape_squares(board: chess.Board, color: chess.Color) -> list[str]:
    """Squares next to `color`'s king that are empty or hold an enemy piece and are not attacked."""
    king = board.king(color)
    if king is None:
        return []
    without_king = board.copy()
    without_king.remove_piece_at(king)  # so the king does not block attacks through its own square
    squares = []
    for sq in chess.SquareSet(chess.BB_KING_ATTACKS[king]):
        occupant = board.piece_at(sq)
        if occupant and occupant.color == color:
            continue
        if not without_king.is_attacked_by(not color, sq):
            squares.append(chess.square_name(sq))
    return squares


def position_facts(board: chess.Board, player: chess.Color) -> dict:
    """Facts about a position, from the player's point of view."""
    opponent = not player
    return {
        "fen": board.fen(),
        "toMove": color_name(board.turn),
        "inCheck": board.is_check(),
        "material": material(board, player),
        "hangingPlayerPieces": hanging_pieces(board, player),
        "hangingOpponentPieces": hanging_pieces(board, opponent),
        "pinnedPlayerPieces": pinned_pieces(board, player),
        "pinnedOpponentPieces": pinned_pieces(board, opponent),
        "opponentKingEscapes": king_escape_squares(board, opponent),
    }


def move_facts(board: chess.Board, move: chess.Move) -> dict:
    """Facts about a move, measured on the position before it is played."""
    mover = board.piece_at(move.from_square)
    assert mover is not None
    facts: dict = {
        "uci": move.uci(),
        "san": board.san(move),
        "piece": NAMES[mover.piece_type],
        "from": chess.square_name(move.from_square),
        "to": chess.square_name(move.to_square),
    }
    if board.is_capture(move):
        cap_sq = move.to_square
        if board.is_en_passant(move):
            cap_sq = chess.square(chess.square_file(move.to_square), chess.square_rank(move.from_square))
        captured = board.piece_at(cap_sq)
        assert captured is not None
        facts["captured"] = {
            **piece_info(board, cap_sq),
            "value": VALUES[captured.piece_type],
            "defendedBy": [piece_info(board, d) for d in board.attackers(captured.color, cap_sq)],
        }
    if move.promotion:
        facts["promotion"] = NAMES[move.promotion]

    after = board.copy()
    after.push(move)
    facts["givesCheck"] = after.is_check()
    facts["checkmate"] = after.is_checkmate()
    # Enemy pieces the moved piece attacks from its new square.
    targets = []
    for sq in after.attacks(move.to_square):
        p = after.piece_at(sq)
        if p and p.color != mover.color:
            targets.append(piece_info(after, sq))
    facts["movedPieceAttacks"] = targets
    # Can the moved piece be captured on its new square?
    facts["movedPieceAttackedBy"] = [piece_info(after, a) for a in after.attackers(not mover.color, move.to_square)]
    facts["movedPieceDefendedBy"] = [piece_info(after, d) for d in after.attackers(mover.color, move.to_square)]
    return facts


def engine_top_moves(engine: chess.engine.SimpleEngine, board: chess.Board, player: chess.Color, depth: int, n: int) -> list[dict]:
    infos = engine.analyse(board, chess.engine.Limit(depth=depth), multipv=n)
    result = []
    for info in infos:
        pv = info.get("pv", [])
        if not pv:
            continue
        line = board.copy()
        san_line = []
        for m in pv[:6]:
            san_line.append(line.san(m))
            line.push(m)
        result.append({"uci": pv[0].uci(), "san": san_line[0], "score": score_json(info["score"], player), "line": san_line})
    return result


def tempting_alternatives(engine, board: chess.Board, solution: chess.Move, player: chess.Color, depth: int) -> list[dict]:
    """The player's other captures and checks, with the engine's answer to each."""
    candidates = [m for m in board.legal_moves if m != solution and (board.is_capture(m) or board.gives_check(m))]

    def tempt(m: chess.Move) -> int:
        victim = board.piece_at(m.to_square)
        return (VALUES[victim.piece_type] if victim else 0) * 10 + (5 if board.gives_check(m) else 0)

    candidates.sort(key=tempt, reverse=True)
    result = []
    for m in candidates[:MAX_ALTERNATIVES]:
        facts = move_facts(board, m)
        after = board.copy()
        after.push(m)
        if after.is_game_over():
            facts["score"] = {"mate": 0} if after.is_checkmate() else {"cp": 0}
            facts["refutation"] = []
        else:
            reply = engine_top_moves(engine, after, player, depth, 1)
            facts["score"] = reply[0]["score"] if reply else None
            facts["refutation"] = reply[0]["line"][:3] if reply else []
        result.append(facts)
    return result


def analyze_puzzle(engine, puzzle: dict, depth: int) -> dict:
    board = chess.Board(puzzle["fen"])
    player = not board.turn  # the side NOT to move in the FEN; the opponent plays moves[0]
    plies = []
    problems = []

    for i, uci in enumerate(puzzle["moves"]):
        move = chess.Move.from_uci(uci)
        if move not in board.legal_moves:
            problems.append(f"move {i} ({uci}) is illegal")
            break
        by_player = board.turn == player
        ply: dict = {"index": i, "by": "player" if by_player else "opponent", "before": position_facts(board, player)}
        ply["move"] = move_facts(board, move)

        if by_player:
            top = engine_top_moves(engine, board, player, depth, 3)
            ply["engine"] = top
            best = top[0] if top else None
            second = top[1] if len(top) > 1 else None
            is_last = i == len(puzzle["moves"]) - 1
            after = board.copy()
            after.push(move)
            solution_is_best = bool(best) and (best["uci"] == uci or (is_last and after.is_checkmate()))
            only_winning = second is None or score_value(second["score"]) < WINNING_CP
            ply["check"] = {"solutionIsBest": solution_is_best, "onlyWinningMove": only_winning}
            if not solution_is_best:
                problems.append(f"move {i} ({ply['move']['san']}): engine prefers {best['san'] if best else '?'}")
            ply["alternatives"] = tempting_alternatives(engine, board, move, player, depth)

        board.push(move)
        plies.append(ply)

    return {
        "id": puzzle["id"],
        "rating": puzzle["rating"],
        "themes": puzzle["themes"],
        "fen": puzzle["fen"],
        "moves": puzzle["moves"],
        "playerColor": color_name(player),
        "plies": plies,
        "final": position_facts(board, player),
        "problems": problems,
    }


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("input", type=Path, help="a file written by select_puzzles.py")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--offset", type=int, default=0, help="skip this many puzzles")
    p.add_argument("--limit", type=int, default=None, help="analyze at most this many puzzles")
    p.add_argument("--depth", type=int, default=18)
    p.add_argument("--engine", default="stockfish")
    args = p.parse_args()

    data = json.loads(args.input.read_text())
    puzzles = data["puzzles"][args.offset :]
    if args.limit is not None:
        puzzles = puzzles[: args.limit]

    results = []
    start = time.time()
    with chess.engine.SimpleEngine.popen_uci(args.engine) as engine:
        for n, puzzle in enumerate(puzzles, 1):
            result = analyze_puzzle(engine, puzzle, args.depth)
            results.append(result)
            flags = []
            for ply in result["plies"]:
                if ply["by"] == "player":
                    c = ply["check"]
                    flags.append(("best" if c["solutionIsBest"] else "NOT-BEST") + ("/only" if c["onlyWinningMove"] else "/others-win"))
            print(f"[{n}/{len(puzzles)}] {result['id']} ({result['rating']}): {' '.join(flags)}", file=sys.stderr)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    out = {
        "motif": data["motif"],
        "source": data["source"],
        "engine": {"name": args.engine, "depth": args.depth},
        "puzzles": results,
    }
    args.out.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    bad = [r["id"] for r in results if r["problems"]]
    print(f"Wrote {len(results)} puzzles to {args.out} in {time.time() - start:.0f}s. Problems: {bad or 'none'}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
