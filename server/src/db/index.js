/* Couche d'accès aux données (DAL) — point d'entrée unique.
   Contrat à implémenter par chaque adaptateur :
     insertScore({ pseudo, score, mode, durationMs }) -> { id }
     topScores(mode, limit) -> [{ pseudo, score, mode, created_at }]
   Pour migrer vers PostgreSQL : créer src/db/pg.js respectant ce contrat
   (avec `pg` + Pool), puis DB_CLIENT=pg dans l'environnement.
   Rien d'autre à toucher : modèles et contrôleurs sont agnostiques. */
const { DB_CLIENT } = require('../config');

if (DB_CLIENT === 'sqlite') {
  module.exports = require('./sqlite');
} else {
  throw new Error(
    `DB_CLIENT "${DB_CLIENT}" non supporté. ` +
    `Implémentez src/db/${DB_CLIENT}.js avec le même contrat que src/db/sqlite.js.`
  );
}
