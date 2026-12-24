import { PLAYER_POOL, getPlayerById } from './cricket-pool.js';
import {
  stepMatchBall,
  stepMatchOver,
  simulateFullMatch,
  chooseAuctionAiBid,
  createMatchState,
} from './cricket-sim.js';
import { buildLeagueRounds, computeStandings } from './cricket-tournament.js';

/**
 * IPL-style Cricket Auction & Tournament engine.
 * Supports Draft Pool selection -> Live Auction -> Parallel League Matches -> Playoffs -> Final.
 */
export class CricketAuctionEngine {
  constructor() {
    this.playerIds = [];
    this.playerNames = {};
    this.hostId = null;
    this.phase = 'draft'; // draft | auction | league | playoffs | complete
    this.purseCr = 100;
    this.squadSize = 5;
    this.selectedIds = new Set();
    this.teams = {}; // pid -> { id, name, purse, squad: [] }
    this.auctionQueue = [];
    this.auctionIndex = 0;
    this.currentBid = 0;
    this.highestBidderId = null;
    this.passedBidders = new Set();
    this.aiBidCursor = 0;
    this.leagueRounds = [];
    this.currentRoundIndex = 0;
    this.playoffMatches = [];
    this.playoffStage = ''; // 'q1_elim' | 'q2' | 'final'
    this.q1WinnerId = null;
    this.q1LoserId = null;
    this.elimWinnerId = null;
    this.comments = [];
    this.gameOver = false;
    this.winnerId = null;
  }

  init(playerIds, playerNames) {
    this.playerIds = [...playerIds];
    this.playerNames = { ...playerNames };
    this.hostId = this.playerIds[0];
    this.phase = 'draft';
    this.purseCr = 100;
    this.squadSize = 5;
    this.selectedIds = new Set(PLAYER_POOL.slice(0, Math.min(PLAYER_POOL.length, this.playerIds.length * 6)).map((p) => p.id));
    this.teams = {};
    for (const pid of this.playerIds) {
      this.teams[pid] = { id: pid, name: `${this.playerNames[pid]} XI`, ownerName: this.playerNames[pid], purse: this.purseCr, squad: [] };
    }
    this.comments = [{ author: 'System', text: 'Welcome to the IPL Auction! Select players for the pool and start bidding.', time: nowTime() }];
    this.gameOver = false;
    this.winnerId = null;
  }

  handleAction(playerId, action) {
    if (action.type === 'add_comment') {
      const text = String(action.text || '').trim().slice(0, 140);
      if (!text) return { ok: false, error: 'Comment cannot be empty' };
      this.comments = [{ author: this.playerNames[playerId] || 'Player', text, time: nowTime() }, ...this.comments.slice(0, 29)];
      return { ok: true, eventMessage: `${this.playerNames[playerId]}: ${text}` };
    }

    if (this.phase === 'draft') return this._handleDraft(playerId, action);
    if (this.phase === 'auction') return this._handleAuction(playerId, action);
    if (this.phase === 'league' || this.phase === 'playoffs') return this._handleMatchPhase(playerId, action);
    return { ok: false, error: 'Tournament already completed' };
  }

  _handleDraft(playerId, action) {
    if (action.type === 'set_config') {
      if (playerId !== this.hostId) return { ok: false, error: 'Only host can change auction settings' };
      const purse = Number(action.purseCr);
      const squad = Number(action.squadSize);
      if ([50, 80, 100, 150].includes(purse)) {
        this.purseCr = purse;
        for (const pid of this.playerIds) this.teams[pid].purse = purse;
      }
      if ([5, 7, 11].includes(squad)) this.squadSize = squad;
      return { ok: true, eventMessage: `Host set purse to ₹${this.purseCr} Cr & squad size ${this.squadSize}.` };
    }
    if (action.type === 'toggle_pool_player') {
      const id = action.playerId;
      if (!getPlayerById(id)) return { ok: false, error: 'Invalid player' };
      if (this.selectedIds.has(id)) this.selectedIds.delete(id);
      else this.selectedIds.add(id);
      return { ok: true, eventMessage: `${this.playerNames[playerId]} updated the auction pool.` };
    }
    if (action.type === 'start_auction') {
      if (playerId !== this.hostId) return { ok: false, error: 'Only host can start the auction' };
      const needed = this.playerIds.length * this.squadSize;
      if (this.selectedIds.size < needed) {
        for (const p of PLAYER_POOL) {
          if (this.selectedIds.size >= needed) break;
          this.selectedIds.add(p.id);
        }
      }
      this.auctionQueue = [...this.selectedIds].map(getPlayerById).filter(Boolean);
      this.auctionIndex = 0;
      this.phase = 'auction';
      this._resetLot();
      return { ok: true, eventMessage: `Auction started with ${this.auctionQueue.length} players!` };
    }
    return { ok: false, error: 'Invalid draft action' };
  }

  _handleAuction(playerId, action) {
    const lot = this.auctionQueue[this.auctionIndex];
    if (!lot) return this._finishAuction();

    if (action.type === 'bid') {
      const team = this.teams[playerId];
      if (team.squad.length >= this.squadSize) return { ok: false, error: 'Your squad is full' };
      const inc = Number(action.increment || 0.5);
      const nextBid = this.currentBid === 0 ? lot.basePrice : roundHalf(this.currentBid + inc);
      const reserveNeeded = Math.max(0, (this.squadSize - team.squad.length - 1) * 0.5);
      if (nextBid > team.purse - reserveNeeded) {
        return { ok: false, error: `Insufficient purse (must reserve ₹${reserveNeeded} Cr for remaining slots)` };
      }
      this.currentBid = nextBid;
      this.highestBidderId = playerId;
      this.passedBidders.delete(playerId);
      return { ok: true, eventMessage: `${team.name} bid ₹${nextBid} Cr for ${lot.name}!` };
    }

    if (action.type === 'pass') {
      this.passedBidders.add(playerId);
      return { ok: true, eventMessage: `${this.teams[playerId].name} passed on ${lot.name}.` };
    }

    if (action.type === 'step_ai_bid') {
      const aiIds = Array.isArray(action.aiIds) ? action.aiIds : [];
      const difficulty = action.difficulty || 'medium';
      for (let offset = 0; offset < aiIds.length; offset++) {
        const idx = (this.aiBidCursor + offset) % aiIds.length;
        const aiId = aiIds[idx];
        if (this.highestBidderId === aiId || this.passedBidders.has(aiId)) continue;
        const team = this.teams[aiId];
        if (!team) continue;
        const slotsLeft = this.squadSize - team.squad.length;
        if (slotsLeft <= 0) continue;
        const res = chooseAuctionAiBid(lot, this.currentBid, team.purse, slotsLeft, difficulty, team.squad);
        if (res.wantBid) {
          this.currentBid = res.amount;
          this.highestBidderId = aiId;
          this.aiBidCursor = (idx + 1) % aiIds.length;
          return { ok: true, eventMessage: `${team.name} bid ₹${res.amount} Cr for ${lot.name}!` };
        }
      }
      return { ok: true, eventMessage: '' };
    }

    if (action.type === 'resolve_lot') {
      // Let AI bots compete if human is playing vs AI (called by LocalTransport or host)
      if (Array.isArray(action.aiIds)) {
        this._runAiBiddingForLot(lot, action.aiIds, action.difficulty || 'medium');
      }
      let msg;
      if (this.highestBidderId) {
        const buyer = this.teams[this.highestBidderId];
        buyer.purse = roundHalf(buyer.purse - this.currentBid);
        buyer.squad.push({ ...lot, boughtPrice: this.currentBid });
        msg = `SOLD! ${lot.name} goes to ${buyer.name} for ₹${this.currentBid} Cr!`;
      } else {
        msg = `${lot.name} went UNSOLD.`;
      }
      this.auctionIndex++;
      const allFull = this.playerIds.every((pid) => this.teams[pid].squad.length >= this.squadSize);
      if (allFull || this.auctionIndex >= this.auctionQueue.length) {
        return this._finishAuction(msg);
      }
      this._resetLot();
      return { ok: true, eventMessage: msg };
    }

    if (action.type === 'sim_auction') {
      if (playerId !== this.hostId) return { ok: false, error: 'Only host can simulate the rest of the auction' };
      while (this.auctionIndex < this.auctionQueue.length) {
        const curLot = this.auctionQueue[this.auctionIndex];
        this._runAiBiddingForLot(curLot, this.playerIds, action.difficulty || 'medium');
        if (this.highestBidderId) {
          const buyer = this.teams[this.highestBidderId];
          buyer.purse = roundHalf(buyer.purse - this.currentBid);
          buyer.squad.push({ ...curLot, boughtPrice: this.currentBid });
        }
        this.auctionIndex++;
        this._resetLot();
        if (this.playerIds.every((pid) => this.teams[pid].squad.length >= this.squadSize)) break;
      }
      return this._finishAuction('Simulated remaining auction!');
    }
    return { ok: false, error: 'Invalid auction action' };
  }

  _runAiBiddingForLot(lot, aiIds, difficulty) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const aiId of aiIds) {
        if (this.highestBidderId === aiId) continue;
        const team = this.teams[aiId];
        const slotsLeft = this.squadSize - team.squad.length;
        if (slotsLeft <= 0) continue;
        const res = chooseAuctionAiBid(lot, this.currentBid, team.purse, slotsLeft, difficulty);
        if (res.wantBid) {
          this.currentBid = res.amount;
          this.highestBidderId = aiId;
          changed = true;
        }
      }
    }
  }

  _finishAuction(prefixMsg = '') {
    // Auto-fill any incomplete squads from remaining pool so every team can play
    const takenIds = new Set(Object.values(this.teams).flatMap((t) => t.squad.map((p) => p.id)));
    const leftovers = PLAYER_POOL.filter((p) => !takenIds.has(p.id));
    for (const pid of this.playerIds) {
      const team = this.teams[pid];
      while (team.squad.length < this.squadSize && leftovers.length > 0) {
        const p = leftovers.shift();
        team.squad.push({ ...p, boughtPrice: p.basePrice });
      }
    }
    this.leagueRounds = buildLeagueRounds(Object.values(this.teams));
    this.currentRoundIndex = 0;
    this.phase = 'league';
    const note = prefixMsg ? `${prefixMsg} ` : '';
    return { ok: true, eventMessage: `${note}Auction complete! League Stage Round 1 is live!` };
  }

  _handleMatchPhase(playerId, action) {
    const activeMatches = this.phase === 'league'
      ? (this.leagueRounds[this.currentRoundIndex]?.matches || [])
      : this.playoffMatches;

    if (action.type === 'step_ball' || action.type === 'step_over' || action.type === 'sim_match') {
      const match = activeMatches.find((m) => m.id === action.matchId);
      if (!match) return { ok: false, error: 'Match not found' };
      if (match.finished) return { ok: false, error: 'Match already finished' };
      if (action.type === 'step_ball') stepMatchBall(match, this.teams);
      else if (action.type === 'step_over') stepMatchOver(match, this.teams);
      else simulateFullMatch(match, this.teams);
      return { ok: true, eventMessage: match.commentary[0] || 'Ball bowled!' };
    }

    if (action.type === 'sim_round') {
      for (const m of activeMatches) simulateFullMatch(m, this.teams);
      return { ok: true, eventMessage: 'Simulated all parallel matches in this round!' };
    }

    if (action.type === 'advance_stage') {
      if (activeMatches.some((m) => !m.finished)) {
        return { ok: false, error: 'Finish all parallel matches in this round first' };
      }
      if (this.phase === 'league') {
        if (this.currentRoundIndex + 1 < this.leagueRounds.length) {
          this.currentRoundIndex++;
          return { ok: true, eventMessage: `${this.leagueRounds[this.currentRoundIndex].title} is now live!` };
        }
        return this._startPlayoffs();
      }
      return this._advancePlayoffs();
    }
    return { ok: false, error: 'Unknown match action' };
  }

  _startPlayoffs() {
    const standings = computeStandings(Object.values(this.teams), this.leagueRounds);
    this.phase = 'playoffs';
    if (standings.length >= 4) {
      this.playoffStage = 'q1_elim';
      const t1 = this.teams[standings[0].id];
      const t2 = this.teams[standings[1].id];
      const t3 = this.teams[standings[2].id];
      const t4 = this.teams[standings[3].id];
      this.playoffMatches = [
        createMatchState('Q1', 'Qualifier 1 (#1 vs #2)', t1, t2),
        createMatchState('ELIM', 'Eliminator (#3 vs #4)', t3, t4),
      ];
      return { ok: true, eventMessage: 'Playoffs: Qualifier 1 & Eliminator running in parallel!' };
    }
    this.playoffStage = 'final';
    const t1 = this.teams[standings[0].id];
    const t2 = this.teams[standings[1].id];
    this.playoffMatches = [createMatchState('FINAL', 'Grand Final (#1 vs #2)', t1, t2)];
    return { ok: true, eventMessage: 'Grand Final is live!' };
  }

  _advancePlayoffs() {
    if (this.playoffStage === 'q1_elim') {
      const q1 = this.playoffMatches[0];
      const elim = this.playoffMatches[1];
      this.q1WinnerId = q1.winnerId;
      this.q1LoserId = q1.winnerId === q1.teamAId ? q1.teamBId : q1.teamAId;
      this.elimWinnerId = elim.winnerId;
      this.playoffStage = 'q2';
      this.playoffMatches = [
        createMatchState('Q2', 'Qualifier 2', this.teams[this.q1LoserId], this.teams[this.elimWinnerId]),
      ];
      return { ok: true, eventMessage: 'Qualifier 2 is live!' };
    }
    if (this.playoffStage === 'q2') {
      const q2 = this.playoffMatches[0];
      this.playoffStage = 'final';
      this.playoffMatches = [
        createMatchState('FINAL', 'IPL Grand Final', this.teams[this.q1WinnerId], this.teams[q2.winnerId]),
      ];
      return { ok: true, eventMessage: 'Grand Final is live!' };
    }
    const fin = this.playoffMatches[0];
    this.phase = 'complete';
    this.gameOver = true;
    this.winnerId = fin.winnerId;
    return { ok: true, eventMessage: `🏆 ${this.teams[this.winnerId].name} are the Champions!` };
  }

  getStateForPlayer(playerId) {
    const activeMatches = this.phase === 'league'
      ? (this.leagueRounds[this.currentRoundIndex]?.matches || [])
      : this.playoffMatches;
    const roundTitle = this.phase === 'league'
      ? (this.leagueRounds[this.currentRoundIndex]?.title || 'League')
      : this.phase === 'playoffs' ? 'Playoffs' : this.phase.toUpperCase();

    return {
      gameId: 'cricket',
      phase: this.phase,
      hostId: this.hostId,
      purseCr: this.purseCr,
      squadSize: this.squadSize,
      selectedIds: [...this.selectedIds],
      teams: Object.values(this.teams),
      currentLot: this.phase === 'auction' ? this.auctionQueue[this.auctionIndex] : null,
      auctionProgress: `${Math.min(this.auctionIndex + 1, this.auctionQueue.length)}/${this.auctionQueue.length}`,
      currentBid: this.currentBid,
      highestBidderId: this.highestBidderId,
      roundTitle,
      activeMatches,
      standings: this.leagueRounds.length > 0 ? computeStandings(Object.values(this.teams), this.leagueRounds) : [],
      comments: this.comments,
      gameOver: this.gameOver,
      winnerId: this.winnerId,
      yourId: playerId,
      currentPlayerId: playerId,
    };
  }

  _resetLot() {
    this.currentBid = 0;
    this.highestBidderId = null;
    this.passedBidders.clear();
  }
}

function roundHalf(n) {
  return Math.round(n * 2) / 2;
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

