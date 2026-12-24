import { getPokerHint } from './poker-coach.js';
import {
  escapeHtml,
  renderSeat,
  renderPlayingCard,
  renderControls,
  renderRulesModal,
  renderMatchWinnerModal,
} from './poker-views.js';

/**
 * Interactive Texas Hold'em Poker table UI controller.
 */
export class PokerUI {
  constructor(container, transport) {
    this.container = container;
    this.transport = transport;
    this.passCurtainAck = null;
    this.showRules = false;
    this.activeHint = null;
    this.lastPayload = null;
  }

  render(payload) {
    this.lastPayload = payload;
    const { state, yourId, eventMessage, passAndPlay, isHost } = payload;
    const isMyTurn = state.currentPlayerId === yourId && !state.handOver && !state.gameOver;
    if (!isMyTurn) this.activeHint = null;

    if (passAndPlay && !state.handOver && !state.gameOver && this.passCurtainAck !== yourId) {
      const currentName = state.players.find((p) => p.id === yourId)?.name || 'Next Player';
      this.container.innerHTML = `
        <div class="poker-table" style="justify-content:center;align-items:center;text-align:center;">
          <div class="modal-card">
            <h3>Pass &amp; Play</h3>
            <p class="muted" style="margin-bottom:18px;">Hand the device to <strong>${escapeHtml(currentName)}</strong></p>
            <button id="btn-reveal-poker" class="btn btn-primary btn-lg">Reveal My Cards</button>
          </div>
        </div>
      `;
      this.container.querySelector('#btn-reveal-poker').onclick = () => {
        this.passCurtainAck = yourId;
        this.render(payload);
      };
      return;
    }

    const opponents = state.players.filter((p) => p.id !== yourId);
    const me = state.players.find((p) => p.id === yourId);
    const canRaise = isMyTurn && state.maxBetTo > state.currentBet && state.maxBetTo >= state.minRaiseTo;
    const initialRaise = canRaise ? state.minRaiseTo : state.maxBetTo;

    this.container.innerHTML = `
      <div class="poker-table">
        <div class="poker-header-row">
          <span class="badge badge-warn">${state.street.toUpperCase()}</span>
          <button id="btn-poker-rules" class="btn btn-ghost btn-sm">? Rules &amp; Hands</button>
        </div>

        <div class="poker-opponents">
          ${opponents.map((p) => renderSeat(p)).join('')}
        </div>

        <div class="poker-center">
          <div class="status-strip">
            <span class="pot-pill">POT: $${state.pot}</span>
            ${
              state.sidePots && state.sidePots.length > 1
                ? state.sidePots.map((sp) => `<span class="badge badge-muted">${sp.label}: $${sp.amount}</span>`).join('')
                : ''
            }
            ${state.currentBet > 0 ? `<span class="badge badge-muted">To Call: $${state.toCall}</span>` : ''}
          </div>

          <div class="board-tray">
            <div class="community-row">
              ${[0, 1, 2, 3, 4]
                .map((i) => (state.community[i] ? renderPlayingCard(state.community[i]) : '<div class="playing-card card-slot"></div>'))
                .join('')}
            </div>
          </div>

          <div class="event-banner">${escapeHtml(eventMessage || 'Hand in progress')}</div>
          ${
            this.activeHint
              ? `<div class="hint-banner"><strong>💡 ${escapeHtml(this.activeHint.title)}:</strong> ${escapeHtml(this.activeHint.reason)}</div>`
              : ''
          }
        </div>

        <div class="poker-player-zone">
          <div class="player-controls">
            <div class="turn-pill ${isMyTurn ? 'my-turn' : ''}">
              ${
                state.gameOver
                  ? 'Match Over'
                  : state.handOver
                  ? `${escapeHtml(state.winningHandName || 'Showdown')}`
                  : isMyTurn
                  ? `Your Turn (${escapeHtml(me?.name || 'You')} • $${me?.chips ?? 0})`
                  : `Waiting for ${escapeHtml(state.players.find((p) => p.id === state.currentPlayerId)?.name || '...')}`
              }
            </div>
            <div class="poker-my-meta">
              ${me?.isDealer ? '<span class="dealer-chip" title="Dealer">D</span>' : ''}
              ${me?.isSB ? '<span class="blind-chip">SB</span>' : ''}
              ${me?.isBB ? '<span class="blind-chip">BB</span>' : ''}
              ${state.handStrength ? `<span class="badge badge-ok">${escapeHtml(state.handStrength)}</span>` : ''}
              <span class="badge badge-muted">Chips: $${me?.chips ?? 0}</span>
              ${isMyTurn ? '<button id="btn-poker-hint" class="btn btn-secondary btn-sm">💡 Hint</button>' : ''}
            </div>
          </div>

          <div class="poker-hole-row">
            ${(state.hand || []).map((c) => renderPlayingCard(c)).join('')}
          </div>

          ${renderControls({ state, isMyTurn, canRaise, initialRaise, isHost, hint: this.activeHint })}
        </div>
      </div>
      ${this.showRules ? renderRulesModal() : ''}
      ${state.gameOver ? renderMatchWinnerModal(state, isHost) : ''}
    `;

    this._wireEvents(state, passAndPlay, isHost);
  }

  _wireEvents(state, passAndPlay, isHost) {
    const send = (action) => {
      this.activeHint = null;
      if (passAndPlay) this.passCurtainAck = null;
      this.transport.sendAction(action);
    };

    const rulesBtn = this.container.querySelector('#btn-poker-rules');
    if (rulesBtn) rulesBtn.onclick = () => { this.showRules = true; this.render(this.lastPayload); };

    const closeRulesBtn = this.container.querySelector('#btn-close-rules');
    if (closeRulesBtn) closeRulesBtn.onclick = () => { this.showRules = false; this.render(this.lastPayload); };

    const hintBtn = this.container.querySelector('#btn-poker-hint');
    if (hintBtn) hintBtn.onclick = () => { this.activeHint = this.activeHint ? null : getPokerHint(state); this.render(this.lastPayload); };

    const foldBtn = this.container.querySelector('#btn-fold');
    if (foldBtn) foldBtn.onclick = () => send({ type: 'fold' });

    const checkBtn = this.container.querySelector('#btn-check');
    if (checkBtn) checkBtn.onclick = () => send({ type: 'check' });

    const callBtn = this.container.querySelector('#btn-call');
    if (callBtn) callBtn.onclick = () => send({ type: 'call' });

    const slider = this.container.querySelector('#raise-slider');
    const raiseVal = this.container.querySelector('#raise-amount-label');
    if (slider && raiseVal) slider.oninput = () => { raiseVal.textContent = `$${slider.value}`; };

    const raiseBtn = this.container.querySelector('#btn-raise');
    if (raiseBtn && slider) raiseBtn.onclick = () => send({ type: 'raise', amount: Number(slider.value) });

    this.container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.onclick = () => {
        if (!slider || !raiseVal) return;
        slider.value = btn.dataset.preset;
        raiseVal.textContent = `$${btn.dataset.preset}`;
      };
    });

    const nextHandBtn = this.container.querySelector('#btn-next-hand');
    if (nextHandBtn && isHost) nextHandBtn.onclick = () => send({ type: 'next_hand' });

    const playAgainBtn = this.container.querySelector('#btn-poker-play-again');
    if (playAgainBtn) {
      playAgainBtn.onclick = () => {
        this.activeHint = null;
        this.passCurtainAck = null;
        this.transport.restartGame();
      };
    }
  }
}
