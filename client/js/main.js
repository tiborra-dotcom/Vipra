// Orchestration UI : écrans, réglages, classement, cycle de jeu.
(function () {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const store = Vipra.storage;
  const C = Vipra.CONFIG;

  const MODE_LABELS = { classic: 'Classic', portal: 'Portails', maze: 'Labyrinthe', duel: 'Duel 2J' };

  // --- Navigation entre écrans ---
  const screens = ['home', 'game', 'leaderboard', 'settings'];
  function show(name) {
    screens.forEach((s) => $(`#screen-${s}`).classList.toggle('active', s === name));
  }

  // --- Thème ---
  function applyTheme() {
    document.documentElement.dataset.theme = store.settings.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = store.settings.theme === 'light' ? '#f2f2fb' : '#12122b';
  }
  applyTheme();

  // --- Jeu ---
  const canvas = $('#game-canvas');
  const wrap = canvas.parentElement;
  const game = Vipra.Game.create(canvas);
  Vipra.input.attach(canvas);
  window.addEventListener('resize', () => game.resize());

  let currentMode = store.settings.mode;
  if (!C.MODES.includes(currentMode)) currentMode = 'classic';

  // Duel : J1 = ZQSD/WASD + swipe, J2 = flèches. Solo : tout contrôle J1.
  Vipra.input.onDirection = (dir, source) => {
    if (currentMode === 'duel' && source === 'arrows') game.queueDirection(1, dir);
    else game.queueDirection(0, dir);
  };
  Vipra.input.onPause = () => togglePause();

  const overlay = $('#overlay');
  const overlayTitle = $('#overlay-title');
  const overlaySub = $('#overlay-sub');
  const submitStatus = $('#submit-status');
  const submitBox = $('#overlay-submit');
  const btnResume = $('#btn-resume');
  const btnReplay = $('#btn-replay');

  function hudBest() {
    $('#hud-best').textContent = currentMode === 'duel'
      ? `Premier à ${C.DUEL.targetFoods} 🍒`
      : `Best ${store.best(currentMode)}`;
  }

  function startGame() {
    Vipra.audio.unlock();
    show('game');
    overlay.classList.add('hidden');
    $('#hud-score').textContent = currentMode === 'duel' ? '0 — 0' : '0';
    hudBest();
    game.start(currentMode);
  }

  function togglePause() {
    if (!game.running) return;
    if (game.paused) {
      overlay.classList.add('hidden');
      game.resume();
    } else {
      game.pause();
      overlayTitle.textContent = 'Pause';
      overlaySub.textContent = '';
      submitBox.classList.add('hidden');
      btnResume.classList.remove('hidden');
      btnReplay.classList.add('hidden');
      overlay.classList.remove('hidden');
    }
  }

  game.onScore = (data) => {
    $('#hud-score').textContent = data.duel
      ? `${data.foods[0]} — ${data.foods[1]}`
      : String(data.score);
  };

  // Tremblement d'écran à chaque mort.
  game.onDeath = () => {
    wrap.classList.remove('shake');
    void wrap.offsetWidth; // relance l'animation
    wrap.classList.add('shake');
    setTimeout(() => wrap.classList.remove('shake'), 450);
  };

  function flashGold() {
    wrap.classList.remove('flash-gold');
    void wrap.offsetWidth;
    wrap.classList.add('flash-gold');
    setTimeout(() => wrap.classList.remove('flash-gold'), 850);
  }

  game.onGameOver = async (result) => {
    // Progression des skins (fruits cumulés).
    const newSkins = store.addFoods(result.foodsEq || 0);
    const unlockMsg = newSkins.length
      ? `🎉 Skin ${newSkins.map((s) => C.SKINS[s].label).join(' + ')} débloqué !`
      : '';

    btnResume.classList.add('hidden');
    btnReplay.classList.remove('hidden');
    submitBox.classList.remove('hidden');
    overlay.classList.remove('hidden');

    if (result.duel) {
      // --- Fin de duel ---
      if (result.winner === null) {
        overlayTitle.textContent = 'Égalité !';
      } else {
        overlayTitle.textContent = `Joueur ${result.winner + 1} gagne 🏆`;
      }
      overlaySub.textContent = `Fruits : ${result.foods[0]} — ${result.foods[1]}`;
      submitStatus.textContent = unlockMsg;
      return;
    }

    // --- Fin solo ---
    const { score, mode, durationMs } = result;
    const isRecord = store.submitBest(mode, score);
    if (isRecord && score > 0) {
      Vipra.audio.record();
      flashGold();
    }

    overlayTitle.textContent = isRecord && score > 0 ? 'Nouveau record !' : 'Perdu !';
    overlaySub.textContent = `Score : ${score} — Best : ${store.best(mode)}`;
    hudBest();

    const parts = unlockMsg ? [unlockMsg] : [];
    if (score > 0 && store.pseudo) {
      submitStatus.textContent = [...parts, 'Envoi du score…'].join(' ');
      try {
        await Vipra.api.submitScore({ pseudo: store.pseudo, score, mode, durationMs });
        submitStatus.textContent = [...parts, 'Score enregistré au classement mondial ✓'].join(' ');
      } catch (err) {
        submitStatus.textContent = [...parts, err.status === 429
          ? 'Trop de parties d’un coup — score local gardé.'
          : 'Hors-ligne : score gardé en local.'].join(' ');
      }
    } else if (score > 0) {
      submitStatus.textContent = [...parts, 'Ajoute un pseudo sur l’accueil pour le classement mondial.'].join(' ');
    } else {
      submitStatus.textContent = unlockMsg;
    }
  };

  // --- Accueil ---
  const pseudoInput = $('#pseudo-input');
  pseudoInput.value = store.pseudo;
  pseudoInput.addEventListener('input', () => { store.pseudo = pseudoInput.value.trim(); });

  function refreshHomeBest() {
    if (currentMode === 'duel') {
      $('#home-best').textContent = `Total fruits mangés : ${store.totalFoods}`;
      return;
    }
    const best = store.best(currentMode);
    $('#home-best').textContent = best > 0 ? `Meilleur score (${MODE_LABELS[currentMode]}) : ${best}` : '';
  }

  $$('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === currentMode);
    btn.setAttribute('aria-checked', String(btn.dataset.mode === currentMode));
    btn.addEventListener('click', () => {
      currentMode = btn.dataset.mode;
      store.setSetting('mode', currentMode);
      $$('.mode-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-checked', String(b === btn));
      });
      refreshHomeBest();
      Vipra.audio.ui();
    });
  });
  refreshHomeBest();

  $('#btn-play').addEventListener('click', startGame);
  $('#btn-pause').addEventListener('click', togglePause);
  $('#btn-resume').addEventListener('click', togglePause);
  $('#btn-replay').addEventListener('click', startGame);
  $('#btn-quit').addEventListener('click', () => {
    game.stop();
    overlay.classList.add('hidden');
    refreshHomeBest();
    show('home');
  });

  // --- Classement (modes en ligne uniquement) ---
  let boardMode = C.ONLINE_MODES.includes(currentMode) ? currentMode : 'classic';
  const boardList = $('#leaderboard-list');
  const boardStatus = $('#leaderboard-status');

  async function loadBoard() {
    boardList.innerHTML = '';
    boardStatus.textContent = 'Chargement…';
    try {
      const { entries } = await Vipra.api.leaderboard(boardMode, 20);
      if (!entries.length) {
        boardStatus.textContent = 'Aucun score — sois le premier !';
        return;
      }
      boardStatus.textContent = '';
      const frag = document.createDocumentFragment();
      entries.forEach((e, i) => {
        const li = document.createElement('li');
        const rank = document.createElement('span');
        rank.className = 'rank';
        rank.textContent = `#${i + 1}`;
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = e.pseudo;
        const pts = document.createElement('span');
        pts.className = 'pts';
        pts.textContent = e.score;
        li.append(rank, name, pts);
        frag.appendChild(li);
      });
      boardList.appendChild(frag);
    } catch {
      boardStatus.textContent = 'Classement indisponible (hors-ligne ?).';
    }
  }

  $('#btn-leaderboard').addEventListener('click', () => {
    boardMode = C.ONLINE_MODES.includes(currentMode) ? currentMode : 'classic';
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.mode === boardMode));
    show('leaderboard');
    loadBoard();
  });

  $$('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      boardMode = tab.dataset.mode;
      $$('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      loadBoard();
      Vipra.audio.ui();
    });
  });

  // --- Réglages ---
  const setSound = $('#set-sound');
  const setVib = $('#set-vibration');
  const setLight = $('#set-light');
  setSound.checked = store.settings.sound;
  setVib.checked = store.settings.vibration;
  setLight.checked = store.settings.theme === 'light';

  setSound.addEventListener('change', () => { store.setSetting('sound', setSound.checked); Vipra.audio.ui(); });
  setVib.addEventListener('change', () => store.setSetting('vibration', setVib.checked));
  setLight.addEventListener('change', () => {
    store.setSetting('theme', setLight.checked ? 'light' : 'dark');
    applyTheme();
    game.refreshTheme();
  });

  // Vitesse initiale.
  const speedRoot = $('#set-speed');
  Array.from(speedRoot.children).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.speed === store.settings.speed);
    btn.addEventListener('click', () => {
      store.setSetting('speed', btn.dataset.speed);
      Array.from(speedRoot.children).forEach((b) => b.classList.toggle('active', b === btn));
      Vipra.audio.ui();
    });
  });

  // Skins : déblocables selon le total de fruits mangés.
  const skinRoot = $('#set-skin');
  function renderSkins() {
    skinRoot.innerHTML = '';
    // Sécurité : si le skin sélectionné n'est pas débloqué, retour à indigo.
    if (!store.skinUnlocked(store.settings.skin)) store.setSetting('skin', 'indigo');

    for (const [key, skin] of Object.entries(C.SKINS)) {
      const need = C.UNLOCKS[key] || 0;
      const unlocked = store.skinUnlocked(key);
      const btn = document.createElement('button');
      btn.dataset.skin = key;
      btn.textContent = unlocked ? skin.label : `🔒 ${skin.label} (${need})`;
      btn.classList.toggle('active', key === store.settings.skin);
      btn.classList.toggle('locked', !unlocked);
      btn.addEventListener('click', () => {
        if (!store.skinUnlocked(key)) {
          Vipra.audio.ui();
          $('#skin-progress').textContent = `Encore ${need - store.totalFoods} fruits pour "${skin.label}" !`;
          return;
        }
        store.setSetting('skin', key);
        renderSkins();
        Vipra.audio.ui();
      });
      skinRoot.appendChild(btn);
    }
    $('#skin-progress').textContent = `(${store.totalFoods} fruits mangés au total)`;
  }

  $('#btn-settings').addEventListener('click', () => {
    renderSkins();
    show('settings');
  });
  $$('.btn-back').forEach((b) => b.addEventListener('click', () => {
    refreshHomeBest();
    show('home');
  }));

  // --- Service worker (PWA) ---
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* http local : ignoré */ });
    });
  }
})();
