import { getGame } from '../game-registry.js';

/**
 * WebRTC PeerJS transport for serverless online multiplayer (works directly on GitHub Pages).
 */
export class PeerTransport {
  constructor({ onRoomState, onState, onError, onStatus }) {
    this.onRoomState = onRoomState;
    this.onState = onState;
    this.onError = onError;
    this.onStatus = onStatus;
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.gameId = null;
    this.yourId = null;
    this.connections = new Map();
    this.hostConn = null;
    this.players = [];
    this.engine = null;
  }

  async createRoom(gameId, playerName) {
    if (typeof window.Peer === 'undefined') {
      throw new Error('PeerJS library failed to load. Check your internet connection.');
    }
    this.isHost = true;
    this.gameId = gameId;
    this.roomCode = generateRoomCode();
    const peerId = `bv-${this.roomCode}`;
    this.yourId = peerId;
    this.onStatus('Creating P2P...', 'warn');

    await new Promise((resolve, reject) => {
      const peer = new window.Peer(peerId);
      this.peer = peer;
      peer.on('open', () => {
        this.onStatus('P2P Host', 'ok');
        this.players = [{ id: peerId, name: playerName || 'Host', isHost: true }];
        this._broadcastRoomState(`${playerName || 'Host'} created room ${this.roomCode}`);
        resolve();
      });
      peer.on('error', (err) => {
        this.onStatus('P2P Error', 'muted');
        reject(new Error(err.message || 'PeerJS error'));
      });
      peer.on('connection', (conn) => this._handleIncomingConnection(conn));
    });
  }

  async joinRoom(roomCode, playerName) {
    if (typeof window.Peer === 'undefined') {
      throw new Error('PeerJS library failed to load. Check your internet connection.');
    }
    this.isHost = false;
    this.roomCode = roomCode.trim().toUpperCase();
    const hostId = `bv-${this.roomCode}`;
    this.onStatus('Joining P2P...', 'warn');

    await new Promise((resolve, reject) => {
      const peer = new window.Peer();
      this.peer = peer;
      peer.on('open', (myId) => {
        this.yourId = myId;
        const conn = peer.connect(hostId, { reliable: true });
        this.hostConn = conn;
        conn.on('open', () => {
          this.onStatus('P2P Connected', 'ok');
          conn.send({ type: 'join', name: playerName || 'Player' });
          resolve();
        });
        conn.on('data', (msg) => this._handleGuestMessage(msg));
        conn.on('close', () => {
          this.onStatus('Disconnected', 'muted');
          this.onError('Host disconnected');
        });
        conn.on('error', (err) => reject(new Error(err.message || 'Connection failed')));
      });
      peer.on('error', (err) => {
        this.onStatus('P2P Error', 'muted');
        reject(new Error(err.message || 'Could not find room ' + this.roomCode));
      });
    });
  }

  startGame() {
    if (!this.isHost) return;
    const game = getGame(this.gameId);
    if (this.players.length < game.minPlayers) {
      this.onError(`Need at least ${game.minPlayers} players to start`);
      return;
    }
    this.engine = game.createEngine();
    const ids = this.players.map((p) => p.id);
    const names = Object.fromEntries(this.players.map((p) => [p.id, p.name]));
    this.engine.init(ids, names);
    this._broadcastGameState('Game started!');
  }

  sendAction(action) {
    if (this.isHost) {
      this._processHostAction(this.yourId, action);
    } else if (this.hostConn) {
      this.hostConn.send({ type: 'action', action });
    }
  }

  restartGame() {
    if (!this.isHost || !this.engine) return;
    const ids = this.players.map((p) => p.id);
    const names = Object.fromEntries(this.players.map((p) => [p.id, p.name]));
    this.engine.init(ids, names);
    this._broadcastGameState('New round started!');
  }

  disconnect() {
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.connections.clear();
    this.hostConn = null;
  }

  _handleIncomingConnection(conn) {
    conn.on('data', (msg) => {
      if (msg.type === 'join') {
        const game = getGame(this.gameId);
        if (this.engine) {
          conn.send({ type: 'error', message: 'Game has already started' });
          conn.close();
          return;
        }
        if (this.players.length >= game.maxPlayers) {
          conn.send({
            type: 'error',
            message: `Room is full (${game.maxPlayers}/${game.maxPlayers} players — first-come, first-served)`,
          });
          conn.close();
          return;
        }
        this.connections.set(conn.peer, conn);
        const name = String(msg.name || `Player ${this.players.length + 1}`).slice(0, 20);
        this.players.push({ id: conn.peer, name, isHost: false });
        this._broadcastRoomState(`${name} joined the room`);
      } else if (msg.type === 'action') {
        this._processHostAction(conn.peer, msg.action);
      }
    });
    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.players = this.players.filter((p) => p.id !== conn.peer);
      if (!this.engine) {
        this._broadcastRoomState('A player left the room');
      }
    });
  }

  _processHostAction(playerId, action) {
    if (!this.engine) return;
    const res = this.engine.handleAction(playerId, action);
    if (!res.ok) {
      if (playerId === this.yourId) {
        this.onError(res.error);
      } else {
        const conn = this.connections.get(playerId);
        if (conn) conn.send({ type: 'error', message: res.error });
      }
      return;
    }
    this._broadcastGameState(res.eventMessage);
  }

  _broadcastRoomState(message) {
    const base = {
      type: 'room_state',
      roomCode: this.roomCode,
      gameId: this.gameId,
      hostId: this.yourId,
      players: this.players,
      message,
    };
    this.onRoomState({ ...base, yourId: this.yourId });
    for (const [pid, conn] of this.connections.entries()) {
      conn.send({ ...base, yourId: pid });
    }
  }

  _broadcastGameState(eventMessage) {
    this.onState({
      state: this.engine.getStateForPlayer(this.yourId),
      yourId: this.yourId,
      isHost: true,
      passAndPlay: false,
      eventMessage,
    });
    for (const [pid, conn] of this.connections.entries()) {
      conn.send({
        type: 'game_state',
        yourId: pid,
        hostId: this.yourId,
        eventMessage,
        state: this.engine.getStateForPlayer(pid),
      });
    }
  }

  _handleGuestMessage(msg) {
    if (msg.type === 'room_state') {
      this.gameId = msg.gameId;
      this.onRoomState(msg);
    } else if (msg.type === 'game_state') {
      this.onState({
        state: msg.state,
        yourId: msg.yourId,
        isHost: false,
        passAndPlay: false,
        eventMessage: msg.eventMessage,
      });
    } else if (msg.type === 'error') {
      this.onError(msg.message);
    }
  }
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

