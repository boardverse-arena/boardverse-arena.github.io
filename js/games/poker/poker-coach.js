import { evaluateBestHand } from './poker-eval.js';

export const HAND_RANKINGS = [
  { name: 'Royal Flush', desc: 'A, K, Q, J, 10 of the same suit', cards: ['A♠', 'K♠', 'Q♠', 'J♠', '10♠'] },
  { name: 'Straight Flush', desc: 'Five sequential cards, same suit', cards: ['9♥', '8♥', '7♥', '6♥', '5♥'] },
  { name: 'Four of a Kind', desc: 'Four cards of the same rank', cards: ['K♠', 'K♥', 'K♦', 'K♣', '4♠'] },
  { name: 'Full House', desc: 'Three of a kind + a pair', cards: ['Q♠', 'Q♥', 'Q♦', '9♣', '9♠'] },
  { name: 'Flush', desc: 'Any five cards of the same suit', cards: ['A♦', 'J♦', '8♦', '5♦', '2♦'] },
  { name: 'Straight', desc: 'Five sequential cards, mixed suits', cards: ['10♣', '9♦', '8♥', '7♠', '6♣'] },
  { name: 'Three of a Kind', desc: 'Three cards of the same rank', cards: ['7♠', '7♥', '7♦', 'A♣', '3♠'] },
  { name: 'Two Pair', desc: 'Two different pairs', cards: ['J♠', 'J♥', '5♦', '5♣', 'A♠'] },
  { name: 'One Pair', desc: 'Two cards of the same rank', cards: ['10♠', '10♥', 'K♦', '8♣', '4♠'] },
  { name: 'High Card', desc: 'Highest card plays if no hand is made', cards: ['A♣', 'Q♦', '9♠', '6♥', '2♣'] },
];

/**
 * Provides beginner-friendly strategic hints based on current cards, street, and pot odds.
 */
export function getPokerHint(state) {
  const { hand, community, toCall, pot, street } = state;
  if (!hand || hand.length < 2) {
    return { recommendedAction: 'check', title: 'Wait for next hand', reason: 'You are not active in this hand.' };
  }

  if (street === 'preflop') {
    const [a, b] = hand;
    const hi = Math.max(a.rank, b.rank);
    const lo = Math.min(a.rank, b.rank);
    const pair = a.rank === b.rank;
    const suited = a.suit === b.suit;
    const connected = hi - lo <= 2;

    if (pair && hi >= 10) {
      return {
        recommendedAction: 'raise',
        title: 'Premium Pocket Pair — Raise / Call',
        reason: 'High pocket pairs (10s or better) are strong favorites preflop. Raising builds the pot.',
      };
    }
    if (pair || (hi >= 12 && lo >= 10) || (hi === 14 && suited)) {
      return {
        recommendedAction: toCall === 0 ? 'raise' : 'call',
        title: 'Solid Starting Hand — Playable',
        reason: 'You have strong high cards or a pair. Calling a normal bet or raising is good here.',
      };
    }
    if (suited && connected && toCall <= 40) {
      return {
        recommendedAction: toCall === 0 ? 'check' : 'call',
        title: 'Speculative Hand — Cheap Flop',
        reason: 'Suited connectors can hit straights or flushes. Worth seeing a cheap flop.',
      };
    }
    if (toCall === 0) {
      return {
        recommendedAction: 'check',
        title: 'Free Check',
        reason: 'You have a weak starting hand, so check to see the flop for free.',
      };
    }
    return {
      recommendedAction: 'fold',
      title: 'Weak Hand — Consider Folding',
      reason: `Facing $${toCall} with disconnected low cards usually loses chips long-term.`,
    };
  }

  // Postflop
  const ev = evaluateBestHand([...hand, ...community]);
  const potOddsPct = toCall > 0 ? Math.round((toCall / Math.max(1, pot + toCall)) * 100) : 0;

  if (ev.category >= 3) {
    return {
      recommendedAction: 'raise',
      title: `Very Strong: ${ev.name}`,
      reason: 'Three of a Kind or better usually wins at showdown. Bet or raise for value!',
    };
  }
  if (ev.category >= 1) {
    return {
      recommendedAction: toCall === 0 ? 'raise' : 'call',
      title: `Made Hand: ${ev.name}`,
      reason: toCall === 0
        ? 'You have a made hand. A small/medium bet can protect against draws.'
        : `You need ~${potOddsPct}% equity to call $${toCall}. With ${ev.name}, calling is reasonable.`,
    };
  }
  if (toCall === 0) {
    return {
      recommendedAction: 'check',
      title: 'No Pair Yet — Check',
      reason: 'Check to see the next card for free without risking chips.',
    };
  }
  return {
    recommendedAction: 'fold',
    title: 'High Card Only — Fold vs Bet',
    reason: `Facing $${toCall} (${potOddsPct}% pot odds) with only High Card is risky unless you are bluffing.`,
  };
}

