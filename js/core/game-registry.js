import { UnoRulesEngine } from '../games/uno/uno-rules.js';
import { chooseUnoAiMove } from '../games/uno/uno-ai.js';
import { UnoUI } from '../games/uno/uno-ui.js';
import { PokerRulesEngine } from '../games/poker/poker-rules.js';
import { choosePokerAiMove } from '../games/poker/poker-ai.js';
import { PokerUI } from '../games/poker/poker-ui.js';
import { ChessRulesEngine } from '../games/chess/chess-rules.js';
import { chooseChessAiMove } from '../games/chess/chess-ai.js';
import { ChessUI } from '../games/chess/chess-ui.js';
import { LudoRulesEngine } from '../games/ludo/ludo-rules.js';
import { chooseLudoAiMove } from '../games/ludo/ludo-ai.js';
import { LudoUI } from '../games/ludo/ludo-ui.js';
import { CricketAuctionEngine } from '../games/cricket/cricket-rules.js';
import { CricketUI } from '../games/cricket/cricket-ui.js';

const GAMES = {
  uno: {
    id: 'uno',
    name: 'UNO',
    description: 'Classic 108-card shedding game with Skip, Reverse, +2, Wild, +4, and UNO! callouts.',
    minPlayers: 2,
    maxPlayers: 4,
    bannerClass: 'banner-uno',
    bannerText: 'UNO',
    available: true,
    createEngine: () => new UnoRulesEngine(),
    createUI: (container, transport) => new UnoUI(container, transport),
    chooseAiMove: (state, difficulty) => chooseUnoAiMove(state.hand, state.topCard, state.activeColor, difficulty),
    onBeforeAiMove: (engine, playerId, state) => {
      if (state.hand.length === 2) {
        engine.handleAction(playerId, { type: 'call_uno' });
      }
    },
  },
  poker: {
    id: 'poker',
    name: "Texas Hold'em Poker",
    description: 'No-Limit Texas Hold\'em with blinds, Fold/Check/Call/Raise, showdown evaluation, and chip stacks.',
    minPlayers: 2,
    maxPlayers: 6,
    bannerClass: 'banner-poker',
    bannerText: 'POKER',
    available: true,
    createEngine: () => new PokerRulesEngine(),
    createUI: (container, transport) => new PokerUI(container, transport),
    chooseAiMove: (state, difficulty) => choosePokerAiMove(state, difficulty),
  },
  chess: {
    id: 'chess',
    name: 'Chess',
    description: 'Classic 8x8 strategy with legal move highlights, castling, en passant, promotion, and AI.',
    minPlayers: 2,
    maxPlayers: 2,
    bannerClass: 'banner-chess',
    bannerText: '♔ CHESS',
    available: true,
    createEngine: () => new ChessRulesEngine(),
    createUI: (container, transport) => new ChessUI(container, transport),
    chooseAiMove: (state, difficulty) => chooseChessAiMove(state, difficulty),
  },
  ludo: {
    id: 'ludo',
    name: 'Ludo',
    description: 'Classic 4-color dice race with safe star squares, captures, bonus rolls, and smart AI.',
    minPlayers: 2,
    maxPlayers: 4,
    bannerClass: 'banner-ludo',
    bannerText: '🎲 LUDO',
    available: true,
    createEngine: () => new LudoRulesEngine(),
    createUI: (container, transport) => new LudoUI(container, transport),
    chooseAiMove: (state, difficulty) => chooseLudoAiMove(state, difficulty),
  },
  cricket: {
    id: 'cricket',
    name: 'IPL Cricket Auction',
    description: 'Draft players, bid in a live IPL auction, and battle in parallel T20 league & playoff matches.',
    minPlayers: 2,
    maxPlayers: 6,
    bannerClass: 'banner-cricket',
    bannerText: '🏏 IPL',
    available: true,
    createEngine: () => new CricketAuctionEngine(),
    createUI: (container, transport) => new CricketUI(container, transport),
    chooseAiMove: () => ({ type: 'pass' }),
  },
};

export function listGames() {
  return Object.values(GAMES);
}

export function getGame(gameId) {
  return GAMES[gameId] || null;
}

