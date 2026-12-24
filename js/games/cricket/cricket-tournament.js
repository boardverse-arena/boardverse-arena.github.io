import { createMatchState } from './cricket-sim.js';

/**
 * Generates parallel round-robin league rounds using the circle method.
 */
export function buildLeagueRounds(teams) {
  const list = [...teams];
  if (list.length % 2 === 1) list.push(null); // bye for odd team count
  const n = list.length;
  const rounds = [];
  let matchCounter = 1;

  for (let r = 0; r < n - 1; r++) {
    const roundMatches = [];
    for (let i = 0; i < n / 2; i++) {
      const tA = list[i];
      const tB = list[n - 1 - i];
      if (tA && tB) {
        roundMatches.push(createMatchState(`L${matchCounter}`, `League Match ${matchCounter}`, tA, tB));
        matchCounter++;
      }
    }
    rounds.push({ title: `League Round ${r + 1}`, matches: roundMatches });
    // Rotate all except index 0
    const last = list.pop();
    list.splice(1, 0, last);
  }
  return rounds;
}

/**
 * Computes the IPL Points Table sorted by Points, then Net Run Rate (NRR).
 */
export function computeStandings(teams, leagueRounds) {
  const table = {};
  for (const t of teams) {
    table[t.id] = {
      id: t.id,
      name: t.name,
      played: 0,
      won: 0,
      lost: 0,
      points: 0,
      runsFor: 0,
      oversFor: 0,
      runsAgainst: 0,
      oversAgainst: 0,
      nrr: 0,
    };
  }

  for (const round of leagueRounds) {
    for (const m of round.matches) {
      if (!m.finished) continue;
      const a = table[m.teamAId];
      const b = table[m.teamBId];
      const scA = m.scores[m.teamAId];
      const scB = m.scores[m.teamBId];
      const maxWktsA = Math.max(1, Math.min(10, (teams.find((t) => t.id === m.teamAId)?.squad.length || 5) - 1));
      const maxWktsB = Math.max(1, Math.min(10, (teams.find((t) => t.id === m.teamBId)?.squad.length || 5) - 1));

      a.played++;
      b.played++;
      if (m.winnerId === m.teamAId) {
        a.won++; a.points += 2; b.lost++;
      } else {
        b.won++; b.points += 2; a.lost++;
      }

      const ovA = scA.wickets >= maxWktsA ? 20 : Math.max(0.1, scA.balls / 6);
      const ovB = scB.wickets >= maxWktsB ? 20 : Math.max(0.1, scB.balls / 6);

      a.runsFor += scA.runs; a.oversFor += ovA;
      a.runsAgainst += scB.runs; a.oversAgainst += ovB;

      b.runsFor += scB.runs; b.oversFor += ovB;
      b.runsAgainst += scA.runs; b.oversAgainst += ovA;
    }
  }

  return Object.values(table)
    .map((row) => {
      const rateFor = row.oversFor > 0 ? row.runsFor / row.oversFor : 0;
      const rateAgainst = row.oversAgainst > 0 ? row.runsAgainst / row.oversAgainst : 0;
      return { ...row, nrr: Number((rateFor - rateAgainst).toFixed(3)) };
    })
    .sort((x, y) => y.points - x.points || y.nrr - x.nrr || y.won - x.won);
}

