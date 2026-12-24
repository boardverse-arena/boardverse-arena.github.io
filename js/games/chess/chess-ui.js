import { chooseChessAiMove } from './chess-ai.js';

const GLYPHS = {
  w: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  b: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

/**
 * Interactive 8x8 Chessboard UI with legal-move highlights, hints, and promotion picker.
 */
export class ChessUI {
  constructor(container, transport) {
    this.container = container;
    this.transport = transport;
    this.selected = null;
    this.hintMove = null;
    this.pendingPromo = null;
    this.lastPayload = null;
  }

  render(payload) {
    this.lastPayload = payload;
    const { state, yourId, eventMessage, isHost } = payload;
    const isMyTurn = state.currentPlayerId === yourId && !state.gameOver;
    if (!isMyTurn) {
      this.selected = null;
      this.hintMove = null;
    }

    const flipped = state.myColor === 'b';
    const me = state.players.find((p) => p.id === yourId);
    const opp = state.players.find((p) => p.id !== yourId);
    const legalFromSelected = this.selected
      ? state.legalMoves.filter((m) => m.fromR === this.selected.r && m.fromC === this.selected.c)
      : [];

    const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

    this.container.innerHTML = `
      <div class="chess-arena">
        <div class="chess-bar">
          <div class="chess-player-pill ${opp?.isCurrent ? 'active-turn' : ''}">
            <span class="chess-dot ${opp?.color === 'w' ? 'dot-white' : 'dot-black'}"></span>
            <strong>${escapeHtml(opp?.name || 'Opponent')}</strong>
            <span class="chess-captured">${(state.captured[opp?.color] || []).map((t) => GLYPHS[opp?.color === 'w' ? 'b' : 'w'][t]).join('')}</span>
          </div>
          <div class="chess-actions-top">
            ${isMyTurn ? '<button id="btn-chess-hint" class="btn btn-secondary btn-sm">💡 Hint</button>' : ''}
            ${!state.gameOver ? '<button id="btn-chess-resign" class="btn btn-ghost btn-sm">Resign</button>' : ''}
          </div>
        </div>

        <div class="chess-board" role="grid" aria-label="Chessboard">
          ${rows
            .map((r) =>
              cols
                .map((c) => {
                  const piece = state.board[r][c];
                  const isLight = (r + c) % 2 === 0;
                  const isSel = this.selected && this.selected.r === r && this.selected.c === c;
                  const targetMove = legalFromSelected.find((m) => m.toR === r && m.toC === c);
                  const isLast =
                    state.lastMove &&
                    ((state.lastMove.fromR === r && state.lastMove.fromC === c) ||
                      (state.lastMove.toR === r && state.lastMove.toC === c));
                  const isHint =
                    this.hintMove &&
                    ((this.hintMove.fromR === r && this.hintMove.fromC === c) ||
                      (this.hintMove.toR === r && this.hintMove.toC === c));
                  const isCheckSq =
                    piece?.type === 'K' && state.inCheck && piece.color === state.inCheck;

                  const classes = [
                    'chess-sq',
                    isLight ? 'sq-light' : 'sq-dark',
                    isSel ? 'sq-selected' : '',
                    isLast ? 'sq-last' : '',
                    isHint ? 'sq-hint' : '',
                    isCheckSq ? 'sq-check' : '',
                    targetMove ? (piece ? 'sq-capture' : 'sq-legal') : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  const glyph = piece ? GLYPHS[piece.color][piece.type] : '';
                  const pieceCls = piece ? (piece.color === 'w' ? 'piece-w' : 'piece-b') : '';
                  return `<button class="${classes}" data-r="${r}" data-c="${c}">${glyph ? `<span class="chess-piece ${pieceCls}">${glyph}</span>` : ''}</button>`;
                })
                .join('')
            )
            .join('')}
        </div>

        <div class="chess-bar">
          <div class="chess-player-pill ${me?.isCurrent ? 'active-turn' : ''}">
            <span class="chess-dot ${me?.color === 'w' ? 'dot-white' : 'dot-black'}"></span>
            <strong>${escapeHtml(me?.name || 'You')}</strong>
            <span class="chess-captured">${(state.captured[me?.color] || []).map((t) => GLYPHS[me?.color === 'w' ? 'b' : 'w'][t]).join('')}</span>
          </div>
          <div class="event-banner" style="padding:5px 12px;">${escapeHtml(eventMessage || (isMyTurn ? 'Your move' : 'Waiting...'))}</div>
        </div>
      </div>
      ${this.pendingPromo ? renderPromoModal(state.myColor) : ''}
      ${state.gameOver ? renderWinnerModal(state, isHost) : ''}
    `;

    this._wireEvents(state, isMyTurn);
  }

  _wireEvents(state, isMyTurn) {
    const hintBtn = this.container.querySelector('#btn-chess-hint');
    if (hintBtn) {
      hintBtn.onclick = () => {
        if (this.hintMove) {
          this.hintMove = null;
        } else {
          const mv = chooseChessAiMove(state);
          this.hintMove = mv.type === 'move' ? mv : null;
        }
        this.render(this.lastPayload);
      };
    }

    const resignBtn = this.container.querySelector('#btn-chess-resign');
    if (resignBtn) {
      resignBtn.onclick = () => this.transport.sendAction({ type: 'resign' });
    }

    this.container.querySelectorAll('.chess-sq').forEach((btn) => {
      btn.onclick = () => {
        if (!isMyTurn) return;
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);

        if (this.selected) {
          const move = state.legalMoves.find(
            (m) => m.fromR === this.selected.r && m.fromC === this.selected.c && m.toR === r && m.toC === c
          );
          if (move) {
            this.selected = null;
            this.hintMove = null;
            if (move.isPromo) {
              this.pendingPromo = move;
              this.render(this.lastPayload);
            } else {
              this.transport.sendAction({ type: 'move', fromR: move.fromR, fromC: move.fromC, toR: move.toR, toC: move.toC });
            }
            return;
          }
        }

        const piece = state.board[r][c];
        if (piece && piece.color === state.myColor) {
          this.selected = { r, c };
        } else {
          this.selected = null;
        }
        this.render(this.lastPayload);
      };
    });

    this.container.querySelectorAll('[data-promo]').forEach((btn) => {
      btn.onclick = () => {
        const mv = this.pendingPromo;
        this.pendingPromo = null;
        this.transport.sendAction({
          type: 'move',
          fromR: mv.fromR,
          fromC: mv.fromC,
          toR: mv.toR,
          toC: mv.toC,
          promotion: btn.dataset.promo,
        });
      };
    });

    const againBtn = this.container.querySelector('#btn-chess-again');
    if (againBtn) againBtn.onclick = () => this.transport.restartGame();
  }
}

function renderPromoModal(color) {
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>Promote Pawn</h3>
        <div class="promo-grid">
          ${['Q', 'R', 'B', 'N']
            .map((t) => `<button class="btn btn-secondary promo-btn" data-promo="${t}">${GLYPHS[color][t]}</button>`)
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderWinnerModal(state, isHost) {
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>Game Over</h3>
        <p class="muted" style="margin-bottom:18px;">${escapeHtml(state.resultText || 'Match finished')}</p>
        ${
          isHost
            ? '<button id="btn-chess-again" class="btn btn-primary btn-lg">Play Again</button>'
            : '<p class="muted">Waiting for host to start a new match...</p>'
        }
      </div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

