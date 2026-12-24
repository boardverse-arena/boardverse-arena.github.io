export const PLAYER_POOL = [
  { id: 'vk', name: 'Virat Kohli', role: 'BAT', bat: 95, bowl: 25, basePrice: 2.0, tag: 'Anchor' },
  { id: 'rs', name: 'Rohit Sharma', role: 'BAT', bat: 92, bowl: 28, basePrice: 2.0, tag: 'Opener' },
  { id: 'sky', name: 'Suryakumar Y.', role: 'BAT', bat: 94, bowl: 20, basePrice: 2.0, tag: '360°' },
  { id: 'jb', name: 'Jasprit Bumrah', role: 'BOWL', bat: 30, bowl: 97, basePrice: 2.0, tag: 'Death Pace' },
  { id: 'rk', name: 'Rashid Khan', role: 'ALL', bat: 70, bowl: 94, basePrice: 2.0, tag: 'Leg Spin' },
  { id: 'hp', name: 'Hardik Pandya', role: 'ALL', bat: 86, bowl: 82, basePrice: 2.0, tag: 'Finisher' },
  { id: 'kl', name: 'KL Rahul', role: 'WK', bat: 88, bowl: 15, basePrice: 1.5, tag: 'Keeper' },
  { id: 'rp', name: 'Rishabh Pant', role: 'WK', bat: 89, bowl: 15, basePrice: 1.5, tag: 'Explosive' },
  { id: 'sg', name: 'Shubman Gill', role: 'BAT', bat: 89, bowl: 20, basePrice: 1.5, tag: 'Opener' },
  { id: 'yj', name: 'Yashasvi Jaiswal', role: 'BAT', bat: 88, bowl: 25, basePrice: 1.5, tag: 'Powerplay' },
  { id: 'rj', name: 'Ravindra Jadeja', role: 'ALL', bat: 80, bowl: 86, basePrice: 1.5, tag: 'All-Round' },
  { id: 'ar', name: 'Andre Russell', role: 'ALL', bat: 88, bowl: 80, basePrice: 1.5, tag: 'Power' },
  { id: 'jb2', name: 'Jos Buttler', role: 'WK', bat: 91, bowl: 15, basePrice: 2.0, tag: 'Keeper' },
  { id: 'pc', name: 'Pat Cummins', role: 'BOWL', bat: 58, bowl: 90, basePrice: 1.5, tag: 'Captain Pace' },
  { id: 'ms', name: 'Mitchell Starc', role: 'BOWL', bat: 45, bowl: 91, basePrice: 1.5, tag: 'Left-Arm' },
  { id: 'tb', name: 'Trent Boult', role: 'BOWL', bat: 35, bowl: 90, basePrice: 1.5, tag: 'Swing' },
  { id: 'ss', name: 'Sanju Samson', role: 'WK', bat: 86, bowl: 15, basePrice: 1.0, tag: 'Keeper' },
  { id: 'si', name: 'Shreyas Iyer', role: 'BAT', bat: 85, bowl: 20, basePrice: 1.0, tag: 'Middle' },
  { id: 'rn', name: 'Rinku Singh', role: 'BAT', bat: 87, bowl: 20, basePrice: 1.0, tag: 'Finisher' },
  { id: 'ap', name: 'Axar Patel', role: 'ALL', bat: 76, bowl: 85, basePrice: 1.0, tag: 'Spin All' },
  { id: 'sn', name: 'Sunil Narine', role: 'ALL', bat: 78, bowl: 89, basePrice: 1.5, tag: 'Mystery Spin' },
  { id: 'yc', name: 'Yuzvendra Chahal', role: 'BOWL', bat: 22, bowl: 89, basePrice: 1.0, tag: 'Leg Spin' },
  { id: 'md', name: 'Mohd. Siraj', role: 'BOWL', bat: 25, bowl: 86, basePrice: 1.0, tag: 'New Ball' },
  { id: 'as', name: 'Arshdeep Singh', role: 'BOWL', bat: 25, bowl: 87, basePrice: 1.0, tag: 'Yorkers' },
  { id: 'gk', name: 'Glenn Maxwell', role: 'ALL', bat: 85, bowl: 74, basePrice: 1.0, tag: 'Big Show' },
  { id: 'nk', name: 'Heinrich Klaasen', role: 'WK', bat: 90, bowl: 15, basePrice: 1.5, tag: 'Spin Basher' },
  { id: 'ng', name: 'Noor Ahmad', role: 'BOWL', bat: 25, bowl: 85, basePrice: 0.5, tag: 'Wrist Spin' },
  { id: 'ab', name: 'Abhishek Sharma', role: 'ALL', bat: 84, bowl: 64, basePrice: 0.5, tag: 'Aggressive' },
  { id: 'tv', name: 'Tilak Varma', role: 'BAT', bat: 83, bowl: 30, basePrice: 0.5, tag: 'Left-Hand' },
  { id: 'hr', name: 'Harshit Rana', role: 'BOWL', bat: 35, bowl: 82, basePrice: 0.5, tag: 'Hit-the-Deck' },
  { id: 'jitesh', name: 'Jitesh Sharma', role: 'WK', bat: 81, bowl: 15, basePrice: 0.5, tag: 'Finisher WK' },
  { id: 'wd', name: 'Washington S.', role: 'ALL', bat: 74, bowl: 82, basePrice: 0.5, tag: 'Powerplay' },
];

export function getPlayerById(id) {
  return PLAYER_POOL.find((p) => p.id === id) || null;
}

