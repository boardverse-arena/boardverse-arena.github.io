import { HAND_RANKINGS } from './poker-coach.js';

const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSeat(p) {
  const status = p.lastAction || (p.bet > 0 ? `Bet $${p.bet}` : 'Ready');
  const initial = escapeHtml((p.name || 'P').trim().charAt(0).toUpperCase());
  const cardBacks = !p.folded && !p.revealedHand
    ? '<div class="seat-backs"><span class="card-back-mini"></span><span class="card-back-mini"></span></div>'
    : '';
  return `
    <div class="poker-seat ${p.isCurrent ? 'active-turn' : ''} ${p.folded ? 'seat-folded' : ''} ${p.isWinner ? 'seat-winner' : ''}">
      <div class="seat-header">
        <span class="seat-avatar">${initial}</span>
        <span>${escapeHtml(p.name)}</span>
        ${p.isDealer ? '<span class="dealer-chip">D</span>' : ''}
        ${p.isSB ? '<span class="blind-chip">SB</span>' : ''}
        ${p.isBB ? '<span class="blind-chip">BB</span>' : ''}
      </div>
      <div class="opponent-cards">$${p.chips} &bull; ${escapeHtml(status)}</div>
      ${cardBacks}
      ${
        p.revealedHand
          ? `<div class="seat-revealed">${p.revealedHand.map((c) => renderMiniCard(c)).join('')}</div>`
          : ''
      }
    </div>
  `;
}

export function renderPlayingCard(card) {
  const rank = RANK_LABELS[card.rank] || String(card.rank);
  const suit = SUIT_SYMBOLS[card.suit] || card.suit;
  const isRed = card.suit === 'H' || card.suit === 'D';
  return `
    <div class="playing-card ${isRed ? 'card-red' : 'card-black'}">
      <span class="pc-corner tl">${rank}${suit}</span>
      <span class="pc-center">${suit}</span>
      <span class="pc-corner br">${rank}${suit}</span>
    </div>
  `;
}

function renderMiniCard(card) {
  const rank = RANK_LABELS[card.rank] || String(card.rank);
  const suit = SUIT_SYMBOLS[card.suit] || card.suit;
  const isRed = card.suit === 'H' || card.suit === 'D';
  return `<span class="mini-card ${isRed ? 'card-red' : 'card-black'}">${rank}${suit}</span>`;
}

export function renderControls({ state, isMyTurn, canRaise, initialRaise, isHost, hint }) {
  if (state.gameOver) return '';
  if (state.handOver) {
    return `
      <div class="poker-actions">
        ${
          isHost
            ? '<button id="btn-next-hand" class="btn btn-primary btn-lg">Deal Next Hand</button>'
            : '<p class="muted">Waiting for host to deal next hand...</p>'
        }
      </div>
    `;
  }
  if (!isMyTurn) return '';

  const rec = hint?.recommendedAction;
  const halfPot = Math.min(state.maxBetTo, Math.max(state.minRaiseTo, state.currentBet + Math.floor(state.pot / 2)));
  const fullPot = Math.min(state.maxBetTo, Math.max(state.minRaiseTo, state.currentBet + state.pot));

  return `
    <div class="poker-actions">
      <div class="poker-btn-row">
        <button id="btn-fold" class="btn btn-danger ${rec === 'fold' ? 'btn-hint-glow' : ''}">Fold</button>
        ${
          state.toCall === 0
            ? `<button id="btn-check" class="btn btn-secondary ${rec === 'check' ? 'btn-hint-glow' : ''}">Check</button>`
            : `<button id="btn-call" class="btn btn-primary ${rec === 'call' ? 'btn-hint-glow' : ''}">Call $${state.toCall}</button>`
        }
        ${
          canRaise
            ? `<button id="btn-raise" class="btn btn-primary ${rec === 'raise' ? 'btn-hint-glow' : ''}">Raise <span id="raise-amount-label">$${initialRaise}</span></button>`
            : ''
        }
      </div>
      ${
        canRaise
          ? `
        <div class="raise-bar">
          <input id="raise-slider" type="range" min="${state.minRaiseTo}" max="${state.maxBetTo}" step="10" value="${initialRaise}" />
          <div class="preset-row">
            <button class="btn btn-ghost btn-sm" data-preset="${state.minRaiseTo}">Min</button>
            <button class="btn btn-ghost btn-sm" data-preset="${halfPot}">1/2 Pot</button>
            <button class="btn btn-ghost btn-sm" data-preset="${fullPot}">Pot</button>
            <button class="btn btn-ghost btn-sm" data-preset="${state.maxBetTo}">All-In</button>
          </div>
        </div>`
          : ''
      }
    </div>
  `;
}

export function renderRulesModal() {
  return `
    <div class="modal-backdrop">
      <div class="modal-card rules-modal">
        <div class="rules-header">
          <h3>Texas Hold'em Rules &amp; Hand Rankings</h3>
          <button id="btn-close-rules" class="btn btn-ghost btn-sm">Close</button>
        </div>
        <div class="rules-body">
          <p class="muted" style="margin-bottom:10px;">
            Make the best 5-card hand using your <strong>2 private cards</strong> and the <strong>5 community cards</strong>.
            Rounds: <strong>Preflop</strong> &rarr; <strong>Flop</strong> (3 cards) &rarr; <strong>Turn</strong> (4th) &rarr; <strong>River</strong> (5th) &rarr; <strong>Showdown</strong>.
          </p>
          <p class="muted" style="margin-bottom:12px;">
            <strong>Actions:</strong> <em>Check</em> (bet $0) &bull; <em>Call</em> (match bet) &bull; <em>Raise</em> (increase bet) &bull; <em>Fold</em> (give up hand) &bull; <em>All-In</em> (bet all chips; creates a Side Pot if needed).
          </p>
          <div class="rankings-list">
            ${HAND_RANKINGS.map(
              (r, i) => `
              <div class="ranking-row">
                <div>
                  <strong>${i + 1}. ${r.name}</strong>
                  <div class="muted" style="font-size:0.76rem;">${r.desc}</div>
                </div>
                <div class="ranking-cards">${r.cards.map((c) => `<span>${c}</span>`).join('')}</div>
              </div>
            `
            ).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderMatchWinnerModal(state, isHost) {
  const winner = state.players.find((p) => p.id === state.winnerId);
  return `
    <div class="modal-backdrop">
      <div class="modal-card">
        <h3>${escapeHtml(winner?.name || 'Winner')} Wins the Table!</h3>
        <p class="muted" style="margin-bottom:18px;">Final chips: $${winner?.chips ?? 0}</p>
        ${
          isHost
            ? '<button id="btn-poker-play-again" class="btn btn-primary btn-lg">New Match</button>'
            : '<p class="muted">Waiting for host to start a new match...</p>'
        }
      </div>
    </div>
  `;
}

