import { config } from '../config.js';
import { insertScore, topScores } from '../models/scoreModel.js';

const { rules } = config;

// --- Rate limiting en mémoire (fenêtre glissante par IP) ---
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < rules.rateLimit.windowMs);
  if (list.length >= rules.rateLimit.max) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}
// Purge périodique pour éviter la croissance infinie.
setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of hits) {
    const alive = list.filter((t) => now - t < rules.rateLimit.windowMs);
    if (alive.length === 0) hits.delete(ip);
    else hits.set(ip, alive);
  }
}, 5 * 60_000).unref();

// --- Validation anti-triche ---
function validate({ pseudo, score, mode, durationMs }) {
  if (typeof pseudo !== 'string' || !rules.pseudoRegex.test(pseudo.trim())) {
    return { status: 400, error: 'Pseudo invalide (2-16 caractères, lettres/chiffres/_-)' };
  }
  if (!rules.modes.includes(mode)) {
    return { status: 400, error: `Mode inconnu (${rules.modes.join(', ')})` };
  }
  if (!Number.isInteger(score) || score < 0 || score % rules.pointsPerFood !== 0 || score > rules.maxScore) {
    return { status: 422, error: 'Score invalide' };
  }
  if (!Number.isInteger(durationMs) || durationMs < rules.minDurationMs || durationMs > rules.maxDurationMs) {
    return { status: 422, error: 'Durée de partie invalide' };
  }
  const foods = score / rules.pointsPerFood;
  if (foods > 0 && durationMs < foods * rules.minMsPerFood) {
    return { status: 422, error: 'Score incohérent avec la durée de partie' };
  }
  return null;
}

export function postScore(req, res) {
  if (rateLimited(req.ip)) {
    return res.status(429).json({ error: 'Trop de soumissions, réessaie dans une minute' });
  }
  const body = req.body || {};
  const invalid = validate(body);
  if (invalid) return res.status(invalid.status).json({ error: invalid.error });

  const id = insertScore({
    pseudo: body.pseudo.trim(),
    score: body.score,
    mode: body.mode,
    durationMs: body.durationMs,
  });
  res.status(201).json({ ok: true, id });
}

export function getLeaderboard(req, res) {
  const mode = rules.modes.includes(req.query.mode) ? req.query.mode : 'classic';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
  res.json({ mode, entries: topScores(mode, limit) });
}

export function getHealth(_req, res) {
  res.json({ status: 'ok', uptime: process.uptime() });
}
