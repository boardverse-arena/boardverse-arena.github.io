import { PLAYER_POOL } from './cricket-pool.js';
import { formatOvers } from './cricket-sim.js';

export function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderDraftView(state, isHost) {
  const selected = new Set(state.selectedIds);
  return `
    <div class="crk-section">
      <div class="crk-header-bar">
        <div>
          <h3>1. Auction Pool Selection</h3>
          <p class="muted">Select players for the auction (${selected.size} selected). Purse: ₹${state.purseCr} Cr &bull; Squad: ${state.squadSize}</p>
        </div>
        ${
          isHost
            ? `
          <div class="crk-host-controls">
            <select id="crk-purse" class="crk-select">
              ${[50, 80, 100, 150].map((v) => `<option value="${v}" ${state.purseCr === v ? 'selected' : ''}>Purse: ₹${v} Cr</option>`).join('')}
            </select>
            <select id="crk-squad" class="crk-select">
              ${[5, 7, 11].map((v) => `<option value="${v}" ${state.squadSize === v ? 'selected' : ''}>Squad: ${v}</option>`).join('')}
            </select>
            <button id="crk-start-auction" class="btn btn-primary">Start Auction &rarr;</button>
          </div>`
            : '<span class="badge badge-muted">Host configures purse &amp; starts</span>'
        }
      </div>
      <div class="crk-pool-grid">
        ${PLAYER_POOL.map(
          (p) => `
          <button class="crk-pool-card ${selected.has(p.id) ? 'selected' : ''}" data-pool-id="${p.id}">
            <div class="crk-pool-top">
              <span class="crk-role role-${p.role.toLowerCase()}">${p.role}</span>
              <span class="crk-price">₹${p.basePrice} Cr</span>
            </div>
            <strong>${escapeHtml(p.name)}</strong>
            <div class="muted" style="font-size:0.75rem;">BAT ${p.bat} &bull; BOWL ${p.bowl} &bull; ${p.tag}</div>
          </button>`
        ).join('')}
      </div>
    </div>
  `;
}

export function renderAuctionView(state, yourId) {
  const lot = state.currentLot;
  const highTeam = state.teams.find((t) => t.id === state.highestBidderId);
  const myTeam = state.teams.find((t) => t.id === yourId);
  return `
    <div class="crk-section">
      <div class="crk-teams-strip">
        ${state.teams
          .map(
            (t) => `
          <div class="crk-team-chip ${t.id === state.highestBidderId ? 'leading' : ''}">
            <strong>${escapeHtml(t.name)}</strong>
            <span>₹${t.purse} Cr &bull; ${t.squad.length}/${state.squadSize}</span>
          </div>`
          )
          .join('')}
      </div>

      ${
        lot
          ? `
        <div class="crk-lot-card">
          <div class="crk-lot-meta">
            <span class="badge badge-warn">LOT ${state.auctionProgress}</span>
            <span class="crk-role role-${lot.role.toLowerCase()}">${lot.role}</span>
            <span class="badge badge-muted">Base: ₹${lot.basePrice} Cr</span>
            <span id="crk-timer-badge" class="crk-timer-badge">⏱ 8s</span>
          </div>
          <h2>${escapeHtml(lot.name)}</h2>
          <p class="muted">${lot.tag} &bull; Batting: <strong>${lot.bat}</strong> &bull; Bowling: <strong>${lot.bowl}</strong></p>

          <div class="crk-bid-box">
            <div>
              <div class="muted" style="font-size:0.78rem;">Current Bid</div>
              <strong class="crk-bid-val">${state.currentBid > 0 ? `₹${state.currentBid} Cr` : 'Opening Bid'}</strong>
            </div>
            <div>
              <div class="muted" style="font-size:0.78rem;">Highest Bidder</div>
              <strong>${highTeam ? escapeHtml(highTeam.name) : 'None'}</strong>
            </div>
          </div>

          <div class="crk-bid-actions">
            <button class="btn btn-primary" data-bid="0.5" ${myTeam.squad.length >= state.squadSize ? 'disabled' : ''}>
              ${state.currentBid === 0 ? `Bid ₹${lot.basePrice} Cr` : '+₹0.5 Cr'}
            </button>
            <button class="btn btn-primary" data-bid="1" ${myTeam.squad.length >= state.squadSize ? 'disabled' : ''}>+₹1 Cr</button>
            <button class="btn btn-secondary" data-bid="2" ${myTeam.squad.length >= state.squadSize ? 'disabled' : ''}>+₹2 Cr</button>
            <button id="crk-pass" class="btn btn-ghost">Pass</button>
            <button id="crk-resolve-lot" class="btn btn-danger">🔨 Hammer / Next</button>
            ${state.hostId === yourId ? '<button id="crk-sim-auction" class="btn btn-ghost btn-sm">⚡ Sim Rest of Auction</button>' : ''}
          </div>
        </div>`
          : ''
      }
    </div>
  `;
}

export function renderMatchesView(state, isHost) {
  const allDone = state.activeMatches.every((m) => m.finished);
  return `
    <div class="crk-section">
      <div class="crk-header-bar">
        <div>
          <h3>${escapeHtml(state.roundTitle)}</h3>
          <p class="muted">${state.activeMatches.length} parallel match${state.activeMatches.length > 1 ? 'es' : ''} running simultaneously</p>
        </div>
        <div class="crk-host-controls">
          ${!allDone ? '<button id="crk-sim-round" class="btn btn-secondary btn-sm">Sim All Matches</button>' : ''}
          ${allDone ? '<button id="crk-advance-stage" class="btn btn-primary">Next Stage &rarr;</button>' : ''}
        </div>
      </div>

      <div class="crk-matches-grid">
        ${state.activeMatches.map((m) => renderMatchCard(m)).join('')}
      </div>

      ${renderStandingsTable(state.standings)}
    </div>
  `;
}

function renderMatchCard(m) {
  const scA = m.scores[m.teamAId];
  const scB = m.scores[m.teamBId];
  return `
    <div class="crk-match-card ${m.finished ? 'finished' : ''}">
      <div class="crk-match-top">
        <span class="badge badge-warn">${escapeHtml(m.label)}</span>
        <span class="badge ${m.finished ? 'badge-ok' : 'badge-muted'}">${m.finished ? 'Final' : `Innings ${m.innings}`}</span>
      </div>
      <div class="crk-score-row">
        <div><strong>${escapeHtml(m.teamAName)}</strong></div>
        <div class="crk-score-num">${scA.runs}/${scA.wickets} <span class="muted">(${formatOvers(scA.balls)})</span></div>
      </div>
      <div class="crk-score-row">
        <div><strong>${escapeHtml(m.teamBName)}</strong></div>
        <div class="crk-score-num">${scB.runs}/${scB.wickets} <span class="muted">(${formatOvers(scB.balls)})</span></div>
      </div>
      ${m.target && !m.finished ? `<div class="muted" style="font-size:0.78rem;">Target: ${m.target} &bull; Need ${Math.max(0, m.target - scB.runs)}</div>` : ''}
      <div class="crk-balls-strip">
        ${m.recentBalls.map((b) => `<span class="crk-ball ball-${b === 'W' ? 'w' : b === '6' || b === '4' ? 'b' : 'n'}">${b}</span>`).join('')}
      </div>
      <div class="crk-comm-line">${escapeHtml(m.resultText || m.commentary[0] || '')}</div>
      ${
        !m.finished
          ? `
        <div class="crk-match-btns">
          <button class="btn btn-secondary btn-sm" data-ball="${m.id}">Ball</button>
          <button class="btn btn-primary btn-sm" data-over="${m.id}">Over</button>
          <button class="btn btn-ghost btn-sm" data-sim="${m.id}">Sim</button>
        </div>`
          : ''
      }
    </div>
  `;
}

function renderStandingsTable(standings) {
  if (!standings || standings.length === 0) return '';
  return `
    <div class="crk-table-wrap">
      <h4>Points Table</h4>
      <table class="crk-table">
        <thead><tr><th>Team</th><th>M</th><th>W</th><th>L</th><th>Pts</th><th>NRR</th></tr></thead>
        <tbody>
          ${standings
            .map(
              (r, i) => `
            <tr class="${i < 4 ? 'qualify-row' : ''}">
              <td>${i + 1}. ${escapeHtml(r.name)}</td>
              <td>${r.played}</td><td>${r.won}</td><td>${r.lost}</td>
              <td><strong>${r.points}</strong></td>
              <td>${r.nrr >= 0 ? '+' : ''}${r.nrr}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderCommentsBox(comments) {
  return `
    <div class="crk-comments">
      <div class="crk-comm-header">
        <strong>💬 Dugout Comments</strong>
        <div class="crk-quick-emojis">
          ${['🔥', '🏏', '😂', '👏'].map((e) => `<button class="btn btn-ghost btn-sm" data-emoji="${e}">${e}</button>`).join('')}
        </div>
      </div>
      <div class="crk-comm-input-row">
        <input id="crk-comment-input" type="text" maxlength="140" placeholder="Share your reaction or trash talk..." />
        <button id="crk-comment-send" class="btn btn-primary btn-sm">Post</button>
      </div>
      <div class="crk-comm-list">
        ${comments.slice(0, 6).map((c) => `<div><strong>${escapeHtml(c.author)}:</strong> ${escapeHtml(c.text)} <span class="muted">${c.time}</span></div>`).join('')}
      </div>
    </div>
  `;
}

