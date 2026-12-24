const TOTAL_OVERS = 20;

export function createMatchState(matchId, label, teamA, teamB) {
  return {
    id: matchId,
    label,
    teamAId: teamA.id,
    teamBId: teamB.id,
    teamAName: teamA.name,
    teamBName: teamB.name,
    innings: 1,
    battingId: teamA.id,
    bowlingId: teamB.id,
    scores: {
      [teamA.id]: { runs: 0, wickets: 0, balls: 0 },
      [teamB.id]: { runs: 0, wickets: 0, balls: 0 },
    },
    target: null,
    recentBalls: [],
    commentary: [`${label}: ${teamA.name} won the toss and elected to bat first!`],
    finished: false,
    winnerId: null,
    resultText: '',
  };
}

export function stepMatchOver(match, teamsById) {
  if (match.finished) return;
  for (let b = 0; b < 6 && !match.finished; b++) {
    stepMatchBall(match, teamsById);
  }
}

export function simulateFullMatch(match, teamsById) {
  while (!match.finished) {
    stepMatchBall(match, teamsById);
  }
}

export function stepMatchBall(match, teamsById) {
  if (match.finished) return;

  const batTeam = teamsById[match.battingId];
  const bowlTeam = teamsById[match.bowlingId];
  const sc = match.scores[match.battingId];
  const maxWickets = Math.max(1, Math.min(10, (batTeam.squad?.length || 5) - 1));

  const batters = [...(batTeam.squad || [])].sort((a, b) => b.bat - a.bat);
  const bowlers = [...(bowlTeam.squad || [])].sort((a, b) => b.bowl - a.bowl);
  const batter = batters[Math.min(sc.wickets, Math.max(0, batters.length - 1))] || { name: 'Batter', bat: 75 };
  const overNum = Math.floor(sc.balls / 6);
  const bowler = bowlers[overNum % Math.max(1, Math.min(5, bowlers.length))] || { name: 'Bowler', bowl: 75 };

  // Phase & skill rating delta
  const skillEdge = (batter.bat - bowler.bowl) / 100; // ~ -0.5 to +0.5
  const isPowerplay = overNum < 6;
  const isDeath = overNum >= 15;
  const chasePressure = match.innings === 2 && match.target
    ? Math.max(0, ((match.target - sc.runs) / Math.max(1, (TOTAL_OVERS * 6 - sc.balls) / 6)) - 8.5) * 0.015
    : 0;

  const wicketProb = Math.max(0.025, Math.min(0.14, 0.052 - skillEdge * 0.03 + (isDeath ? 0.025 : 0) + chasePressure));
  const wideProb = 0.03;
  const sixProb = Math.max(0.03, Math.min(0.2, 0.065 + skillEdge * 0.05 + (isDeath ? 0.045 : 0)));
  const fourProb = Math.max(0.07, Math.min(0.25, 0.13 + skillEdge * 0.06 + (isPowerplay ? 0.03 : 0)));

  const r = Math.random();
  let ballTag = '0';
  let line = '';

  if (r < wideProb) {
    sc.runs += 1;
    ballTag = 'WD';
    line = `${bowler.name} bowls wide down leg (+1).`;
  } else {
    sc.balls += 1;
    const r2 = Math.random();
    if (r2 < wicketProb) {
      sc.wickets += 1;
      ballTag = 'W';
      const modes = ['bowled!', 'caught at cover!', 'LBW!', 'caught behind!'];
      line = `OUT! ${bowler.name} gets ${batter.name} — ${modes[Math.floor(Math.random() * modes.length)]}`;
    } else if (r2 < wicketProb + sixProb) {
      sc.runs += 6;
      ballTag = '6';
      line = `SIX! ${batter.name} launches ${bowler.name} over deep midwicket!`;
    } else if (r2 < wicketProb + sixProb + fourProb) {
      sc.runs += 4;
      ballTag = '4';
      line = `FOUR! Crisp drive by ${batter.name} off ${bowler.name}!`;
    } else {
      const singles = [0, 1, 1, 1, 2, 2, 3];
      const run = singles[Math.floor(Math.random() * singles.length)];
      sc.runs += run;
      ballTag = String(run);
      line = run === 0
        ? `Dot ball from ${bowler.name} to ${batter.name}.`
        : `${batter.name} works ${bowler.name} for ${run} run${run > 1 ? 's' : ''}.`;
    }
  }

  match.recentBalls = [...match.recentBalls.slice(-11), ballTag];
  match.commentary = [line, ...match.commentary.slice(0, 14)];

  // Check innings / match end
  const inningsDone = sc.wickets >= maxWickets || sc.balls >= TOTAL_OVERS * 6;
  if (match.innings === 1 && inningsDone) {
    match.target = sc.runs + 1;
    match.innings = 2;
    match.battingId = match.teamBId;
    match.bowlingId = match.teamAId;
    match.recentBalls = [];
    match.commentary = [`Innings Break! ${match.teamBName} needs ${match.target} runs to win.`, ...match.commentary.slice(0, 12)];
  } else if (match.innings === 2) {
    const chased = sc.runs >= match.target;
    if (chased || inningsDone) {
      match.finished = true;
      const scA = match.scores[match.teamAId];
      const scB = match.scores[match.teamBId];
      if (scB.runs >= match.target) {
        match.winnerId = match.teamBId;
        const wktsLeft = maxWickets - scB.wickets;
        match.resultText = `${match.teamBName} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}!`;
      } else if (scA.runs > scB.runs) {
        match.winnerId = match.teamAId;
        match.resultText = `${match.teamAName} won by ${scA.runs - scB.runs} run${scA.runs - scB.runs === 1 ? '' : 's'}!`;
      } else {
        // Super-over tiebreaker: higher batting team wins by 1 run in Super Over
        const superA = Math.floor(Math.random() * 12) + 8;
        const superB = superA + (Math.random() < 0.5 ? 1 : -1);
        match.winnerId = superA > superB ? match.teamAId : match.teamBId;
        const wName = match.winnerId === match.teamAId ? match.teamAName : match.teamBName;
        match.resultText = `Tied! ${wName} won the Super Over (${Math.max(superA, superB)} vs ${Math.min(superA, superB)})!`;
      }
      match.commentary = [match.resultText, ...match.commentary.slice(0, 12)];
    }
  }
}

export function chooseAuctionAiBid(player, currentBid, purseLeft, slotsLeft, difficulty = 'medium', teamSquad = []) {
  const rating = player.bat * 0.55 + player.bowl * 0.55;
  const hasRole = teamSquad.filter((p) => p.role === player.role).length;
  const roleNeedBoost = hasRole === 0 ? 1.2 : hasRole >= 2 ? 0.75 : 1.0;
  const maxAllowed = Math.max(0, purseLeft - Math.max(0, slotsLeft - 1) * 0.5);
  const diffMult = difficulty === 'hard' ? 1.15 : difficulty === 'easy' ? 0.85 : 1.0;
  const fairValue = Math.min(maxAllowed, Math.round((rating / 7.5) * roleNeedBoost * diffMult * 2) / 2);
  const nextBid = currentBid === 0 ? player.basePrice : Math.round((currentBid + 0.5) * 2) / 2;
  if (nextBid <= fairValue && nextBid <= maxAllowed) {
    return { wantBid: true, amount: nextBid };
  }
  return { wantBid: false };
}

export function formatOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

