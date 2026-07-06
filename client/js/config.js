/* Configuration globale du jeu */
window.VIPRA = {};

VIPRA.CONFIG = {
  // URL de l'API. Résolution automatique :
  // - window.VIPRA_API_BASE défini avant ce script => priorité absolue
  // - front servi par l'API elle-même (port 3001 ou prod même origine) => ''
  // - dev local (front statique sur un autre port) => http://localhost:3001
  API_BASE: (function () {
    if (window.VIPRA_API_BASE !== undefined) return window.VIPRA_API_BASE;
    if (location.port === '3001') return '';
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
      return 'http://localhost:3001';
    return ''; // production : l'API sert aussi le front (même origine)
  })(),

  COLS: 17,
  ROWS: 24,
  START_LENGTH: 3,
  POINTS_PER_FOOD: 10,

  // Courbe de vitesse : intervalle (ms) entre deux cases.
  // interval = MIN + (base - MIN) * exp(-nourritures/28) => décroissance douce, sans palier brutal.
  MIN_INTERVAL: 80,
  SPEEDS: { slow: 200, normal: 165, fast: 135 },

  SWIPE_THRESHOLD: 24, // px avant qu'un swipe soit reconnu (anti faux-positifs)

  SKINS: [
    { id: 'sunset', name: 'Sunset', head: '#ff6b9d', tail: '#7c4dff' },
    { id: 'lagoon', name: 'Lagoon', head: '#3be1c5', tail: '#2d7bf6' },
    { id: 'ember',  name: 'Ember',  head: '#ffb454', tail: '#ff4e6a' }
  ],
  FOOD_COLOR: '#ffd166'
};
