/* Modèle : interface métier au-dessus de la DAL */
const db = require('../db');

module.exports = {
  create(data) { return db.insertScore(data); },
  top(mode, limit) { return db.topScores(mode, limit); }
};
