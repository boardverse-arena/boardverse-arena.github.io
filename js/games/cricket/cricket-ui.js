import {
  escapeHtml,
  renderDraftView,
  renderAuctionView,
  renderMatchesView,
  renderCommentsBox,
} from './cricket-views.js';

const LOT_SECONDS = 8;

/**
 * UI controller for Boardverse IPL Cricket Auction & Tournament.
 */
export class CricketUI {
  constructor(container, transport) {
    this.container = container;
    this.transport = transport;
    this.lotKey = null;
    this.secondsLeft = LOT_SECONDS;
    this.timerInterval = null;
    this.aiBidTimeout = null;
  }

  render(payload) {
    const { state, yourId, isHost } = payload;
    let body = '';
    if (state.phase === 'draft') body = renderDraftView(state, isHost);
    else if (state.phase === 'auction') body = renderAuctionView(state, yourId);
    else body = renderMatchesView(state, isHost);

    const winnerTeam = state.winnerId ? state.teams.find((t) => t.id === state.winnerId) : null;

    this.container.innerHTML = `
      <div class="crk-arena">
        ${body}
        ${renderCommentsBox(state.comments || [])}
      </div>
      ${
        state.gameOver && winnerTeam
          ? `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h3>🏆 ${escapeHtml(winnerTeam.name)} Win the IPL!</h3>
            <p class="muted" style="margin-bottom:18px;">Champions of Boardverse Cricket League!</p>
            ${isHost ? '<button id="crk-play-again" class="btn btn-primary btn-lg">New Auction</button>' : '<p class="muted">Waiting for host...</p>'}
          </div>
        </div>`
          : ''
      }
    `;

    this._wireEvents();
    this._syncAuctionTimers(state, isHost);
  }

  _syncAuctionTimers(state, isHost) {
    if (state.phase !== 'auction' || state.gameOver || !state.currentLot) {
      this._clearTimers();
      this.lotKey = null;
      return;
    }
    const key = `${state.auctionProgress}:${state.currentBid}:${state.highestBidderId || 'none'}`;
    if (key !== this.lotKey) {
      this.lotKey = key;
      this.secondsLeft = LOT_SECONDS;
      this._clearTimers();

      if (isHost) {
        this.timerInterval = setInterval(() => {
          this.secondsLeft--;
          this._updateTimerBadge();
          if (this.secondsLeft <= 0) {
            this._clearTimers();
            this.transport.sendAction({ type: 'resolve_lot' });
          }
        }, 1000);
      }

      const aiIds = this.transport.aiIds ? [...this.transport.aiIds] : [];
      if (aiIds.length > 0) {
        const difficulty = this.transport.difficulty || 'medium';
        this.aiBidTimeout = setTimeout(() => {
          this.transport.sendAction({ type: 'step_ai_bid', aiIds, difficulty });
        }, 900);
      }
    }
    this._updateTimerBadge();
  }

  _updateTimerBadge() {
    const badge = this.container.querySelector('#crk-timer-badge');
    if (!badge) return;
    badge.textContent = `⏱ ${Math.max(0, this.secondsLeft)}s`;
    badge.classList.toggle('urgent', this.secondsLeft <= 3);
  }

  _clearTimers() {
    clearInterval(this.timerInterval);
    clearTimeout(this.aiBidTimeout);
    this.timerInterval = null;
    this.aiBidTimeout = null;
  }

  destroy() {
    this._clearTimers();
  }

  _wireEvents() {
    const send = (action) => this.transport.sendAction(action);

    const purseSel = this.container.querySelector('#crk-purse');
    const squadSel = this.container.querySelector('#crk-squad');
    if (purseSel && squadSel) {
      const updateCfg = () => send({ type: 'set_config', purseCr: Number(purseSel.value), squadSize: Number(squadSel.value) });
      purseSel.onchange = updateCfg;
      squadSel.onchange = updateCfg;
    }

    const startAucBtn = this.container.querySelector('#crk-start-auction');
    if (startAucBtn) startAucBtn.onclick = () => send({ type: 'start_auction' });

    this.container.querySelectorAll('[data-pool-id]').forEach((btn) => {
      btn.onclick = () => send({ type: 'toggle_pool_player', playerId: btn.dataset.poolId });
    });

    this.container.querySelectorAll('[data-bid]').forEach((btn) => {
      btn.onclick = () => send({ type: 'bid', increment: Number(btn.dataset.bid) });
    });

    const passBtn = this.container.querySelector('#crk-pass');
    if (passBtn) passBtn.onclick = () => send({ type: 'pass' });

    const resolveBtn = this.container.querySelector('#crk-resolve-lot');
    if (resolveBtn) resolveBtn.onclick = () => { this._clearTimers(); send({ type: 'resolve_lot' }); };

    const simAucBtn = this.container.querySelector('#crk-sim-auction');
    if (simAucBtn) simAucBtn.onclick = () => { this._clearTimers(); send({ type: 'sim_auction', difficulty: this.transport.difficulty || 'medium' }); };

    this.container.querySelectorAll('[data-ball]').forEach((b) => { b.onclick = () => send({ type: 'step_ball', matchId: b.dataset.ball }); });
    this.container.querySelectorAll('[data-over]').forEach((b) => { b.onclick = () => send({ type: 'step_over', matchId: b.dataset.over }); });
    this.container.querySelectorAll('[data-sim]').forEach((b) => { b.onclick = () => send({ type: 'sim_match', matchId: b.dataset.sim }); });

    const simRoundBtn = this.container.querySelector('#crk-sim-round');
    if (simRoundBtn) simRoundBtn.onclick = () => send({ type: 'sim_round' });

    const advBtn = this.container.querySelector('#crk-advance-stage');
    if (advBtn) advBtn.onclick = () => send({ type: 'advance_stage' });

    const commInput = this.container.querySelector('#crk-comment-input');
    const commSend = this.container.querySelector('#crk-comment-send');
    if (commSend && commInput) {
      const post = () => { const text = commInput.value.trim(); if (text) send({ type: 'add_comment', text }); };
      commSend.onclick = post;
      commInput.onkeydown = (e) => { if (e.key === 'Enter') post(); };
    }

    this.container.querySelectorAll('[data-emoji]').forEach((b) => { b.onclick = () => send({ type: 'add_comment', text: b.dataset.emoji }); });

    const againBtn = this.container.querySelector('#crk-play-again');
    if (againBtn) againBtn.onclick = () => { this._clearTimers(); this.transport.restartGame(); };
  }
}
