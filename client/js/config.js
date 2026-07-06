// Configuration globale du jeu (namespace unique, aucun build).
window.Vipra = window.Vipra || {};

Vipra.CONFIG = {
  GRID: { cols: 17, rows: 24 },
  POINTS_PER_FOOD: 10,
  INITIAL_LENGTH: 3,

  // Courbe de vitesse : intervalle = 80 + (base − 80) · e^(−nourritures/28)
  SPEED: {
    zen:    { base: 240 },
    normal: { base: 190 },
    fast:   { base: 150 },
    floor: 80,
    decay: 28,
  },

  SKINS: {
    indigo:  { head: '#6366f1', body: '#8b5cf6', label: 'Indigo' },
    coral:   { head: '#ff6b6b', body: '#f97316', label: 'Corail' },
    gold:    { head: '#fbbf24', body: '#f59e0b', label: 'Or' },
    rainbow: { rainbow: true,   label: 'Arc-en-ciel' },
  },

  // Skins déblocables selon le total de fruits mangés (cumulé, toutes parties).
  UNLOCKS: { indigo: 0, coral: 10, gold: 20, rainbow: 50 },

  // Fruits spéciaux : apparition aléatoire, durée de vie limitée.
  SPECIALS: {
    chance: 0.28,        // probabilité d'apparition après un fruit normal
    lifetimeMs: 7000,    // disparaît si pas mangé
    types: {
      gold: { symbol: '★', color: '#fbbf24', points: 30, foods: 3 },                    // gros bonus
      ice:  { symbol: '❄', color: '#60a5fa', mult: 1.45, effectMs: 5000 },              // ralentit
      bolt: { symbol: '⚡', color: '#f97316', mult: 0.65, effectMs: 5000, points: 20, foods: 2 }, // accélère mais rapporte
    },
  },

  // Mode Labyrinthe : des murs apparaissent au fil de la partie.
  MAZE: { wallsEvery: 4, wallsPerBatch: 3, maxWalls: 36, minDistFromHead: 3 },

  // Mode Duel : premier à N fruits, ou survivant si l'autre meurt.
  DUEL: { targetFoods: 15 },

  FOOD_COLOR: '#ff6b6b',
  MODES: ['classic', 'portal', 'maze', 'duel'],       // modes jouables
  ONLINE_MODES: ['classic', 'portal', 'maze'],        // modes avec classement mondial

  // URL de l'API auto-détectée :
  //  1. window.VIPRA_API_BASE si défini (front hébergé séparément / Capacitor)
  //  2. même origine si servi par Express
  //  3. localhost:3001 en dev front seul (npx serve client -p 3000)
  API_BASE: (function () {
    if (window.VIPRA_API_BASE) return window.VIPRA_API_BASE.replace(/\/$/, '');
    const { protocol, hostname, origin, port } = window.location;
    if (protocol === 'file:') return 'http://localhost:3001';
    if (port && port !== '3001' && (hostname === 'localhost' || hostname === '127.0.0.1')) {
      return 'http://localhost:3001';
    }
    return origin;
  })(),
};
