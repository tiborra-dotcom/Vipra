const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const cfg = require('./config');
const routes = require('./routes/scoreRoutes');

const app = express();
app.set('trust proxy', 1); // derrière Render/Railway/Nginx : IP réelle pour le rate limit

app.use(cors({
  origin: cfg.CORS_ORIGIN === '*' ? true : cfg.CORS_ORIGIN.split(',').map(s => s.trim())
}));
app.use(express.json({ limit: '10kb' }));

app.use('/api', routes);

/* Sert aussi le front (client/) : déploiement en un seul service.
   Si le dossier n'existe pas (API seule), on l'ignore. */
const clientDir = path.join(__dirname, '..', '..', 'client');
if (fs.existsSync(clientDir)) {
  app.use(express.static(clientDir));
}

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

module.exports = app;
