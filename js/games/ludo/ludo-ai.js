import { OUTER_PATH, START_OFFSET, SAFE_INDICES } from './ludo-rules.js';

/**
 * Chooses the best Ludo move: prioritizes captures, reaching home, exiting base, and advancing safely.
 */
export function chooseLudoAiMove(state, difficulty = 'medium') {
  if (state.phase === 'roll') {
    return { type: 'roll' };
  }
  const me = state.players.find((p) => p.id === state.currentPlayerId);
  const movable = state.movableTokens || [];
  if (!me || movable.length === 0) return { type: 'roll' };

  if (difficulty === 'easy') {
    const pick = movable[Math.floor(Math.random() * movable.length)];
    return { type: 'move_token', tokenIndex: pick };
  }

  let bestIdx = movable[0];
  let bestScore = -Infinity;

  for (const idx of movable) {
    const pos = me.tokens[idx];
    const nextPos = pos === -1 ? 0 : pos + state.dice;
    let score = nextPos;

    if (nextPos === 56) score += 200; // Home!
    if (pos === -1) score += 90;      // Exit base

    if (nextPos >= 0 && nextPos <= 50) {
      const globalIdx = (START_OFFSET[me.color] + nextPos) % 52;
      if (SAFE_INDICES.has(globalIdx)) score += 35;
      else {
        // Check for capture
        for (const opp of state.players) {
          if (opp.id === me.id) continue;
          for (const oPos of opp.tokens) {
            if (oPos >= 0 && oPos <= 50 && (START_OFFSET[opp.color] + oPos) % 52 === globalIdx) {
              score += 160;
            }
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  return { type: 'move_token', tokenIndex: bestIdx };
}

