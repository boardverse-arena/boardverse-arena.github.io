import { evaluateBestHand } from './poker-eval.js';
import { calculatePotBreakdown, resolvePotsAtShowdown } from './poker-pots.js';

const SUITS = ['S', 'H', 'D', 'C'];
const STARTING_CHIPS = 1000;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;

/**
 * Texas Hold'em Poker rules engine matching the Boardverse GameEngine contract.
 */
export class PokerRulesEngine {
  constructor() {
    this.playerIds = [];
    this.playerNames = {};
    this.chips = {};
    this.dealerIndex = 0;
    this.resetMatchState();
  }

  resetMatchState() {
    this.deck = [];
    this.community = [];
    this.hands = {};
    this.bets = {};
    this.totalContributed = {};
    this.folded = {};
    this.allIn = {};
    this.lastActions = {};
    this.actedThisRound = new Set();
    this.pot = 0;
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
    this.street = 'preflop'; // preflop | flop | turn | river | showdown
    this.currentIndex = 0;
    this.sbIndex = 0;
    this.bbIndex = 0;
    this.winnerIds = [];
    this.winningHandName = '';
    this.handOver = false;
    this.gameOver = false;
    this.winnerId = null;
  }

  init(playerIds, playerNames) {
    this.playerIds = [...playerIds];
    this.playerNames = { ...playerNames };
    this.chips = {};
    for (const pid of this.playerIds) {
      this.chips[pid] = STARTING_CHIPS;
    }
    this.dealerIndex = 0;
    this.startNewHand();
  }

  startNewHand() {
    const activePlayers = this.playerIds.filter((pid) => this.chips[pid] > 0);
    if (activePlayers.length <= 1) {
      this.gameOver = true;
      this.handOver = true;
      this.winnerId = activePlayers[0] || this.playerIds[0];
      return;
    }

    this.resetMatchState();
    this.deck = buildDeck();
    shuffle(this.deck);

    for (const pid of this.playerIds) {
      const busted = this.chips[pid] <= 0;
      this.folded[pid] = busted;
      this.allIn[pid] = false;
      this.bets[pid] = 0;
      this.totalContributed[pid] = 0;
      this.lastActions[pid] = busted ? 'Out' : '';
      this.hands[pid] = busted ? [] : [this.deck.pop(), this.deck.pop()];
    }

    // Advance dealer to an active player
    this.dealerIndex = this._nextActiveFrom(this.dealerIndex, 0);
    const activeCount = activePlayers.length;

    if (activeCount === 2) {
      // Heads-up: dealer is Small Blind, other is Big Blind
      this.sbIndex = this.dealerIndex;
      this.bbIndex = this._nextActiveFrom(this.dealerIndex, 1);
    } else {
      this.sbIndex = this._nextActiveFrom(this.dealerIndex, 1);
      this.bbIndex = this._nextActiveFrom(this.sbIndex, 1);
    }

    this._postBlind(this.playerIds[this.sbIndex], SMALL_BLIND);
    this.lastActions[this.playerIds[this.sbIndex]] = `SB $${this.bets[this.playerIds[this.sbIndex]]}`;
    this._postBlind(this.playerIds[this.bbIndex], BIG_BLIND);
    this.lastActions[this.playerIds[this.bbIndex]] = `BB $${this.bets[this.playerIds[this.bbIndex]]}`;
    this.currentBet = Math.max(this.bets[this.playerIds[this.sbIndex]], this.bets[this.playerIds[this.bbIndex]]);
    this.minRaise = BIG_BLIND;

    this.currentIndex = this._nextActionableFrom(this.bbIndex);
    if (this.currentIndex === -1) {
      this._runOutToShowdown();
    }
  }

  handleAction(playerId, action) {
    if (action.type === 'next_hand') {
      if (!this.handOver || this.gameOver) {
        return { ok: false, error: 'Cannot deal next hand right now' };
      }
      this.dealerIndex = (this.dealerIndex + 1) % this.playerIds.length;
      this.startNewHand();
      return { ok: true, eventMessage: 'Dealt a new hand!' };
    }

    if (this.handOver || this.gameOver) {
      return { ok: false, error: 'Hand is already over' };
    }
    if (this.playerIds[this.currentIndex] !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }

    const name = this.playerNames[playerId];
    const toCall = Math.max(0, this.currentBet - this.bets[playerId]);
    let eventMessage = '';

    switch (action.type) {
      case 'fold': {
        this.folded[playerId] = true;
        this.lastActions[playerId] = 'Folded';
        this.actedThisRound.add(playerId);
        eventMessage = `${name} folded.`;
        break;
      }
      case 'check': {
        if (toCall > 0) {
          return { ok: false, error: `Cannot check — must call $${toCall} or fold` };
        }
        this.lastActions[playerId] = 'Checked';
        this.actedThisRound.add(playerId);
        eventMessage = `${name} checked.`;
        break;
      }
      case 'call': {
        const paid = Math.min(toCall, this.chips[playerId]);
        this._commitChips(playerId, paid);
        this.lastActions[playerId] = this.allIn[playerId] ? 'All-In' : `Called $${paid}`;
        this.actedThisRound.add(playerId);
        eventMessage = this.allIn[playerId]
          ? `${name} called $${paid} (All-In!).`
          : `${name} called $${paid}.`;
        break;
      }
      case 'raise': {
        const targetBet = Math.floor(Number(action.amount) || 0);
        const maxPossibleBet = this.bets[playerId] + this.chips[playerId];
        const minAllowed = Math.min(maxPossibleBet, this.currentBet + this.minRaise);
        if (targetBet < minAllowed && targetBet < maxPossibleBet) {
          return { ok: false, error: `Minimum raise is to $${minAllowed}` };
        }
        const finalBet = Math.min(targetBet, maxPossibleBet);
        const added = finalBet - this.bets[playerId];
        if (added <= 0) {
          return { ok: false, error: 'Raise must increase your bet' };
        }
        const raiseDiff = finalBet - this.currentBet;
        if (raiseDiff > this.minRaise) this.minRaise = raiseDiff;
        this._commitChips(playerId, added);
        if (finalBet > this.currentBet) {
          this.currentBet = finalBet;
          this.actedThisRound = new Set([playerId]);
        } else {
          this.actedThisRound.add(playerId);
        }
        this.lastActions[playerId] = this.allIn[playerId] ? `All-In $${finalBet}` : `Raised $${finalBet}`;
        eventMessage = this.allIn[playerId]
          ? `${name} went All-In ($${finalBet})!`
          : `${name} raised to $${finalBet}.`;
        break;
      }
      default:
        return { ok: false, error: `Unknown poker action: ${action.type}` };
    }

    // Check if only one non-folded player remains
    const remaining = this.playerIds.filter((pid) => !this.folded[pid]);
    if (remaining.length === 1) {
      const soleWinner = remaining[0];
      this.chips[soleWinner] += this.pot;
      this.winnerIds = [soleWinner];
      this.winningHandName = 'Opponents Folded';
      this.handOver = true;
      this.street = 'showdown';
      this._checkMatchWinner();
      return {
        ok: true,
        eventMessage: `${eventMessage} ${this.playerNames[soleWinner]} wins $${this.pot}!`,
      };
    }

    // Advance turn or street
    if (this._isBettingRoundComplete()) {
      const streetMsg = this._advanceStreet();
      return { ok: true, eventMessage: `${eventMessage} ${streetMsg}`.trim() };
    }

    this.currentIndex = this._nextActionableFrom(this.currentIndex);
    if (this.currentIndex === -1) {
      const streetMsg = this._advanceStreet();
      return { ok: true, eventMessage: `${eventMessage} ${streetMsg}`.trim() };
    }
    return { ok: true, eventMessage };
  }

  getStateForPlayer(playerId) {
    const currentPlayerId = this.handOver ? null : this.playerIds[this.currentIndex];
    const myHand = this.hands[playerId] || [];
    const evalMine = !this.folded[playerId] && myHand.length === 2
      ? evaluateBestHand([...myHand, ...this.community])
      : null;

    const myBet = this.bets[playerId] || 0;
    const myChips = this.chips[playerId] || 0;
    const toCall = Math.max(0, this.currentBet - myBet);
    const minRaiseTo = Math.min(myBet + myChips, this.currentBet + this.minRaise);

    const pots = calculatePotBreakdown(this.playerIds, this.totalContributed, this.folded);

    return {
      gameId: 'poker',
      street: this.street,
      pot: this.pot,
      sidePots: pots.map((p, idx) => ({
        label: idx === 0 ? 'Main Pot' : `Side Pot ${idx}`,
        amount: p.amount,
      })),
      currentBet: this.currentBet,
      toCall,
      minRaiseTo,
      maxBetTo: myBet + myChips,
      community: this.community.map((c) => ({ ...c })),
      hand: myHand.map((c) => ({ ...c })),
      handStrength: evalMine ? evalMine.name : '',
      currentPlayerId,
      dealerId: this.playerIds[this.dealerIndex],
      sbId: this.playerIds[this.sbIndex],
      bbId: this.playerIds[this.bbIndex],
      handOver: this.handOver,
      gameOver: this.gameOver,
      winnerId: this.winnerId,
      winnerIds: this.winnerIds,
      winningHandName: this.winningHandName,
      players: this.playerIds.map((pid) => ({
        id: pid,
        name: this.playerNames[pid],
        chips: this.chips[pid],
        bet: this.bets[pid],
        folded: this.folded[pid],
        allIn: this.allIn[pid],
        lastAction: this.lastActions[pid] || '',
        isCurrent: pid === currentPlayerId,
        isDealer: pid === this.playerIds[this.dealerIndex],
        isSB: pid === this.playerIds[this.sbIndex],
        isBB: pid === this.playerIds[this.bbIndex],
        isWinner: this.winnerIds.includes(pid),
        revealedHand: this.handOver && !this.folded[pid] ? this.hands[pid] : null,
      })),
    };
  }

  _postBlind(pid, amount) {
    const paid = Math.min(amount, this.chips[pid]);
    this._commitChips(pid, paid);
  }

  _commitChips(pid, amount) {
    this.chips[pid] -= amount;
    this.bets[pid] += amount;
    this.totalContributed[pid] += amount;
    this.pot += amount;
    if (this.chips[pid] === 0) {
      this.allIn[pid] = true;
    }
  }

  _isBettingRoundComplete() {
    for (const pid of this.playerIds) {
      if (this.folded[pid] || this.allIn[pid]) continue;
      if (!this.actedThisRound.has(pid) || this.bets[pid] !== this.currentBet) {
        return false;
      }
    }
    return true;
  }

  _advanceStreet() {
    for (const pid of this.playerIds) {
      this.bets[pid] = 0;
    }
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
    this.actedThisRound.clear();

    if (this.street === 'preflop') {
      this.street = 'flop';
      this.community.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
    } else if (this.street === 'flop') {
      this.street = 'turn';
      this.community.push(this.deck.pop());
    } else if (this.street === 'turn') {
      this.street = 'river';
      this.community.push(this.deck.pop());
    } else {
      return this._resolveShowdown();
    }

    const actionable = this.playerIds.filter((pid) => !this.folded[pid] && !this.allIn[pid]);
    if (actionable.length <= 1) {
      return this._runOutToShowdown();
    }
    this.currentIndex = this._nextActionableFrom(this.dealerIndex);
    return `Dealt ${this.street}.`;
  }

  _runOutToShowdown() {
    while (this.community.length < 5) {
      this.community.push(this.deck.pop());
    }
    return this._resolveShowdown();
  }

  _resolveShowdown() {
    this.street = 'showdown';
    this.handOver = true;
    const res = resolvePotsAtShowdown({
      playerIds: this.playerIds,
      totalContributed: this.totalContributed,
      folded: this.folded,
      hands: this.hands,
      community: this.community,
      chips: this.chips,
      playerNames: this.playerNames,
    });
    this.winnerIds = res.winnerIds;
    this.winningHandName = res.winningHandName;
    this._checkMatchWinner();
    return res.summaryText;
  }

  _checkMatchWinner() {
    const alive = this.playerIds.filter((pid) => this.chips[pid] > 0);
    if (alive.length <= 1) {
      this.gameOver = true;
      this.winnerId = alive[0] || this.winnerIds[0];
    }
  }

  _nextActiveFrom(start, steps) {
    const n = this.playerIds.length;
    let idx = start;
    let count = 0;
    for (let guard = 0; guard < n * 2; guard++) {
      if (!this.folded[this.playerIds[idx]]) {
        if (count === steps) return idx;
        count++;
      }
      idx = (idx + 1) % n;
    }
    return 0;
  }

  _nextActionableFrom(start) {
    const n = this.playerIds.length;
    for (let offset = 1; offset <= n; offset++) {
      const idx = (start + offset) % n;
      const pid = this.playerIds[idx];
      if (!this.folded[pid] && !this.allIn[pid]) {
        return idx;
      }
    }
    return -1;
  }
}

function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

