// Configuration serveur : environnement + règles anti-triche.

const GRID_COLS = 17;
const GRID_ROWS = 24;
const POINTS_PER_FOOD = 10;
const INITIAL_SNAKE_LENGTH = 3;

export const config = {
  port: Number(process.env.PORT) || 3001,
  dbPath: process.env.DB_PATH || './data/vipra.sqlite',
  dbClient: process.env.DB_CLIENT || 'sqlite',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  rules: {
    modes: ['classic', 'portal', 'maze'], // duel = local uniquement, jamais soumis
    pointsPerFood: POINTS_PER_FOOD,
    // Maximum théorique : grille remplie moins serpent initial, ×4 car les
    // fruits spéciaux (★ +30, ⚡ +20) rapportent sans agrandir le serpent.
    maxScore: (GRID_COLS * GRID_ROWS - INITIAL_SNAKE_LENGTH) * POINTS_PER_FOOD * 4,
    // Un fruit ne peut pas être mangé en moins de ~200 ms (traversée minimale,
    // marge incluse pour les équivalents-fruits des spéciaux).
    minMsPerFood: 200,
    // Durée de partie plausible : bornes larges.
    minDurationMs: 1000,
    maxDurationMs: 4 * 60 * 60 * 1000,
    // Pseudo : 2 à 16 caractères, lettres/chiffres/accents/underscore/tiret.
    pseudoRegex: /^[\p{L}\p{N}_-]{2,16}$/u,
    // Rate limiting : max de soumissions par IP par fenêtre glissante.
    rateLimit: { windowMs: 60_000, max: 10 },
  },
};
