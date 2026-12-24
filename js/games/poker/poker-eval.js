const HAND_NAMES = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
  'Royal Flush',
];

/**
 * Evaluates the best 5-card Texas Hold'em hand from 5..7 cards.
 * Each card is { rank: 2..14, suit: 'S'|'H'|'D'|'C' }.
 * Returns { score: number[], name: string, category: number }.
 */
export function evaluateBestHand(cards) {
  if (!cards || cards.length < 5) {
    const ranks = (cards || []).map((c) => c.rank).sort((a, b) => b - a);
    const hasPair = ranks.length === 2 && ranks[0] === ranks[1];
    return {
      category: hasPair ? 1 : 0,
      score: hasPair ? [1, ranks[0]] : [0, ...ranks],
      name: hasPair ? 'One Pair' : 'High Card',
    };
  }

  let best = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const res = evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareScores(res.score, best.score) > 0) {
              best = res;
            }
          }
        }
      }
    }
  }
  return best;
}

export function compareScores(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function evaluateFive(five) {
  const ranks = five.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = five.every((c) => c.suit === five[0].suit);

  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const uniqueRanks = [...counts.keys()].sort((a, b) => b - a);
  let straightHigh = 0;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      straightHigh = 5; // Wheel straight (A-2-3-4-5)
    }
  }

  let category = 0;
  let score;

  if (isFlush && straightHigh > 0) {
    category = straightHigh === 14 ? 9 : 8;
    score = [category, straightHigh];
  } else if (groups[0][1] === 4) {
    category = 7;
    score = [category, groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 6;
    score = [category, groups[0][0], groups[1][0]];
  } else if (isFlush) {
    category = 5;
    score = [category, ...ranks];
  } else if (straightHigh > 0) {
    category = 4;
    score = [category, straightHigh];
  } else if (groups[0][1] === 3) {
    category = 3;
    const kickers = groups.slice(1).map((g) => g[0]);
    score = [category, groups[0][0], ...kickers];
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 2;
    score = [category, groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2) {
    category = 1;
    const kickers = groups.slice(1).map((g) => g[0]);
    score = [category, groups[0][0], ...kickers];
  } else {
    category = 0;
    score = [category, ...ranks];
  }

  return { category, score, name: HAND_NAMES[category] };
}

