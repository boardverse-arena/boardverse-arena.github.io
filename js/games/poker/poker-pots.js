import { evaluateBestHand, compareScores } from './poker-eval.js';

/**
 * Computes main and side pots from player contributions and distributes winnings.
 * Follows Single Responsibility Principle by isolating pot-splitting math from game flow.
 */
export function calculatePotBreakdown(playerIds, totalContributed, folded) {
  const levels = [...new Set(
    playerIds.map((pid) => totalContributed[pid] || 0).filter((v) => v > 0)
  )].sort((a, b) => a - b);

  const pots = [];
  let prev = 0;
  for (const level of levels) {
    const slice = level - prev;
    let amount = 0;
    const eligible = [];
    for (const pid of playerIds) {
      const contrib = totalContributed[pid] || 0;
      if (contrib >= level) {
        amount += slice;
        if (!folded[pid]) eligible.push(pid);
      } else if (contrib > prev) {
        amount += contrib - prev;
      }
    }
    if (amount > 0 && eligible.length > 0) {
      // Merge with previous pot if eligible set is identical
      const last = pots[pots.length - 1];
      if (last && sameSet(last.eligible, eligible)) {
        last.amount += amount;
      } else {
        pots.push({ amount, eligible });
      }
    }
    prev = level;
  }
  return pots;
}

export function resolvePotsAtShowdown({ playerIds, totalContributed, folded, hands, community, chips, playerNames }) {
  const pots = calculatePotBreakdown(playerIds, totalContributed, folded);
  const handEvalByPlayer = {};
  for (const pid of playerIds) {
    if (!folded[pid] && hands[pid]?.length === 2) {
      handEvalByPlayer[pid] = evaluateBestHand([...hands[pid], ...community]);
    }
  }

  const allWinners = new Set();
  let mainHandName = '';
  const summaries = [];

  pots.forEach((potObj, idx) => {
    let bestEval = null;
    let potWinners = [];
    for (const pid of potObj.eligible) {
      const ev = handEvalByPlayer[pid];
      if (!ev) continue;
      const cmp = bestEval ? compareScores(ev.score, bestEval.score) : 1;
      if (cmp > 0) {
        bestEval = ev;
        potWinners = [pid];
      } else if (cmp === 0) {
        potWinners.push(pid);
      }
    }
    if (potWinners.length === 0) return;

    const share = Math.floor(potObj.amount / potWinners.length);
    let rem = potObj.amount - share * potWinners.length;
    for (const pid of potWinners) {
      chips[pid] += share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      allWinners.add(pid);
    }

    if (idx === 0 && bestEval) mainHandName = bestEval.name;
    const label = idx === 0 ? 'Main Pot' : `Side Pot ${idx}`;
    const names = potWinners.map((id) => playerNames[id]).join(' & ');
    summaries.push(`${names} won ${label} ($${potObj.amount}) with ${bestEval?.name || 'best hand'}`);
  });

  return {
    winnerIds: [...allWinners],
    winningHandName: mainHandName,
    summaryText: summaries.join(' | '),
    pots,
  };
}

function sameSet(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

