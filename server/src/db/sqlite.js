// Adaptateur SQLite via node:sqlite (Node ≥ 22.13) : zéro dépendance, zéro compilation.

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createClient(config) {
  fs.mkdirSync(path.dirname(path.resolve(config.dbPath)), { recursive: true });

  const db = new DatabaseSync(config.dbPath);
  try {
    db.exec('PRAGMA journal_mode = WAL;'); // perfs ; indisponible sur certains FS réseau
  } catch { /* mode journal par défaut */ }
  db.exec(`
    CREATE TABLE IF NOT EXISTS scores (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      pseudo      TEXT    NOT NULL,
      score       INTEGER NOT NULL,
      mode        TEXT    NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_scores_mode_score ON scores (mode, score DESC);
  `);

  const insert = db.prepare(
    'INSERT INTO scores (pseudo, score, mode, duration_ms) VALUES (?, ?, ?, ?)'
  );
  // Meilleure entrée par pseudo (insensible à la casse), triée par score puis ancienneté.
  const top = db.prepare(`
    SELECT pseudo, MAX(score) AS score, mode, MIN(created_at) AS createdAt
    FROM scores
    WHERE mode = ?
    GROUP BY LOWER(pseudo)
    ORDER BY score DESC, createdAt ASC
    LIMIT ?
  `);

  return {
    insertScore({ pseudo, score, mode, durationMs }) {
      const { lastInsertRowid } = insert.run(pseudo, score, mode, durationMs);
      return Number(lastInsertRowid);
    },
    topScores(mode, limit) {
      return top.all(mode, limit);
    },
  };
}
