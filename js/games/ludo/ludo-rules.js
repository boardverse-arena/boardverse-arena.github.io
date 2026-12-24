export const LUDO_COLORS = ['red', 'green', 'yellow', 'blue'];

// 52-square clockwise outer track on a 15x15 grid: [row, col]
export const OUTER_PATH = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],[7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0],
];

export const START_OFFSET = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const HOME_STRETCH = {
  red: [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  green: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  yellow: [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  blue: [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
};

/**
 * Classic Ludo rules engine supporting 2-4 players.
 */
export class LudoRulesEngine {
  constructor() {
    this.playerIds = [];
    this.playerNames = {};
    this.colorOf = {};
    this.tokens = {}; // pid -> [pos, pos, pos, pos] (-1 = base, 0..50 = outer, 51..55 = stretch, 56 = home)
    this.currentIndex = 0;
    this.dice = null;
    this.phase = 'roll'; // 'roll' | 'move'
    this.consecutiveSixes = 0;
    this.gameOver = false;
    this.winnerId = null;
  }

  init(playerIds, playerNames) {
    this.playerIds = [...playerIds];
    this.playerNames = { ...playerNames };
    const palette = this.playerIds.length === 2 ? ['red', 'yellow'] : LUDO_COLORS;
    this.colorOf = {};
    this.tokens = {};
    this.playerIds.forEach((pid, i) => {
      this.colorOf[pid] = palette[i];
      this.tokens[pid] = [-1, -1, -1, -1];
    });
    this.currentIndex = 0;
    this.dice = null;
    this.phase = 'roll';
    this.consecutiveSixes = 0;
    this.gameOver = false;
    this.winnerId = null;
  }

  handleAction(playerId, action) {
    if (this.gameOver) return { ok: false, error: 'Game is already over' };
    if (this.playerIds[this.currentIndex] !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }
    if (action.type === 'roll') return this._handleRoll(playerId);
    if (action.type === 'move_token') return this._handleMove(playerId, action.tokenIndex);
    return { ok: false, error: 'Unknown Ludo action' };
  }

  getMovableTokens(playerId, roll = this.dice) {
    if (roll == null) return [];
    const list = this.tokens[playerId] || [];
    const movable = [];
    for (let i = 0; i < 4; i++) {
      const pos = list[i];
      if (pos === -1 && roll === 6) movable.push(i);
      else if (pos >= 0 && pos + roll <= 56) movable.push(i);
    }
    return movable;
  }

  getStateForPlayer(playerId) {
    const currentPlayerId = this.playerIds[this.currentIndex];
    const movable = this.phase === 'move' && currentPlayerId === playerId
      ? this.getMovableTokens(playerId)
      : [];
    return {
      gameId: 'ludo',
      dice: this.dice,
      phase: this.phase,
      currentPlayerId,
      movableTokens: movable,
      gameOver: this.gameOver,
      winnerId: this.winnerId,
      players: this.playerIds.map((pid) => ({
        id: pid,
        name: this.playerNames[pid],
        color: this.colorOf[pid],
        tokens: [...this.tokens[pid]],
        finished: this.tokens[pid].filter((p) => p === 56).length,
        isCurrent: pid === currentPlayerId,
      })),
    };
  }

  _handleRoll(playerId) {
    if (this.phase !== 'roll') return { ok: false, error: 'Move a token first' };
    const roll = Math.floor(Math.random() * 6) + 1;
    this.dice = roll;
    const name = this.playerNames[playerId];

    if (roll === 6) {
      this.consecutiveSixes++;
      if (this.consecutiveSixes >= 3) {
        this.consecutiveSixes = 0;
        this.dice = null;
        this.phase = 'roll';
        this.currentIndex = (this.currentIndex + 1) % this.playerIds.length;
        return { ok: true, eventMessage: `${name} rolled three 6s — turn forfeited!` };
      }
    } else {
      this.consecutiveSixes = 0;
    }

    const movable = this.getMovableTokens(playerId, roll);
    if (movable.length === 0) {
      this.phase = 'roll';
      this.currentIndex = (this.currentIndex + 1) % this.playerIds.length;
      return { ok: true, eventMessage: `${name} rolled ${roll} — no legal moves.` };
    }

    this.phase = 'move';
    return { ok: true, eventMessage: `${name} rolled a ${roll}!` };
  }

  _handleMove(playerId, tokenIndex) {
    if (this.phase !== 'move') return { ok: false, error: 'Roll the dice first' };
    const movable = this.getMovableTokens(playerId);
    if (!movable.includes(tokenIndex)) {
      return { ok: false, error: 'That token cannot move' };
    }

    const roll = this.dice;
    const pos = this.tokens[playerId][tokenIndex];
    const nextPos = pos === -1 ? 0 : pos + roll;
    this.tokens[playerId][tokenIndex] = nextPos;

    let capturedMsg = '';
    let bonusTurn = roll === 6 || nextPos === 56;
    const myColor = this.colorOf[playerId];

    if (nextPos >= 0 && nextPos <= 50) {
      const globalIdx = (START_OFFSET[myColor] + nextPos) % 52;
      if (!SAFE_INDICES.has(globalIdx)) {
        for (const otherId of this.playerIds) {
          if (otherId === playerId) continue;
          const otherColor = this.colorOf[otherId];
          for (let j = 0; j < 4; j++) {
            const oPos = this.tokens[otherId][j];
            if (oPos >= 0 && oPos <= 50) {
              const oGlobal = (START_OFFSET[otherColor] + oPos) % 52;
              if (oGlobal === globalIdx) {
                this.tokens[otherId][j] = -1;
                bonusTurn = true;
                capturedMsg = ` Captured ${this.playerNames[otherId]}!`;
              }
            }
          }
        }
      }
    }

    const name = this.playerNames[playerId];
    if (this.tokens[playerId].every((p) => p === 56)) {
      this.gameOver = true;
      this.winnerId = playerId;
      return { ok: true, eventMessage: `${name} got all 4 tokens home and WON!` };
    }

    this.phase = 'roll';
    if (!bonusTurn) {
      this.consecutiveSixes = 0;
      this.currentIndex = (this.currentIndex + 1) % this.playerIds.length;
    }

    const moveDesc = pos === -1 ? 'entered the board' : `moved ${roll} steps`;
    return {
      ok: true,
      eventMessage: `${name} ${moveDesc}.${capturedMsg}${bonusTurn ? ' Bonus roll!' : ''}`,
    };
  }
}

