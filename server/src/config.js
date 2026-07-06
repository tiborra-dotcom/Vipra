require('dotenv').config();
const path = require('path');

module.exports = {
  PORT: parseInt(process.env.PORT || '3001', 10),
  DB_PATH: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'vipra.sqlite'),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  DB_CLIENT: (process.env.DB_CLIENT || 'sqlite').toLowerCase(),

  /* Règles anti-triche (doivent refléter la logique du jeu) */
  MODES: ['classic', 'portal'],
  POINTS_PER_FOOD: 10,
  MAX_SCORE: 17 * 24 * 10,   // grille 17x24 : score max théorique absolu
  MIN_MS_PER_FOOD: 250,      // impossible de manger plus vite en moyenne

  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX: 10
};
