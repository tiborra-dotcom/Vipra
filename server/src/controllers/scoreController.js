const model = require('../models/scoreModel');
const cfg = require('../config');

const PSEUDO_RE = /^[\p{L}\p{N} _\-.]{2,16}$/u;

/* Rate limiter naïf en mémoire (par IP) — suffisant pour un jeu hyper-casual,
   remplaçable par express-rate-limit + Redis si besoin d'échelle. */
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < cfg.RATE_LIMIT_WINDOW_MS);
  if (list.length >= cfg.RATE_LIMIT_MAX) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  return false;
}

exports.submit = (req, res) => {
  try {
    if (rateLimited(req.ip)) {
      return res.status(429).json({ error: 'Trop de requêtes, réessaie dans une minute.' });
    }

    const { pseudo, score, mode, durationMs } = req.body || {};

    if (typeof pseudo !== 'string' || !PSEUDO_RE.test(pseudo.trim())) {
      return res.status(400).json({ error: 'Pseudo invalide (2 à 16 caractères alphanumériques).' });
    }
    if (!cfg.MODES.includes(mode)) {
      return res.status(400).json({ error: 'Mode de jeu inconnu.' });
    }

    /* Anti-triche basique :
       - le score doit être un entier multiple de POINTS_PER_FOOD ;
       - borné par le maximum théorique de la grille ;
       - cohérent avec la durée de partie déclarée (temps mini par nourriture). */
    if (!Number.isInteger(score) || score <= 0 || score > cfg.MAX_SCORE ||
        score % cfg.POINTS_PER_FOOD !== 0) {
      return res.status(422).json({ error: 'Score incohérent, rejeté.' });
    }
    if (durationMs !== undefined && durationMs !== null) {
      if (!Number.isInteger(durationMs) || durationMs < 0 || durationMs > 6 * 3600 * 1000) {
        return res.status(422).json({ error: 'Durée de partie incohérente, rejetée.' });
      }
      const foods = score / cfg.POINTS_PER_FOOD;
      if (durationMs < foods * cfg.MIN_MS_PER_FOOD) {
        return res.status(422).json({ error: 'Score trop rapide pour être plausible, rejeté.' });
      }
    }

    const { id } = model.create({ pseudo: pseudo.trim(), score, mode, durationMs });
    return res.status(201).json({ ok: true, id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Erreur serveur.' });
  }
};

exports.leaderboard = (req, res) => {
  try {
    const mode = cfg.MODES.includes(req.query.mode) ? req.query.mode : 'classic';
    let limit = parseInt(req.query.limit || '20', 10);
    if (!Number.isInteger(limit) || limit < 1) limit = 20;
    limit = Math.min(limit, 50);
    return res.json(model.top(mode, limit));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Erreur serveur.' });
  }
};

exports.health = (req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
};
