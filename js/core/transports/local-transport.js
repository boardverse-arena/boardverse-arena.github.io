import { getGame } from '../game-registry.js';

/**
 * Local transport for vs AI and Pass & Play modes.
 */
export class LocalTransport {
  constructor({ gameId, mode, playerName, playerCount, difficulty = 'medium', onState, onError }) {
    this.game = getGame(gameId);
    this.mode = mode; // 'ai' | 'pass'
    this.playerName = playerName || 'Player 1';
    this.playerCount = playerCount;
    this.difficulty = difficulty;
    this.onState = onState;
    this.onError = onError;
    this.engine = this.game.createEngine();
    this.humanId = 'p1';
    this.aiIds = new Set();
    this.aiTimer = null;
  }

  start() {
    const ids = [];
    const names = {};
    for (let i = 1; i <= this.playerCount; i++) {
      const id = `p${i}`;
      ids.push(id);
      if (i === 1) {
        names[id] = this.playerName;
      } else if (this.mode === 'ai') {
        names[id] = `Bot ${i - 1}`;
        this.aiIds.add(id);
      } else {
        names[id] = `Player ${i}`;
      }
    }
    this.playerIds = ids;
    this.playerNames = names;
    this.engine.init(ids, names);
    this._emit('Match started!');
    this._scheduleAiIfNeeded();
  }

  sendAction(action) {
    const activeId = this.mode === 'pass'
      ? this.engine.getStateForPlayer('p1').currentPlayerId
      : this.humanId;

    const res = this.engine.handleAction(activeId, action);
    if (!res.ok) {
      this.onError(res.error);
      return;
    }
    this._emit(res.eventMessage);
    this._scheduleAiIfNeeded();
  }

  restartGame() {
    clearTimeout(this.aiTimer);
    this.engine.init(this.playerIds, this.playerNames);
    this._emit('New round started!');
    this._scheduleAiIfNeeded();
  }

  disconnect() {
    clearTimeout(this.aiTimer);
  }

  _emit(eventMessage) {
    const baseState = this.engine.getStateForPlayer(this.humanId);
    const viewId = this.mode === 'pass' ? baseState.currentPlayerId : this.humanId;
    this.onState({
      state: this.engine.getStateForPlayer(viewId),
      yourId: viewId,
      isHost: true,
      passAndPlay: this.mode === 'pass',
      eventMessage,
    });
  }

  _scheduleAiIfNeeded() {
    if (this.mode !== 'ai') return;
    const state = this.engine.getStateForPlayer(this.humanId);
    if (state.gameOver || state.handOver) return;
    const currentId = state.currentPlayerId;
    if (!currentId || !this.aiIds.has(currentId)) return;

    clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => {
      const aiState = this.engine.getStateForPlayer(currentId);
      if (aiState.gameOver || aiState.handOver || aiState.currentPlayerId !== currentId) return;

      if (typeof this.game.onBeforeAiMove === 'function') {
        this.game.onBeforeAiMove(this.engine, currentId, aiState);
      }
      const move = this.game.chooseAiMove(aiState, this.difficulty);
      const res = this.engine.handleAction(currentId, move);
      if (res.ok) {
        this._emit(res.eventMessage);
        this._scheduleAiIfNeeded();
      }
    }, 750);
  }
}

