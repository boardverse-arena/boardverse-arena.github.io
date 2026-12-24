const COLORS = ['red', 'yellow', 'green', 'blue'];

/**
 * Pure JS UNO rules engine matching the Java UnoGameEngine protocol.
 * Used for Local AI, Pass & Play, and WebRTC P2P Host mode.
 */
export class UnoRulesEngine {
  constructor() {
    this.playerIds = [];
    this.playerNames = {};
    this.hands = {};
    this.unoCalled = {};
    this.drawPile = [];
    this.discardPile = [];
    this.currentIndex = 0;
    this.direction = 1;
    this.activeColor = 'red';
    this.unoVulnerablePlayer = null;
    this.winnerId = null;
    this.gameOver = false;
  }

  init(playerIds, playerNames) {
    this.playerIds = [...playerIds];
    this.playerNames = { ...playerNames };
    this.hands = {};
    this.unoCalled = {};
    this.drawPile = this._buildDeck();
    this._shuffle(this.drawPile);
    this.discardPile = [];
    this.currentIndex = 0;
    this.direction = 1;
    this.unoVulnerablePlayer = null;
    this.winnerId = null;
    this.gameOver = false;

    for (const pid of this.playerIds) {
      this.hands[pid] = [];
      for (let i = 0; i < 7; i++) {
        this.hands[pid].push(this._drawOne());
      }
      this.unoCalled[pid] = false;
    }

    let starterIdx = this.drawPile.findIndex(
      (c) => c.color !== 'wild' && /^\d$/.test(c.value)
    );
    if (starterIdx === -1) starterIdx = 0;
    const [starter] = this.drawPile.splice(starterIdx, 1);
    this.discardPile.push(starter);
    this.activeColor = starter.color === 'wild' ? 'red' : starter.color;
  }

  handleAction(playerId, action) {
    if (this.gameOver) {
      return { ok: false, error: 'Game is already over' };
    }
    switch (action.type) {
      case 'play_card':
        return this._playCard(playerId, action.cardIndex, action.chosenColor);
      case 'draw_card':
        return this._drawCard(playerId);
      case 'call_uno':
        return this._callUno(playerId);
      case 'catch_uno':
        return this._catchUno(playerId);
      default:
        return { ok: false, error: `Unknown action: ${action.type}` };
    }
  }

  isPlayable(card, topCard = this.discardPile[this.discardPile.length - 1]) {
    return (
      card.color === 'wild' ||
      card.color === this.activeColor ||
      card.value === topCard.value
    );
  }

  getStateForPlayer(playerId) {
    const topCard = this.discardPile[this.discardPile.length - 1];
    const currentPlayerId = this.playerIds[this.currentIndex];
    return {
      gameId: 'uno',
      players: this.playerIds.map((pid) => ({
        id: pid,
        name: this.playerNames[pid],
        cardCount: this.hands[pid].length,
        unoCalled: Boolean(this.unoCalled[pid]),
        isCurrent: pid === currentPlayerId,
      })),
      hand: (this.hands[playerId] || []).map((c) => ({ ...c })),
      topCard: { ...topCard },
      activeColor: this.activeColor,
      direction: this.direction,
      currentPlayerId,
      drawPileCount: this.drawPile.length,
      unoVulnerablePlayer: this.unoVulnerablePlayer,
      gameOver: this.gameOver,
      winnerId: this.winnerId,
    };
  }

  _playCard(playerId, cardIndex, chosenColor) {
    if (this.playerIds[this.currentIndex] !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }
    const hand = this.hands[playerId];
    if (cardIndex < 0 || cardIndex >= hand.length) {
      return { ok: false, error: 'Invalid card index' };
    }
    const card = hand[cardIndex];
    const top = this.discardPile[this.discardPile.length - 1];
    if (!this.isPlayable(card, top)) {
      return { ok: false, error: 'Card is not playable' };
    }

    let nextColor = card.color;
    if (card.color === 'wild') {
      const c = String(chosenColor || '').toLowerCase();
      if (!COLORS.includes(c)) {
        return { ok: false, error: 'Choose a valid color' };
      }
      nextColor = c;
    }

    hand.splice(cardIndex, 1);
    this.discardPile.push(card);
    this.activeColor = nextColor;
    this.unoVulnerablePlayer = null;

    const name = this.playerNames[playerId];
    if (hand.length === 0) {
      this.winnerId = playerId;
      this.gameOver = true;
      return { ok: true, eventMessage: `${name} played ${this._fmt(card)} and WON!` };
    }

    if (hand.length === 1 && !this.unoCalled[playerId]) {
      this.unoVulnerablePlayer = playerId;
    } else if (hand.length > 1) {
      this.unoCalled[playerId] = false;
    }

    let eventMessage = `${name} played ${this._fmt(card)}.`;
    if (card.value === 'skip') {
      const skippedId = this.playerIds[this._nextIndex(1)];
      this.currentIndex = this._nextIndex(2);
      eventMessage = `${name} played Skip — ${this.playerNames[skippedId]} is skipped!`;
    } else if (card.value === 'reverse') {
      if (this.playerIds.length === 2) {
        this.currentIndex = this._nextIndex(2);
        eventMessage = `${name} played Reverse (acts as Skip in 2-player)!`;
      } else {
        this.direction = -this.direction;
        this.currentIndex = this._nextIndex(1);
        eventMessage = `${name} reversed direction!`;
      }
    } else if (card.value === 'draw2') {
      const victimId = this.playerIds[this._nextIndex(1)];
      this._giveCards(victimId, 2);
      this.currentIndex = this._nextIndex(2);
      eventMessage = `${name} played +2! ${this.playerNames[victimId]} draws 2.`;
    } else if (card.value === 'wild4') {
      const victimId = this.playerIds[this._nextIndex(1)];
      this._giveCards(victimId, 4);
      this.currentIndex = this._nextIndex(2);
      eventMessage = `${name} played Wild +4 (${this.activeColor})! ${this.playerNames[victimId]} draws 4.`;
    } else if (card.value === 'wild') {
      this.currentIndex = this._nextIndex(1);
      eventMessage = `${name} played Wild and chose ${this.activeColor}.`;
    } else {
      this.currentIndex = this._nextIndex(1);
    }

    return { ok: true, eventMessage };
  }

  _drawCard(playerId) {
    if (this.playerIds[this.currentIndex] !== playerId) {
      return { ok: false, error: 'Not your turn' };
    }
    this.unoVulnerablePlayer = null;
    this.hands[playerId].push(this._drawOne());
    this.unoCalled[playerId] = false;
    this.currentIndex = this._nextIndex(1);
    return { ok: true, eventMessage: `${this.playerNames[playerId]} drew a card.` };
  }

  _callUno(playerId) {
    const hand = this.hands[playerId];
    if (!hand || hand.length > 2) {
      return { ok: false, error: 'You can only call UNO with 1 or 2 cards' };
    }
    this.unoCalled[playerId] = true;
    if (this.unoVulnerablePlayer === playerId) {
      this.unoVulnerablePlayer = null;
    }
    return { ok: true, eventMessage: `${this.playerNames[playerId]} shouted UNO!` };
  }

  _catchUno(playerId) {
    if (!this.unoVulnerablePlayer || this.unoVulnerablePlayer === playerId) {
      return { ok: false, error: 'Nobody forgot to call UNO' };
    }
    const caughtId = this.unoVulnerablePlayer;
    this.unoVulnerablePlayer = null;
    this._giveCards(caughtId, 2);
    return {
      ok: true,
      eventMessage: `${this.playerNames[playerId]} caught ${this.playerNames[caughtId]}! +2 penalty cards.`,
    };
  }

  _nextIndex(steps) {
    const n = this.playerIds.length;
    return (((this.currentIndex + this.direction * steps) % n) + n) % n;
  }

  _giveCards(playerId, count) {
    for (let i = 0; i < count; i++) {
      this.hands[playerId].push(this._drawOne());
    }
    this.unoCalled[playerId] = false;
  }

  _drawOne() {
    if (this.drawPile.length === 0) {
      if (this.discardPile.length <= 1) {
        this.drawPile.push(...this._buildDeck());
      } else {
        const top = this.discardPile.pop();
        this.drawPile.push(...this.discardPile);
        this.discardPile = [top];
      }
      this._shuffle(this.drawPile);
    }
    return this.drawPile.pop();
  }

  _buildDeck() {
    const deck = [];
    for (const color of COLORS) {
      deck.push({ color, value: '0' });
      for (let n = 1; n <= 9; n++) {
        deck.push({ color, value: String(n) });
        deck.push({ color, value: String(n) });
      }
      for (let i = 0; i < 2; i++) {
        deck.push({ color, value: 'skip' });
        deck.push({ color, value: 'reverse' });
        deck.push({ color, value: 'draw2' });
      }
    }
    for (let i = 0; i < 4; i++) {
      deck.push({ color: 'wild', value: 'wild' });
      deck.push({ color: 'wild', value: 'wild4' });
    }
    return deck;
  }

  _shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  _fmt(card) {
    return card.color === 'wild' ? card.value.toUpperCase() : `${card.color} ${card.value}`;
  }
}

