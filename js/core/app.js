import { listGames, getGame } from './game-registry.js';
import { LocalTransport, PeerTransport } from './transport.js';
import { sound } from './sound.js';

const views = {
  hub: document.getElementById('view-hub'),
  lobby: document.getElementById('view-lobby'),
  game: document.getElementById('view-game'),
};

const els = {
  gamesGrid: document.getElementById('games-grid'),
  btnBackHub: document.getElementById('btn-back-hub'),
  btnLobbyBack: document.getElementById('btn-lobby-back'),
  brandHome: document.getElementById('brand-home'),
  badge: document.getElementById('connection-badge'),
  lobbyTitle: document.getElementById('lobby-game-title'),
  lobbyDesc: document.getElementById('lobby-game-desc'),
  modeTabs: document.querySelectorAll('.mode-tab'),
  panelLocal: document.getElementById('panel-local-config'),
  panelOnline: document.getElementById('panel-online-config'),
  playerName: document.getElementById('player-name'),
  playerCount: document.getElementById('player-count'),
  difficultyGroup: document.getElementById('difficulty-group'),
  aiDifficulty: document.getElementById('ai-difficulty'),
  btnStartLocal: document.getElementById('btn-start-local'),
  btnCreateRoom: document.getElementById('btn-create-room'),
  joinRoomCode: document.getElementById('join-room-code'),
  btnJoinRoom: document.getElementById('btn-join-room'),
  roomWaiting: document.getElementById('room-waiting'),
  displayRoomCode: document.getElementById('display-room-code'),
  btnCopyCode: document.getElementById('btn-copy-code'),
  shareRoomLink: document.getElementById('share-room-link'),
  btnCopyLink: document.getElementById('btn-copy-link'),
  roomPlayerCount: document.getElementById('room-player-count'),
  roomMaxPlayers: document.getElementById('room-max-players'),
  roomCapacityNote: document.getElementById('room-capacity-note'),
  waitingPlayersList: document.getElementById('waiting-players-list'),
  btnStartOnline: document.getElementById('btn-start-online'),
  waitingHint: document.getElementById('waiting-hint'),
  gameContainer: document.getElementById('game-container'),
  toastContainer: document.getElementById('toast-container'),
  btnSoundToggle: document.getElementById('btn-sound-toggle'),
  btnFeedback: document.getElementById('btn-feedback'),
  feedbackModal: document.getElementById('feedback-modal'),
  feedbackText: document.getElementById('feedback-text'),
  btnFeedbackCancel: document.getElementById('btn-feedback-cancel'),
  btnFeedbackSend: document.getElementById('btn-feedback-send'),
};

let selectedGameId = 'uno';
let selectedMode = 'ai';
let activeTransport = null;
let activeGameUI = null;

function init() {
  renderHub();
  wireEvents();
  handleInviteParams();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function handleInviteParams() {
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  const gameId = params.get('game') || 'uno';
  if (room && getGame(gameId)) {
    openLobby(gameId);
    setMode('online');
    els.joinRoomCode.value = room.trim().toUpperCase().slice(0, 6);
    showToast(`Invited to room ${els.joinRoomCode.value} — enter your name and click Join`);
  }
}

function setMode(mode) {
  selectedMode = mode;
  els.modeTabs.forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
  const isOnline = selectedMode === 'online';
  els.panelLocal.classList.toggle('hidden', isOnline);
  els.panelOnline.classList.toggle('hidden', !isOnline);
  els.difficultyGroup.classList.toggle('hidden', selectedMode !== 'ai');
}

function renderHub() {
  const games = listGames();
  const cards = games.map(
    (g) => `
    <article class="game-card">
      <div class="game-card-banner ${g.bannerClass}">${g.bannerText}</div>
      <h3>${g.name}</h3>
      <p>${g.description}</p>
      <div class="game-meta">
        <span>${g.minPlayers}–${g.maxPlayers} Players</span>
        <span>AI &bull; Online</span>
      </div>
      <button class="btn btn-primary" data-play-game="${g.id}">Play ${g.name}</button>
    </article>
  `
  );

  cards.push(`
    <article class="game-card coming-soon">
      <div class="game-card-banner banner-future">MORE GAMES</div>
      <h3>Extensible Arena</h3>
      <p>Boardverse is built modularly so Chess, Ludo, Codenames, and Poker can plug right in.</p>
      <div class="game-meta">
        <span>Coming Soon</span>
      </div>
      <button class="btn btn-secondary" disabled>In Roadmap</button>
    </article>
  `);

  els.gamesGrid.innerHTML = cards.join('');
  els.gamesGrid.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.onclick = () => openLobby(btn.dataset.playGame);
  });
}

function openLobby(gameId) {
  selectedGameId = gameId;
  const game = getGame(gameId);
  els.lobbyTitle.textContent = game.name;
  els.lobbyDesc.textContent = game.description;
  const defaultCount = Math.min(4, game.maxPlayers);
  els.playerCount.innerHTML = Array.from(
    { length: game.maxPlayers - game.minPlayers + 1 },
    (_, i) => {
      const count = game.minPlayers + i;
      return `<option value="${count}" ${count === defaultCount ? 'selected' : ''}>${count} Players</option>`;
    }
  ).join('');
  els.roomWaiting.classList.add('hidden');
  showView('lobby');
}

function showView(name) {
  Object.entries(views).forEach(([k, el]) => {
    el.classList.toggle('hidden', k !== name);
  });
  els.btnBackHub.classList.toggle('hidden', name === 'hub');
}

function setStatus(text, kind = 'muted') {
  els.badge.textContent = text;
  els.badge.className = `badge badge-${kind}`;
}

function showToast(message, isError = false) {
  const div = document.createElement('div');
  div.className = `toast ${isError ? 'error' : ''}`;
  div.textContent = message;
  els.toastContainer.appendChild(div);
  setTimeout(() => div.remove(), 3200);
}

function cleanupSession() {
  if (activeGameUI && typeof activeGameUI.destroy === 'function') {
    activeGameUI.destroy();
  }
  if (activeTransport) {
    activeTransport.disconnect();
    activeTransport = null;
  }
  activeGameUI = null;
  els.gameContainer.innerHTML = '';
  els.roomWaiting.classList.add('hidden');
  setStatus('Ready', 'muted');
}

function wireEvents() {
  els.btnSoundToggle.textContent = sound.enabled ? '🔊 Sound' : '🔇 Muted';
  els.btnSoundToggle.onclick = () => {
    const on = sound.toggle();
    els.btnSoundToggle.textContent = on ? '🔊 Sound' : '🔇 Muted';
  };
  els.btnFeedback.onclick = () => els.feedbackModal.classList.remove('hidden');
  els.btnFeedbackCancel.onclick = () => els.feedbackModal.classList.add('hidden');
  els.btnFeedbackSend.onclick = () => {
    const text = els.feedbackText.value.trim();
    if (!text) return showToast('Please enter feedback first', true);
    els.feedbackText.value = '';
    els.feedbackModal.classList.add('hidden');
    showToast('Thanks for your feedback!');
  };
  els.brandHome.onclick = () => {
    cleanupSession();
    showView('hub');
  };
  els.btnBackHub.onclick = () => {
    cleanupSession();
    showView('hub');
  };
  els.btnLobbyBack.onclick = () => {
    cleanupSession();
    showView('hub');
  };

  els.modeTabs.forEach((tab) => {
    tab.onclick = () => setMode(tab.dataset.mode);
  });

  els.btnStartLocal.onclick = () => {
    cleanupSession();
    const game = getGame(selectedGameId);
    const transport = new LocalTransport({
      gameId: selectedGameId,
      mode: selectedMode,
      playerName: els.playerName.value.trim() || 'Player 1',
      playerCount: Number(els.playerCount.value),
      difficulty: els.aiDifficulty.value,
      onState: (payload) => handleGameState(payload),
      onError: (msg) => showToast(msg, true),
    });
    activeTransport = transport;
    activeGameUI = game.createUI(els.gameContainer, transport);
    setStatus(selectedMode === 'ai' ? 'vs AI' : 'Pass & Play', 'ok');
    showView('game');
    transport.start();
  };

  els.btnCreateRoom.onclick = async () => {
    await startOnlineFlow('create');
  };

  els.btnJoinRoom.onclick = async () => {
    await startOnlineFlow('join');
  };

  els.btnStartOnline.onclick = () => {
    if (activeTransport) activeTransport.startGame();
  };

  els.btnCopyCode.onclick = () => {
    const code = els.displayRoomCode.textContent;
    navigator.clipboard?.writeText(code).then(() => showToast(`Copied room code ${code}`));
  };

  els.btnCopyLink.onclick = () => {
    const url = els.shareRoomLink.value;
    navigator.clipboard?.writeText(url).then(() => showToast('Copied invite link!'));
  };
}

async function startOnlineFlow(action) {
  cleanupSession();
  const playerName = els.playerName.value.trim() || 'Player';
  const roomCode = els.joinRoomCode.value.trim().toUpperCase();
  if (action === 'join' && !roomCode) {
    showToast('Enter a 6-character room code', true);
    return;
  }

  try {
    const transport = new PeerTransport({
      onRoomState: handleRoomState,
      onState: handleGameState,
      onError: (m) => showToast(m, true),
      onStatus: setStatus,
    });
    activeTransport = transport;
    if (action === 'create') await transport.createRoom(selectedGameId, playerName);
    else await transport.joinRoom(roomCode, playerName);
  } catch (err) {
    showToast(err.message || 'Connection failed', true);
  }
}

function handleRoomState(room) {
  const game = getGame(room.gameId || selectedGameId);
  const maxPlayers = game ? game.maxPlayers : 4;
  const minPlayers = game ? game.minPlayers : 2;
  const inviteUrl = `${window.location.origin}${window.location.pathname}?game=${encodeURIComponent(room.gameId || selectedGameId)}&room=${encodeURIComponent(room.roomCode)}`;

  els.roomWaiting.classList.remove('hidden');
  els.displayRoomCode.textContent = room.roomCode;
  els.shareRoomLink.value = inviteUrl;
  els.roomPlayerCount.textContent = String(room.players.length);
  els.roomMaxPlayers.textContent = String(maxPlayers);
  els.roomCapacityNote.textContent = `${minPlayers}–${maxPlayers} players • First-come, first-served`;
  els.waitingPlayersList.innerHTML = room.players
    .map(
      (p) => `
      <li>
        <span>${p.name}${p.id === room.yourId ? ' (You)' : ''}</span>
        <span class="muted">${p.isHost ? 'Host' : 'Player'}</span>
      </li>`
    )
    .join('');

  const isHost = room.hostId === room.yourId;
  els.btnStartOnline.classList.toggle('hidden', !isHost);
  els.waitingHint.classList.toggle('hidden', isHost);
  if (room.message) showToast(room.message);
}

function handleGameState(payload) {
  playStateSound(payload);
  if (!activeGameUI) {
    const game = getGame(payload.state.gameId);
    activeGameUI = game.createUI(els.gameContainer, activeTransport);
    showView('game');
  }
  activeGameUI.render(payload);
}

function playStateSound(payload) {
  const { state, eventMessage = '' } = payload;
  const msg = eventMessage.toLowerCase();
  if (state.gameOver) return sound.play('win');
  if (state.gameId === 'ludo') {
    if (msg.includes('captured')) return sound.play('capture');
    if (msg.includes('rolled')) return sound.play('dice');
    return sound.play('tap');
  }
  if (state.gameId === 'chess') {
    if (state.inCheck) return sound.play('check');
    if (msg.includes('x') || msg.includes('captured')) return sound.play('capture');
    return sound.play('chess');
  }
  if (state.gameId === 'poker') {
    if (msg.includes('called') || msg.includes('raised') || msg.includes('all-in')) return sound.play('chips');
    return sound.play('card');
  }
  if (state.gameId === 'uno') {
    if (msg.includes('uno!')) return sound.play('check');
    return sound.play('card');
  }
  sound.play('tap');
}

init();

