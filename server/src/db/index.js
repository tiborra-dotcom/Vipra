// DAL : point d'entrée unique. Contrat attendu par les modèles :
//   insertScore({ pseudo, score, mode, durationMs }) → id
//   topScores(mode, limit) → [{ pseudo, score, mode, createdAt }]
// Migrer vers PostgreSQL = écrire ./pg.js avec le même contrat + DB_CLIENT=pg.

import { config } from '../config.js';

let adapter;
switch (config.dbClient) {
  case 'sqlite': {
    adapter = await import('./sqlite.js');
    break;
  }
  case 'pg': {
    adapter = await import('./pg.js'); // à écrire lors de la migration
    break;
  }
  default:
    throw new Error(`DB_CLIENT inconnu : ${config.dbClient}`);
}

export const db = adapter.createClient(config);
