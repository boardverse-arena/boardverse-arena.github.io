const BACK_RANK = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
const FILES = 'abcdefgh';

/**
 * Complete Chess rules engine (legal moves, check, checkmate, stalemate, castling, en passant, promotion).
 */
export class ChessRulesEngine {
  constructor() {
    this.playerIds = [];
    this.playerNames = {};
    this.colorOf = {};
    this.board = [];
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null; // { r, c }
    this.captured = { w: [], b: [] };
    this.lastMove = null;
    this.inCheck = null;
    this.gameOver = false;
    this.winnerId = null;
    this.resultText = '';
  }

  init(playerIds, playerNames) {
    this.playerIds = [...playerIds];
    this.playerNames = { ...playerNames };
    this.colorOf = { [this.playerIds[0]]: 'w', [this.playerIds[1]]: 'b' };
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let c = 0; c < 8; c++) {
      this.board[0][c] = { color: 'b', type: BACK_RANK[c] };
      this.board[1][c] = { color: 'b', type: 'P' };
      this.board[6][c] = { color: 'w', type: 'P' };
      this.board[7][c] = { color: 'w', type: BACK_RANK[c] };
    }
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.captured = { w: [], b: [] };
    this.lastMove = null;
    this.inCheck = null;
    this.gameOver = false;
    this.winnerId = null;
    this.resultText = '';
  }

  handleAction(playerId, action) {
    if (this.gameOver) return { ok: false, error: 'Game is already over' };
    if (action.type === 'resign') {
      const loserColor = this.colorOf[playerId];
      const winnerColor = loserColor === 'w' ? 'b' : 'w';
      this.winnerId = this._idForColor(winnerColor);
      this.gameOver = true;
      this.resultText = `${this.playerNames[playerId]} resigned. ${this.playerNames[this.winnerId]} wins!`;
      return { ok: true, eventMessage: this.resultText };
    }
    if (action.type !== 'move') return { ok: false, error: 'Unknown chess action' };

    const myColor = this.colorOf[playerId];
    if (myColor !== this.turn) return { ok: false, error: 'Not your turn' };

    const { fromR, fromC, toR, toC, promotion } = action;
    const legal = this.getLegalMoves(myColor).find(
      (m) => m.fromR === fromR && m.fromC === fromC && m.toR === toR && m.toC === toC
    );
    if (!legal) return { ok: false, error: 'Illegal move' };

    const piece = this.board[fromR][fromC];
    const promo = promotion && ['Q', 'R', 'B', 'N'].includes(promotion) ? promotion : 'Q';
    this._applyMove(legal, promo);
    this.lastMove = { fromR, fromC, toR, toC };

    const nextColor = this.turn === 'w' ? 'b' : 'w';
    this.turn = nextColor;
    const nextInCheck = isKingInCheck(this.board, nextColor);
    this.inCheck = nextInCheck ? nextColor : null;

    const notation = `${FILES[fromC]}${8 - fromR}→${FILES[toC]}${8 - toR}`;
    const nextMoves = this.getLegalMoves(nextColor);

    if (nextMoves.length === 0) {
      this.gameOver = true;
      if (nextInCheck) {
        this.winnerId = playerId;
        this.resultText = `Checkmate! ${this.playerNames[playerId]} wins (${notation})!`;
      } else {
        this.winnerId = null;
        this.resultText = `Stalemate — Draw (${notation})!`;
      }
      return { ok: true, eventMessage: this.resultText };
    }

    const checkSuffix = nextInCheck ? ' (Check!)' : '';
    return {
      ok: true,
      eventMessage: `${this.playerNames[playerId]} played ${piece.type} ${notation}${checkSuffix}`,
    };
  }

  getLegalMoves(color) {
    const pseudo = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.color === color) {
          this._collectPseudoMoves(r, c, p, pseudo);
        }
      }
    }
    return pseudo.filter((m) => {
      const snap = this._snapshot();
      this._applyMove(m, 'Q');
      const ok = !isKingInCheck(this.board, color);
      this._restore(snap);
      return ok;
    });
  }

  getStateForPlayer(playerId) {
    const myColor = this.colorOf[playerId] || 'w';
    const currentPlayerId = this.gameOver ? null : this._idForColor(this.turn);
    return {
      gameId: 'chess',
      board: this.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
      turn: this.turn,
      myColor,
      currentPlayerId,
      inCheck: this.inCheck,
      lastMove: this.lastMove,
      captured: { w: [...this.captured.w], b: [...this.captured.b] },
      legalMoves: this.turn === myColor && !this.gameOver ? this.getLegalMoves(myColor) : [],
      gameOver: this.gameOver,
      winnerId: this.winnerId,
      resultText: this.resultText,
      players: this.playerIds.map((pid) => ({
        id: pid,
        name: this.playerNames[pid],
        color: this.colorOf[pid],
        isCurrent: pid === currentPlayerId,
      })),
    };
  }

  _collectPseudoMoves(r, c, p, out) {
    const dir = p.color === 'w' ? -1 : 1;
    const enemy = p.color === 'w' ? 'b' : 'w';

    if (p.type === 'P') {
      const nr = r + dir;
      if (inBounds(nr, c) && !this.board[nr][c]) {
        out.push({ fromR: r, fromC: c, toR: nr, toC: c, isPromo: nr === 0 || nr === 7 });
        const startRow = p.color === 'w' ? 6 : 1;
        if (r === startRow && !this.board[r + dir * 2][c]) {
          out.push({ fromR: r, fromC: c, toR: r + dir * 2, toC: c, isDoublePawn: true });
        }
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        if (this.board[nr][nc]?.color === enemy) {
          out.push({ fromR: r, fromC: c, toR: nr, toC: nc, isPromo: nr === 0 || nr === 7 });
        } else if (this.enPassant && this.enPassant.r === nr && this.enPassant.c === nc) {
          out.push({ fromR: r, fromC: c, toR: nr, toC: nc, isEnPassant: true });
        }
      }
    } else if (p.type === 'N') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc) && this.board[nr][nc]?.color !== p.color) {
          out.push({ fromR: r, fromC: c, toR: nr, toC: nc });
        }
      }
    } else if (p.type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc) && this.board[nr][nc]?.color !== p.color) {
            out.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          }
        }
      }
      const row = p.color === 'w' ? 7 : 0;
      if (r === row && c === 4 && !isKingInCheck(this.board, p.color)) {
        if (this.castling[`${p.color}K`] && !this.board[row][5] && !this.board[row][6] &&
            !isSquareAttacked(this.board, row, 5, enemy) && !isSquareAttacked(this.board, row, 6, enemy)) {
          out.push({ fromR: r, fromC: c, toR: row, toC: 6, isCastle: 'K' });
        }
        if (this.castling[`${p.color}Q`] && !this.board[row][3] && !this.board[row][2] && !this.board[row][1] &&
            !isSquareAttacked(this.board, row, 3, enemy) && !isSquareAttacked(this.board, row, 2, enemy)) {
          out.push({ fromR: r, fromC: c, toR: row, toC: 2, isCastle: 'Q' });
        }
      }
    } else {
      const dirs = p.type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
        : p.type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
        : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          const target = this.board[nr][nc];
          if (!target) {
            out.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          } else {
            if (target.color === enemy) out.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    }
  }

  _applyMove(m, promo) {
    const piece = this.board[m.fromR][m.fromC];
    const target = this.board[m.toR][m.toC];
    if (target) this.captured[piece.color].push(target.type);
    if (m.isEnPassant) {
      const capR = piece.color === 'w' ? m.toR + 1 : m.toR - 1;
      const epTarget = this.board[capR][m.toC];
      if (epTarget) this.captured[piece.color].push(epTarget.type);
      this.board[capR][m.toC] = null;
    }

    this.board[m.toR][m.toC] = m.isPromo ? { color: piece.color, type: promo } : piece;
    this.board[m.fromR][m.fromC] = null;

    if (m.isCastle === 'K') {
      this.board[m.toR][5] = this.board[m.toR][7];
      this.board[m.toR][7] = null;
    } else if (m.isCastle === 'Q') {
      this.board[m.toR][3] = this.board[m.toR][0];
      this.board[m.toR][0] = null;
    }

    if (piece.type === 'K') {
      this.castling[`${piece.color}K`] = false;
      this.castling[`${piece.color}Q`] = false;
    } else if (piece.type === 'R') {
      if (m.fromC === 0) this.castling[`${piece.color}Q`] = false;
      if (m.fromC === 7) this.castling[`${piece.color}K`] = false;
    }
    if (target?.type === 'R') {
      if (m.toC === 0) this.castling[`${target.color}Q`] = false;
      if (m.toC === 7) this.castling[`${target.color}K`] = false;
    }

    this.enPassant = m.isDoublePawn
      ? { r: (m.fromR + m.toR) / 2, c: m.fromC }
      : null;
  }

  _snapshot() {
    return {
      board: this.board.map((r) => r.map((c) => (c ? { ...c } : null))),
      castling: { ...this.castling },
      enPassant: this.enPassant ? { ...this.enPassant } : null,
      captured: { w: [...this.captured.w], b: [...this.captured.b] },
    };
  }

  _restore(s) {
    this.board = s.board;
    this.castling = s.castling;
    this.enPassant = s.enPassant;
    this.captured = s.captured;
  }

  _idForColor(color) {
    return this.playerIds.find((id) => this.colorOf[id] === color) || this.playerIds[0];
  }
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function isKingInCheck(board, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'K') {
        return isSquareAttacked(board, r, c, enemy);
      }
    }
  }
  return false;
}

function isSquareAttacked(board, r, c, byColor) {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    if (inBounds(r + pawnDir, c + dc) && board[r + pawnDir][c + dc]?.color === byColor &&
        board[r + pawnDir][c + dc]?.type === 'P') return true;
  }
  for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    if (inBounds(r + dr, c + dc) && board[r + dr][c + dc]?.color === byColor &&
        board[r + dr][c + dc]?.type === 'N') return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr || dc) && inBounds(r + dr, c + dc) && board[r + dr][c + dc]?.color === byColor &&
          board[r + dr][c + dc]?.type === 'K') return true;
    }
  }
  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let nr = r + dr, nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) { if (p.color === byColor && (p.type === 'B' || p.type === 'Q')) return true; break; }
      nr += dr; nc += dc;
    }
  }
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let nr = r + dr, nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) { if (p.color === byColor && (p.type === 'R' || p.type === 'Q')) return true; break; }
      nr += dr; nc += dc;
    }
  }
  return false;
}

