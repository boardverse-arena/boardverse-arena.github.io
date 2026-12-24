import { evaluateBestHand } from './poker-eval.js';

/**
 * Computes a balanced AI decision for Texas Hold'em Poker.
 * Resists overbet bullying when holding playable or strong hands.
 */
export function choosePokerAiMove(state, difficulty = 'medium') {
  const { hand, community, toCall, minRaiseTo, maxBetTo, pot, street } = state;
  const strength = street === 'preflop' ? preflopScore(hand) : postflopScore(hand, community);
  const rand = Math.random();

  if (difficulty === 'easy') {
    if (toCall === 0) return rand < 0.15 && maxBetTo >= minRaiseTo ? { type: 'raise', amount: minRaiseTo } : { type: 'check' };
    return toCall <= 60 || strength >= 0.45 ? { type: 'call' } : { type: 'fold' };
  }

  const aggr = difficulty === 'hard' ? 0.15 : 0;

  if (toCall === 0) {
    if (strength >= 0.72 - aggr && maxBetTo >= minRaiseTo && rand < 0.7 + aggr) {
      const target = Math.min(maxBetTo, Math.max(minRaiseTo, state.currentBet + Math.round(pot * 0.6)));
      return { type: 'raise', amount: target };
    }
    if (strength >= 0.48 - aggr && maxBetTo >= minRaiseTo && rand < 0.25 + aggr) {
      return { type: 'raise', amount: minRaiseTo };
    }
    return { type: 'check' };
  }

  // Strong hand: never auto-fold to a big raise
  if (strength >= 0.68) {
    if (strength >= 0.8 && maxBetTo > state.currentBet && rand < 0.45) {
      const target = Math.min(maxBetTo, Math.max(minRaiseTo, state.currentBet + Math.round(pot * 0.5)));
      return { type: 'raise', amount: target };
    }
    return { type: 'call' };
  }

  // Playable hand: call normal raises and occasionally hero-call big overbets
  const stackRatio = toCall / Math.max(1, maxBetTo);
  if (strength >= 0.5 && (stackRatio <= 0.35 || rand < 0.35)) {
    return { type: 'call' };
  }

  const potOdds = toCall / Math.max(1, pot + toCall);
  if (strength >= potOdds + 0.05 || toCall <= 30) {
    return { type: 'call' };
  }
  if (rand < 0.12 && stackRatio <= 0.25) {
    return { type: 'call' };
  }
  return { type: 'fold' };
}

function preflopScore(hand) {
  if (!hand || hand.length < 2) return 0.2;
  const [a, b] = hand;
  const hi = Math.max(a.rank, b.rank);
  const lo = Math.min(a.rank, b.rank);
  const pair = a.rank === b.rank;
  const suited = a.suit === b.suit;
  const gap = hi - lo;

  let score = (hi + lo) / 28;
  if (pair) score += 0.35 + hi / 40;
  if (suited) score += 0.08;
  if (gap <= 2 && !pair) score += 0.06;
  return Math.min(1, score);
}

function postflopScore(hand, community) {
  const ev = evaluateBestHand([...hand, ...community]);
  return Math.min(1, 0.24 + ev.category * 0.15);
}
