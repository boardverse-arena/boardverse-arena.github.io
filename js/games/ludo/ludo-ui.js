import { OUTER_PATH, START_OFFSET, SAFE_INDICES, HOME_STRETCH } from './ludo-rules.js';
import { chooseLudoAiMove } from './ludo-ai.js';
import { sound } from '../../core/sound.js';

const DICE_FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const YARD_SLOTS = {
  red: [[1,1],[1,4],[4,1],[4,4]],
  green: [[1,10],[1,13],[4,10],[4,13]],
  blue: [[10,1],[10,4],[13,1],[13,4]],
  yellow: [[10,10],[10,13],[13,10],[13,13]],
};

/**
 * Interactive 15x15 Ludo board UI.
 */
export class LudoUI {
  constructor(container, transport) {
    this.container = container;
    this.transport = transport;
    this.showRules = false;
    this.hintToken = null;
    this.lastPayload = null;
  }

  render(payload) {
    this.lastPayload = payload;
    const { state, yourId, eventMessage, isHost } = payload;
    const isMyTurn = state.currentPlayerId === yourId && !state.gameOver;
    if (!isMyTurn || state.phase !== 'move') this.hintToken = null;

    // Map tokens to grid cells "r,c" -> [{ pid, color, idx, movable, hinted }]
    const cellTokens = new Map();
    const pushToken = (r, c, info) => {
      const key = `${r},${c}`;
      if (!cellTokens.has(key)) cellTokens.set(key, []);
      cellTokens.get(key).push(info);
    };

    for (const p of state.players) {
      p.tokens.forEach((pos, idx) => {
        const movable = isMyTurn && p.id === yourId && state.movableTokens.includes(idx);
        const hinted = movable && this.hintToken === idx;
        let rc;
        if (pos === -1) {
          rc = YARD_SLOTS[p.color][idx];
        } else if (pos <= 50) {
          rc = OUTER_PATH[(START_OFFSET[p.color] + pos) % 52];
        } else {
          rc = HOME_STRETCH[p.color][pos - 51];
        }
        pushToken(rc[0], rc[1], { pid: p.id, color: p.color, idx, movable, hinted });
      });
    }

    const cellsHtml = [];
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        // Skip cells covered by 6x6 yards or 3x3 center
        if ((r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8)) continue;
        if (r >= 6 && r <= 8 && c >= 6 && c <= 8) continue;

        const cls = cellClass(r, c);
        const list = cellTokens.get(`${r},${c}`) || [];
        const tokensHtml = list
          .map(
            (t) => `
            <button class="ludo-token token-${t.color} ${t.movable ? 'movable' : ''} ${t.hinted ? 'hinted' : ''}"
              ${t.movable ? `data-token="${t.idx}"` : 'disabled'}>${t.idx + 1}</button>`
          )
          .join('');
        cellsHtml.push(
          `<div class="ludo-cell ${cls}" style="grid-row:${r + 1};grid-column:${c + 1};">${tokensHtml}</div>`
        );
      }
    }

    const yardsHtml = ['red', 'green', 'blue', 'yellow'].map((color) => {
      const p = state.players.find((pl) => pl.color === color);
      const slots = [0, 1, 2, 3].map((idx) => {
        const inYard = p && p.tokens[idx] === -1;
        const movable = inYard && isMyTurn && p.id === yourId && state.movableTokens.includes(idx);
        const hinted = movable && this.hintToken === idx;
        return `
          <div class="yard-slot">
            ${
              inYard
                ? `<button class="ludo-token token-${color} ${movable ? 'movable' : ''} ${hinted ? 'hinted' : ''}"
                    ${movable ? `data-token="${idx}"` : 'disabled'}>${idx + 1}</button>`
                : ''
            }
          </div>`;
      }).join('');
      return `<div class="ludo-yard yard-${color}"><div class="yard-inner">${slots}</div></div>`;
    }).join('');

    const canRoll = isMyTurn && state.phase === 'roll';
    const diceChar = state.dice ? DICE_FACES[state.dice] : '🎲';

    this.container.innerHTML = `
      <div class="ludo-arena">
        <div class="ludo-players-row">
          ${state.players
            .map(
              (p) => `
            <div class="ludo-pill ${p.isCurrent ? 'active-turn' : ''}">
              <span class="ludo-dot dot-${p.color}"></span>
              <strong>${escapeHtml(p.name)}${p.id === yourId ? ' (You)' : ''}</strong>
              <span class="muted">${p.finished}/4</span>
            </div>`
            )
            .join('')}
        </div>

        <div class="ludo-board">
          ${yardsHtml}
          <div class="ludo-center-home"><span>🏆</span></div>
          ${cellsHtml.join('')}
        </div>

        <div class="ludo-controls">
          <button id="btn-ludo-roll" class="btn btn-danger ludo-dice-btn" ${canRoll ? '' : 'disabled'}>
            <span class="dice-glyph">${diceChar}</span>
            <span>${canRoll ? 'Roll Dice' : state.dice ? `Rolled ${state.dice}` : 'Wait...'}</span>
          </button>
          <div class="ludo-status-col">
            <div class="event-banner">${escapeHtml(eventMessage || 'Roll the dice to start!')}</div>
            <div class="ludo-util-row">
              ${isMyTurn && state.phase === 'move' ? '<button id="btn-ludo-hint" class="btn btn-secondary btn-sm">💡 Hint</button>' : ''}
              <button id="btn-ludo-rules" class="btn btn-ghost btn-sm">? Rules</button>
            </div>
          </div>
        </div>
      </div>
      ${this.showRules ? renderRulesModal() : ''}
      ${state.gameOver ? renderWinnerModal(state, isHost) : ''}
    `;

    this._wireEvents(state);
  }

  _wireEvents(state) {
    const rollBtn = this.container.querySelector('#btn-ludo-roll');
    if (rollBtn) {
      rollBtn.onclick = () => {
        if (rollBtn.disabled) return;
        rollBtn.disabled = true;
        const glyphEl = rollBtn.querySelector('.dice-glyph');
        if (glyphEl) glyphEl.classList.add('dice-rolling');
        sound.play('dice');
        let ticks = 0;
        const iv = setInterval(() => {
          ticks++;
          if (glyphEl) glyphEl.textContent = DICE_FACES[Math.floor(Math.random() * 6) + 1];
          if (ticks >= 6) {
            clearInterval(iv);
            this.transport.sendAction({ type: 'roll' });
          }
        }, 65);
      };
    }

    this.container.querySelectorAll('[data-token]').forEach((btn) => {
      btn.onclick = () => {
        this.hintToken = null;
        this.transport.sendAction({ type: 'move_token', tokenIndex: Number(btn.dataset.token) });
      };
    });

    const hintBtn = this.container.querySelector('#btn-ludo-hint');
    if (hintBtn) {
      hintBtn.onclick = () => {
        const mv = chooseLudoAiMove(state);
        this.hintToken = mv.type === 'move_token' ? mv.tokenIndex : null;
        this.render(this.lastPayload);
      };
    }

    const rulesBtn = this.container.querySelector('#btn-ludo-rules');
    if (rulesBtn) rulesBtn.onclick = () => { this.showRules = true; this.render(this.lastPayload); };

    const closeBtn = this.container.querySelector('#btn-ludo-close-rules');
    if (closeBtn) closeBtn.onclick = () => { this.showRules = false; this.render(this.lastPayload); };

    const againBtn = this.container.querySelector('#btn-ludo-again');
    if (againBtn) againBtn.onclick = () => this.transport.restartGame();
  }
}

function cellClass(r, c) {
  if (r === 6 && c === 1) return 'cell-red cell-star';
  if (r === 1 && c === 8) return 'cell-green cell-star';
  if (r === 8 && c === 13) return 'cell-yellow cell-star';
  if (r === 13 && c === 6) return 'cell-blue cell-star';
  if ((r === 2 && c === 6) || (r === 6 && c === 12) || (r === 12 && c === 8) || (r === 8 && c === 2)) {
    return 'cell-star';
  }
  if (r === 7 && c >= 1 && c <= 5) return 'cell-red';
  if (c === 7 && r >= 1 && r <= 5) return 'cell-green';
  if (r === 7 && c >= 9 && c <= 13) return 'cell-yellow';
  if (c === 7 && r >= 9 && r <= 13) return 'cell-blue';
  return '';
}

function renderRulesModal() {
  return `
    <div class="modal-backdrop">
      <div class="modal-card rules-modal">
        <div class="rules-header">
          <h3>Ludo Classic Rules</h3>
          <button id="btn-ludo-close-rules" class="btn btn-ghost btn-sm">Close</button>
        </div>
        <p class="muted" style="line-height:1.55;">
          • Roll a <strong>6</strong> to bring a token out of your yard.<br/>
          • Rolling a <strong>6</strong>, capturing an opponent, or reaching the center 🏆 gives a <strong>bonus roll</strong> (three 6s in a row forfeits the turn).<br/>
          • Landing on an opponent's token on a non-star square sends it back to their yard.<br/>
          • Squares marked <strong>★</strong> (and colored start squares) are safe zones.<br/>
          • First player to get all <strong>4 tokens</strong> to the center wins!
        </p>
      </div>
    </div>
  `;
}

function renderWinnerModal(state, isHost) {
  const winner = state.players.find((p) => p.id === state.winnerId);
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>🏆 ${escapeHtml(winner?.name || 'Winner')} Wins Ludo!</h3>
        <p class="muted" style="margin-bottom:18px;">All 4 tokens reached home!</p>
        ${
          isHost
            ? '<button id="btn-ludo-again" class="btn btn-primary btn-lg">Play Again</button>'
            : '<p class="muted">Waiting for host to start a new match...</p>'
        }
      </div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

