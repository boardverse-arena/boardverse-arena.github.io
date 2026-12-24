const CACHE_NAME = 'boardverse-v17';
const ASSETS = [
  './',
  './index.html',
  './css/base.css',
  './css/uno.css',
  './css/poker.css',
  './css/chess.css',
  './css/ludo.css',
  './css/cricket.css',
  './manifest.json',
  './js/core/app.js',
  './js/core/sound.js',
  './js/core/game-registry.js',
  './js/core/transport.js',
  './js/core/transports/local-transport.js',
  './js/core/transports/ws-transport.js',
  './js/core/transports/peer-transport.js',
  './js/games/uno/uno-rules.js',
  './js/games/uno/uno-ai.js',
  './js/games/uno/uno-ui.js',
  './js/games/poker/poker-eval.js',
  './js/games/poker/poker-pots.js',
  './js/games/poker/poker-coach.js',
  './js/games/poker/poker-rules.js',
  './js/games/poker/poker-ai.js',
  './js/games/poker/poker-views.js',
  './js/games/poker/poker-ui.js',
  './js/games/chess/chess-rules.js',
  './js/games/chess/chess-ai.js',
  './js/games/chess/chess-ui.js',
  './js/games/ludo/ludo-rules.js',
  './js/games/ludo/ludo-ai.js',
  './js/games/ludo/ludo-ui.js',
  './js/games/cricket/cricket-pool.js',
  './js/games/cricket/cricket-sim.js',
  './js/games/cricket/cricket-tournament.js',
  './js/games/cricket/cricket-rules.js',
  './js/games/cricket/cricket-views.js',
  './js/games/cricket/cricket-ui.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

