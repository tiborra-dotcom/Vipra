import { db } from '../db/index.js';

export function insertScore({ pseudo, score, mode, durationMs }) {
  return db.insertScore({ pseudo, score, mode, durationMs });
}

// Top scores : une seule entrée (la meilleure) par pseudo.
export function topScores(mode, limit) {
  return db.topScores(mode, limit);
}
