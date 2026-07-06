/* Adaptateur SQLite basé sur node:sqlite (intégré à Node ≥ 22.13, stable en 24 LTS).
   Zéro dépendance native : rien à compiler, déploiement identique partout. */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { DB_PATH } = require('../config');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo TEXT NOT NULL,
    score INTEGER NOT NULL,
    mode TEXT NOT NULL,
    duration_ms INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_scores_mode_score ON scores (mode, score DESC);
`);

const insertStmt = db.prepare(
  'INSERT INTO scores (pseudo, score, mode, duration_ms) VALUES (?, ?, ?, ?)'
);
/* Une seule entrée (la meilleure) par pseudo dans le classement */
const topStmt = db.prepare(`
  SELECT pseudo, MAX(score) AS score, mode, created_at
  FROM scores
  WHERE mode = ?
  GROUP BY pseudo
  ORDER BY score DESC
  LIMIT ?
`);

module.exports = {
  insertScore({ pseudo, score, mode, durationMs }) {
    const r = insertStmt.run(pseudo, score, mode, durationMs ?? null);
    return { id: Number(r.lastInsertRowid) };
  },
  topScores(mode, limit) {
    return topStmt.all(mode, limit).map(r => ({
      pseudo: r.pseudo, score: r.score, mode: r.mode, created_at: r.created_at
    }));
  }
};
