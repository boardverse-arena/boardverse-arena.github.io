const COLORS = ['red', 'yellow', 'green', 'blue'];

/**
 * Computes the next move for an AI player in UNO based on difficulty.
 */
export function chooseUnoAiMove(hand, topCard, activeColor, difficulty = 'medium') {
  const playable = [];
  hand.forEach((card, index) => {
    if (card.color === 'wild' || card.color === activeColor || card.value === topCard.value) {
      playable.push({ card, index });
    }
  });

  if (playable.length === 0) return { type: 'draw_card' };

  if (difficulty === 'easy') {
    const pick = playable[Math.floor(Math.random() * playable.length)];
    const move = { type: 'play_card', cardIndex: pick.index };
    if (pick.card.color === 'wild') move.chosenColor = COLORS[Math.floor(Math.random() * 4)];
    return move;
  }

  const nonWild = playable.filter((p) => p.card.color !== 'wild');
  const chosen = nonWild.length > 0
    ? nonWild.sort((a, b) => cardPriority(b.card, difficulty) - cardPriority(a.card, difficulty))[0]
    : playable[0];

  const move = { type: 'play_card', cardIndex: chosen.index };
  if (chosen.card.color === 'wild') move.chosenColor = pickBestColor(hand);
  return move;
}

function cardPriority(card, difficulty) {
  if (card.value === 'draw2') return difficulty === 'hard' ? 8 : 5;
  if (card.value === 'skip' || card.value === 'reverse') return difficulty === 'hard' ? 6 : 4;
  return 2;
}

function pickBestColor(hand) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) {
    if (counts[c.color] !== undefined) counts[c.color]++;
  }
  return COLORS.reduce((best, c) => (counts[c] > counts[best] ? c : best), 'red');
}
