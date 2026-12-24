import { ChessRulesEngine, isKingInCheck } from './chess-rules.js';

const VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

/**
 * 2-ply Chess AI & Hint engine that detects checkmate-in-1, stalemate, and mate threats.
 */
export function chooseChessAiMove(state, difficulty = 'hard') {
  const moves = state.legalMoves || [];
  if (moves.length === 0) return { type: 'resign' };

  if (difficulty === 'easy') {
    const pick = moves[Math.floor(Math.random() * moves.length)];
    return { type: 'move', fromR: pick.fromR, fromC: pick.fromC, toR: pick.toR, toC: pick.toC, promotion: 'Q' };
  }

  const aiColor = state.turn;
  const oppColor = aiColor === 'w' ? 'b' : 'w';

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of moves) {
    const sim = cloneEngineFromState(state);
    sim._applyMove(move, 'Q');
    sim.turn = oppColor;

    const oppMoves = sim.getLegalMoves(oppColor);
    let score;
    if (oppMoves.length === 0) {
      score = isKingInCheck(sim.board, oppColor) ? 100000 : 0;
    } else if (difficulty === 'medium') {
      score = evaluateBoard(sim.board, aiColor);
    } else {
      let worstReply = Infinity;
      for (const reply of oppMoves) {
        const snap = sim._snapshot();
        sim._applyMove(reply, 'Q');
        let evalVal;
        if (sim.getLegalMoves(aiColor).length === 0) {
          evalVal = isKingInCheck(sim.board, aiColor) ? -100000 : 0;
        } else {
          evalVal = evaluateBoard(sim.board, aiColor);
          if (isKingInCheck(sim.board, aiColor)) evalVal -= 35;
        }
        if (evalVal < worstReply) worstReply = evalVal;
        sim._restore(snap);
      }
      score = worstReply;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)];
  return {
    type: 'move',
    fromR: chosen.fromR,
    fromC: chosen.fromC,
    toR: chosen.toR,
    toC: chosen.toC,
    promotion: 'Q',
  };
}

function cloneEngineFromState(state) {
  const eng = new ChessRulesEngine();
  eng.board = state.board.map((r) => r.map((c) => (c ? { ...c } : null)));
  eng.turn = state.turn;
  eng.castling = { wK: false, wQ: false, bK: false, bQ: false };
  eng.enPassant = null;
  eng.captured = { w: [], b: [] };
  return eng;
}

function evaluateBoard(board, myColor) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      let val = VALUES[p.type] || 0;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 14;
      if (p.type === 'P') {
        val += (p.color === 'w' ? (6 - r) : (r - 1)) * 8;
      }
      score += p.color === myColor ? val : -val;
    }
  }
  return score;
}
