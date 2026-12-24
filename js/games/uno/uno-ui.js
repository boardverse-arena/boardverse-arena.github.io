const LABELS = {
  skip: '⊘',
  reverse: '⇄',
  draw2: '+2',
  wild: '★',
  wild4: '+4',
};

/**
 * Interactive UNO table renderer.
 */
export class UnoUI {
  constructor(container, transport) {
    this.container = container;
    this.transport = transport;
    this.pendingWildIndex = null;
    this.passCurtainAck = null;
  }

  render(payload) {
    const { state, yourId, eventMessage, passAndPlay } = payload;
    const isMyTurn = state.currentPlayerId === yourId && !state.gameOver;

    if (passAndPlay && !state.gameOver && this.passCurtainAck !== yourId) {
      const currentName = state.players.find((p) => p.id === yourId)?.name || 'Next Player';
      this.container.innerHTML = `
        <div class="uno-table" style="justify-content:center;align-items:center;text-align:center;">
          <div class="modal-card">
            <h3>Pass &amp; Play</h3>
            <p class="muted" style="margin-bottom:18px;">Hand the device to <strong>${escapeHtml(currentName)}</strong></p>
            <button id="btn-reveal-hand" class="btn btn-primary btn-lg">Reveal My Cards</button>
          </div>
        </div>
      `;
      this.container.querySelector('#btn-reveal-hand').onclick = () => {
        this.passCurtainAck = yourId;
        this.render(payload);
      };
      return;
    }

    const opponents = state.players.filter((p) => p.id !== yourId);
    const me = state.players.find((p) => p.id === yourId);
    const top = state.topCard;

    const canCallUno =
      !state.gameOver &&
      state.hand.length <= 2 &&
      state.hand.length > 0 &&
      !me?.unoCalled;

    const canCatchUno =
      !state.gameOver &&
      state.unoVulnerablePlayer &&
      state.unoVulnerablePlayer !== yourId;

    this.container.innerHTML = `
      <div class="uno-table">
        <div class="uno-opponents">
          ${opponents
            .map(
              (p) => `
            <div class="opponent-pill ${p.isCurrent ? 'active-turn' : ''}">
              <div class="opponent-name">
                ${escapeHtml(p.name)}
                ${p.unoCalled && p.cardCount === 1 ? '<span class="uno-badge">UNO</span>' : ''}
              </div>
              <div class="opponent-cards">${p.cardCount} card${p.cardCount === 1 ? '' : 's'}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="uno-center">
          <div class="status-strip">
            <span class="color-indicator">
              <span class="color-dot dot-${state.activeColor}"></span>
              ${state.activeColor}
            </span>
            <span class="badge badge-muted">
              ${state.direction === 1 ? '↻ Clockwise' : '↺ Counter-Clockwise'}
            </span>
          </div>

          <div class="piles-row">
            <button id="btn-draw-card" class="draw-pile-btn" ${isMyTurn ? '' : 'disabled'} title="Draw a card">
              <span class="draw-pile-oval">UNO</span>
              <span class="draw-pile-count">${state.drawPileCount} left</span>
            </button>
            ${renderCard(top, false, false)}
          </div>

          <div class="event-banner">${escapeHtml(eventMessage || 'Match in progress')}</div>
        </div>

        <div class="uno-player-zone">
          <div class="player-controls">
            <div class="turn-pill ${isMyTurn ? 'my-turn' : ''}">
              ${
                state.gameOver
                  ? 'Game Over'
                  : isMyTurn
                  ? `Your Turn (${escapeHtml(me?.name || 'You')})`
                  : `Waiting for ${escapeHtml(state.players.find((p) => p.id === state.currentPlayerId)?.name || '...')}`
              }
            </div>
            <div class="action-buttons">
              ${
                canCatchUno
                  ? '<button id="btn-catch-uno" class="btn btn-danger btn-sm">Catch UNO! (+2)</button>'
                  : ''
              }
              <button id="btn-call-uno" class="btn btn-primary btn-sm" ${canCallUno ? '' : 'disabled'}>
                UNO!
              </button>
            </div>
          </div>

          <div class="hand-scroll">
            ${state.hand
              .map((card, idx) => {
                const playable = isMyTurn && isCardPlayable(card, top, state.activeColor);
                return renderCard(card, playable, true, idx);
              })
              .join('')}
          </div>
        </div>
      </div>
      ${state.gameOver ? renderWinnerModal(state, payload.isHost) : ''}
      ${this.pendingWildIndex !== null ? renderWildModal() : ''}
    `;

    // Wire events
    const drawBtn = this.container.querySelector('#btn-draw-card');
    if (drawBtn) {
      drawBtn.onclick = () => {
        if (passAndPlay) this.passCurtainAck = null;
        this.transport.sendAction({ type: 'draw_card' });
      };
    }

    const unoBtn = this.container.querySelector('#btn-call-uno');
    if (unoBtn) {
      unoBtn.onclick = () => this.transport.sendAction({ type: 'call_uno' });
    }

    const catchBtn = this.container.querySelector('#btn-catch-uno');
    if (catchBtn) {
      catchBtn.onclick = () => this.transport.sendAction({ type: 'catch_uno' });
    }

    this.container.querySelectorAll('.hand-card.playable').forEach((el) => {
      el.onclick = () => {
        const idx = Number(el.dataset.index);
        const card = state.hand[idx];
        if (card.color === 'wild') {
          this.pendingWildIndex = idx;
          this.render(payload);
        } else {
          if (passAndPlay) this.passCurtainAck = null;
          this.transport.sendAction({ type: 'play_card', cardIndex: idx });
        }
      };
    });

    this.container.querySelectorAll('.color-btn').forEach((btn) => {
      btn.onclick = () => {
        const chosenColor = btn.dataset.color;
        const idx = this.pendingWildIndex;
        this.pendingWildIndex = null;
        if (passAndPlay) this.passCurtainAck = null;
        this.transport.sendAction({ type: 'play_card', cardIndex: idx, chosenColor });
      };
    });

    const playAgainBtn = this.container.querySelector('#btn-play-again');
    if (playAgainBtn) {
      playAgainBtn.onclick = () => {
        this.passCurtainAck = null;
        this.transport.restartGame();
      };
    }
  }
}

function isCardPlayable(card, top, activeColor) {
  return card.color === 'wild' || card.color === activeColor || card.value === top.value;
}

function renderCard(card, playable, isHand, index = 0) {
  const label = LABELS[card.value] || card.value;
  const classes = [
    'uno-card',
    card.color,
    isHand ? 'hand-card' : '',
    isHand ? (playable ? 'playable' : 'unplayable') : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `
    <div class="${classes}" ${isHand ? `data-index="${index}"` : ''}>
      <span class="uno-card-corner tl">${label}</span>
      <div class="uno-card-inner">${label}</div>
      <span class="uno-card-corner br">${label}</span>
    </div>
  `;
}

function renderWildModal() {
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>Choose Active Color</h3>
        <div class="color-grid">
          <button class="color-btn red" data-color="red">Red</button>
          <button class="color-btn yellow" data-color="yellow">Yellow</button>
          <button class="color-btn green" data-color="green">Green</button>
          <button class="color-btn blue" data-color="blue">Blue</button>
        </div>
      </div>
    </div>
  `;
}

function renderWinnerModal(state, isHost) {
  const winner = state.players.find((p) => p.id === state.winnerId);
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>${escapeHtml(winner?.name || 'Someone')} Wins!</h3>
        <p class="muted" style="margin-bottom:18px;">Great match! Ready for another round?</p>
        ${
          isHost
            ? '<button id="btn-play-again" class="btn btn-primary btn-lg">Play Again</button>'
            : '<p class="muted">Waiting for host to start a new round...</p>'
        }
      </div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

