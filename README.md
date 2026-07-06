# Vipra 🐍

Un snake mobile moderne, nerveux et jouable en 30 secondes. Front-end HTML5 Canvas en PWA, back-end Node/Express + SQLite pour le leaderboard mondial.

## Choix techniques (et pourquoi ils simplifient le déploiement)

- **PWA plutôt que Capacitor** : installable sur l'écran d'accueil iOS/Android sans build natif, sans compte développeur, sans store — jouable et démontrable en quelques minutes. Le code reste 100 % compatible Capacitor si un passage aux stores devient nécessaire (voir plus bas).
- **Vanilla JS + Canvas** : zéro build, zéro dépendance front. Rendu optimisé 60 fps : fond pré-rendu offscreen, interpolation du déplacement (pas de saut de case), aucune allocation lourde dans la boucle.
- **Express + SQLite natif (`node:sqlite`)** : intégré à Node ≥ 22.13, donc **zéro dépendance native, rien à compiler** — `npm install` ne télécharge que express/cors/dotenv. Un seul fichier de données, aucune infra à provisionner. La couche d'accès aux données (`src/db/`) est isolée derrière un contrat : migrer vers PostgreSQL = écrire `src/db/pg.js` + `DB_CLIENT=pg`, rien d'autre à toucher.
- **Un seul service en production** : Express sert aussi le dossier `client/` en statique. Un déploiement Render gratuit suffit pour le jeu complet (front + API, même origine, pas de souci CORS).
- **Anti-triche côté serveur** : score entier multiple de 10, borné par le maximum théorique de la grille (17×24), cohérence score/durée de partie, rate limiting par IP.
- **Nom, palette (indigo/corail/violet/or), logo SVG et sons Web Audio 100 % originaux** : aucun asset protégé.

## Arborescence

```
vipra/
├── README.md
├── .gitignore
├── client/                      # Front-end PWA (aucun build requis)
│   ├── index.html               # Écrans : accueil, jeu, classement, réglages
│   ├── manifest.webmanifest
│   ├── sw.js                    # Service worker (cache shell, jamais l'API)
│   ├── css/style.css            # Thème sombre/clair via variables CSS
│   ├── icons/icon-192.png
│   ├── icons/icon-512.png
│   └── js/
│       ├── config.js            # Grille, vitesses, skins, URL API auto-détectée
│       ├── storage.js           # High scores + réglages (localStorage)
│       ├── audio.js             # Sons synthétiques Web Audio + vibrations
│       ├── api.js               # Client REST
│       ├── input.js             # Swipe (seuil anti faux-positifs), clavier
│       ├── game.js              # Logique grille + rendu Canvas interpolé
│       └── main.js              # Orchestration UI
└── server/                      # Back-end Node.js
    ├── package.json
    ├── server.js
    ├── .env.example
    └── src/
        ├── app.js               # Express + CORS + statique client/
        ├── config.js            # Env + règles anti-triche
        ├── routes/scoreRoutes.js
        ├── controllers/scoreController.js
        ├── models/scoreModel.js
        └── db/
            ├── index.js         # DAL : point d'entrée (swap sqlite/pg)
            └── sqlite.js        # Adaptateur SQLite (node:sqlite, zéro compilation)
```

## Lancement en local

Prérequis : Node.js ≥ 22.13 (24 LTS recommandé — `node:sqlite` intégré).

```bash
cd server
npm install
npm start        # http://localhost:3001
```

C'est tout : le serveur sert **le jeu ET l'API** sur le même port. Ouvre http://localhost:3001 (desktop : flèches/WASD/ZQSD, Espace = pause).

Pour tester sur ton téléphone dans le même réseau : `http://<IP-de-ton-mac>:3001`.

Front seul (optionnel, si tu veux le servir séparément) :

```bash
npx serve client -p 3000   # config.js pointera automatiquement vers localhost:3001
```

### Tester l'API

```bash
curl http://localhost:3001/api/health
curl -X POST http://localhost:3001/api/scores \
  -H "Content-Type: application/json" \
  -d '{"pseudo":"Tony","score":120,"mode":"classic","durationMs":45000}'
curl "http://localhost:3001/api/leaderboard?mode=classic&limit=20"
```

## Déploiement

### Option recommandée : Render (gratuit, un seul service)

1. Pousse le repo sur GitHub.
2. Sur [render.com](https://render.com) : **New → Web Service**, connecte le repo.
3. Réglages :
   - **Root Directory** : `server`
   - **Build Command** : `npm install`
   - **Start Command** : `npm start`
4. Variables d'environnement : `CORS_ORIGIN=*` (ou ton domaine), et pour persister la DB entre déploiements ajoute un **Disk** (1 Go gratuit) monté sur `/data` avec `DB_PATH=/data/vipra.sqlite`.
5. L'URL Render sert le jeu complet en HTTPS → la PWA est installable directement (Safari : Partager → « Sur l'écran d'accueil » ; Chrome Android : bannière d'installation).

> Render copie `client/` avec le repo ; `app.js` le sert automatiquement. Même origine = pas de configuration CORS ni d'URL d'API à changer.

Alternatives équivalentes : Railway, Fly.io, ou VPS avec `pm2 start server.js` derrière Nginx (`proxy_pass http://localhost:3001`).

### Front hébergé séparément (Netlify/Vercel/GitHub Pages)

1. Déploie `client/` en statique.
2. Dans `client/index.html`, avant `js/config.js`, ajoute :
   ```html
   <script>window.VIPRA_API_BASE = "https://ton-api.onrender.com";</script>
   ```
3. Sur le serveur : `CORS_ORIGIN=https://ton-front.netlify.app`.

### Passage à Capacitor (stores iOS/Android)

Le code web est prêt tel quel :

```bash
npm install -g @capacitor/cli
npx cap init Vipra com.tondomaine.vipra --web-dir=client
npx cap add android && npx cap add ios
npx cap sync
npx cap open android   # ou ios (Xcode)
```

Définis `window.VIPRA_API_BASE` (cf. ci-dessus) vers ton API de production avant le build.

## Variables d'environnement (serveur)

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3001` | Port d'écoute |
| `DB_PATH` | `./data/vipra.sqlite` | Fichier SQLite (mettre sur un disque persistant en prod) |
| `CORS_ORIGIN` | `*` | Origines autorisées (liste séparée par virgules) |
| `DB_CLIENT` | `sqlite` | Adaptateur DB (`pg` après avoir écrit `src/db/pg.js`) |

## API

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/scores` | `{ pseudo, score, mode, durationMs }` → `201 { ok, id }`. Rejette pseudo invalide (400), mode inconnu (400), score/durée incohérents (422), spam (429). |
| `GET` | `/api/leaderboard?mode=classic&limit=20` | Top scores (une entrée par pseudo, max 50). Modes : `classic`, `portal`, `maze` (le duel est local, jamais soumis). |
| `GET` | `/api/health` | `{ status: "ok", uptime }` |

## Gameplay & implémentation

- **Anti demi-tour** : les directions passent par une file (max 2) ; une direction opposée à la dernière en attente est **ignorée** (jamais mortelle), tout en permettant les virages serrés type « double virage en un tick ».
- **Courbe de vitesse** : `intervalle = 80 + (base − 80) · e^(−nourritures/28)` — accélération continue et douce, sans palier.
- **Modes** : Classic (murs mortels), Portails (wrap sur les bords, rendu sans glitch au passage), Labyrinthe (des murs apparaissent tous les 4 fruits), Duel 2 joueurs sur le même écran (J1 = ZQSD/WASD, J2 = flèches ; premier à 15 fruits ou survivant ; toucher l'autre serpent = mort ; mode local, jamais soumis au classement).
- **Fruits spéciaux** : ★ or (+30 pts), ❄ glace (ralentit 5 s), ⚡ éclair (accélère 5 s mais +20 pts) — apparition aléatoire, durée de vie 7 s.
- **Skins déblocables** : Corail à 10 fruits cumulés, Or à 20, Arc-en-ciel à 50 (compteur persistant en localStorage).
- **Effets** : tremblement d'écran à la mort, flash doré au nouveau record.
- **Feedback** : vibrations (Web Vibration API), sons synthétiques Web Audio (aucun fichier audio), particules et pulsation de la nourriture, clignotement + fondu à la mort.
- **Persistance locale** : meilleur score par mode, réglages, pseudo, fruits cumulés (localStorage).
- **Réglages** : sons, vibrations, thème clair/sombre, vitesse initiale (Zen/Normale/Rapide), 4 skins de serpent.
