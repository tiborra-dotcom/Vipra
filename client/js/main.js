/* Orchestration : écrans, réglages, HUD, leaderboard, game over */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const C = VIPRA.CONFIG, store = VIPRA.store;

  let settings = store.settings();
  let mode = 'classic';
  let lastResult = null;

  /* ---------- thème ---------- */
  function applyTheme() {
    document.body.classList.toggle('light', !!settings.light);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = settings.light ? '#eceaf4' : '#12101f';
  }
  applyTheme();
  VIPRA.audio.setEnabled(settings.sound);
  VIPRA.audio.setHaptics(settings.haptics);

  function skinById(id) { return C.SKINS.find(s => s.id === id) || C.SKINS[0]; }
  function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }

  /* ---------- accueil ---------- */
  function refreshBest() { $('#home-best').textContent = 'Meilleur score : ' + store.best(mode); }

  $$('#mode-select .mode-btn').forEach(b => b.addEventListener('click', () => {
    VIPRA.audio.click();
    $$('#mode-select .mode-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    mode = b.dataset.mode;
    refreshBest();
  }));

  const skinWrap = $('#skin-select');
  C.SKINS.forEach(s => {
    const b = document.createElement('button');
    b.className = 'skin-dot' + (s.id === settings.skin ? ' active' : '');
    b.style.background = 'linear-gradient(135deg, ' + s.head + ', ' + s.tail + ')';
    b.title = s.name;
    b.dataset.skin = s.id;
    b.addEventListener('click', () => {
      VIPRA.audio.click();
      settings.skin = s.id;
      store.saveSettings(settings);
      $$('.skin-dot').forEach(x => x.classList.toggle('active', x.dataset.skin === s.id));
    });
    skinWrap.appendChild(b);
  });

  /* ---------- jeu ---------- */
  const game = new VIPRA.Game($('#game-canvas'), {
    onScore(s) { $('#hud-score-value').textContent = s; },
    onGameOver(res) { lastResult = res; onGameOver(res); }
  });

  function startGame() {
    VIPRA.audio.unlock();
    show('screen-game');
    $('#overlay-gameover').classList.add('hidden');
    $('#overlay-pause').classList.add('hidden');
    $('#hud-best-value').textContent = store.best(mode);
    requestAnimationFrame(() => { // attendre le layout pour dimensionner le canvas
      game.start({
        mode,
        skin: skinById(settings.skin),
        baseInterval: C.SPEEDS[settings.speed] || C.SPEEDS.normal
      });
    });
  }

  $('#btn-play').addEventListener('click', () => { VIPRA.audio.click(); startGame(); });
  $('#btn-replay').addEventListener('click', () => { VIPRA.audio.click(); startGame(); });
  $('#btn-home').addEventListener('click', () => { VIPRA.audio.click(); game.stop(); refreshBest(); show('screen-home'); });
  $('#btn-quit').addEventListener('click', () => { VIPRA.audio.click(); game.stop(); refreshBest(); show('screen-home'); });

  function togglePause() {
    if (game.state === 'playing') { game.pause(); $('#overlay-pause').classList.remove('hidden'); }
    else if (game.state === 'paused') { $('#overlay-pause').classList.add('hidden'); game.resume(); }
  }
  $('#btn-pause').addEventListener('click', () => { VIPRA.audio.click(); togglePause(); });
  $('#btn-resume').addEventListener('click', () => { VIPRA.audio.click(); togglePause(); });

  /* ---------- entrées ---------- */
  VIPRA.input.attach($('#canvas-wrap'), {
    onDir: d => game.setDir(d),
    onTap: () => { if (game.state === 'playing' || game.state === 'paused') togglePause(); }
  });
  VIPRA.input.keyboard({
    onDir: d => { if ($('#screen-game').classList.contains('active')) game.setDir(d); },
    onTap: () => {
      if ($('#screen-game').classList.contains('active') &&
          (game.state === 'playing' || game.state === 'paused')) togglePause();
    }
  });

  /* ---------- game over ---------- */
  function onGameOver(res) {
    VIPRA.audio.over();
    const prevBest = store.best(mode);
    const isRecord = res.score > prevBest && res.score > 0;
    store.setBest(mode, Math.max(prevBest, res.score));
    $('#go-score').textContent = res.score;
    $('#go-best').textContent = isRecord ? '🎉 Nouveau record !' : 'Meilleur : ' + Math.max(prevBest, res.score);
    $('#go-submit-status').textContent = '';
    $('#go-pseudo').value = settings.pseudo || '';
    $('#go-submit').style.display = res.score > 0 ? '' : 'none';
    $('#btn-submit-score').disabled = false;
    $('#overlay-gameover').classList.remove('hidden');
  }

  $('#btn-submit-score').addEventListener('click', async () => {
    const pseudo = $('#go-pseudo').value.trim();
    const st = $('#go-submit-status');
    if (pseudo.length < 2) { st.textContent = 'Pseudo trop court (2 caractères min.)'; return; }
    settings.pseudo = pseudo;
    store.saveSettings(settings);
    $('#btn-submit-score').disabled = true;
    st.textContent = 'Envoi…';
    try {
      await VIPRA.api.submitScore({ pseudo, score: lastResult.score, mode, durationMs: lastResult.durationMs });
      st.textContent = 'Score publié ✓';
    } catch (e) {
      st.textContent = 'Échec : ' + e.message;
      $('#btn-submit-score').disabled = false;
    }
  });

  /* ---------- leaderboard ---------- */
  let lbMode = 'classic';
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }
  async function loadLb() {
    const list = $('#lb-list');
    list.innerHTML = '<li class="lb-empty">Chargement…</li>';
    try {
      const rows = await VIPRA.api.leaderboard(lbMode, 20);
      if (!rows.length) { list.innerHTML = '<li class="lb-empty">Aucun score. Sois le premier !</li>'; return; }
      list.innerHTML = rows.map((r, i) =>
        '<li class="lb-row' + (i < 3 ? ' top' : '') + '">' +
        '<span class="lb-rank">' + (i + 1) + '</span>' +
        '<span class="lb-name">' + escapeHtml(r.pseudo) + '</span>' +
        '<span class="lb-score">' + r.score + '</span></li>'
      ).join('');
    } catch (e) {
      list.innerHTML = '<li class="lb-empty">Classement indisponible (hors ligne ?)</li>';
    }
  }
  function syncLbTabs() { $$('.lb-tab').forEach(t => t.classList.toggle('active', t.dataset.lbmode === lbMode)); }
  $('#btn-leaderboard').addEventListener('click', () => {
    VIPRA.audio.click();
    lbMode = mode; syncLbTabs(); show('screen-leaderboard'); loadLb();
  });
  $$('.lb-tab').forEach(t => t.addEventListener('click', () => {
    VIPRA.audio.click(); lbMode = t.dataset.lbmode; syncLbTabs(); loadLb();
  }));

  /* ---------- réglages ---------- */
  function syncSettings() {
    $('#set-sound').checked = settings.sound;
    $('#set-haptics').checked = settings.haptics;
    $('#set-light').checked = settings.light;
    $$('#set-speed button').forEach(b => b.classList.toggle('active', b.dataset.speed === settings.speed));
  }
  $('#btn-settings').addEventListener('click', () => { VIPRA.audio.click(); syncSettings(); show('screen-settings'); });
  $$('.btn-back').forEach(b => b.addEventListener('click', () => { VIPRA.audio.click(); refreshBest(); show('screen-home'); }));
  $('#set-sound').addEventListener('change', e => { settings.sound = e.target.checked; VIPRA.audio.setEnabled(settings.sound); store.saveSettings(settings); VIPRA.audio.click(); });
  $('#set-haptics').addEventListener('change', e => { settings.haptics = e.target.checked; VIPRA.audio.setHaptics(settings.haptics); store.saveSettings(settings); });
  $('#set-light').addEventListener('change', e => { settings.light = e.target.checked; store.saveSettings(settings); applyTheme(); });
  $$('#set-speed button').forEach(b => b.addEventListener('click', () => {
    VIPRA.audio.click(); settings.speed = b.dataset.speed; store.saveSettings(settings); syncSettings();
  }));

  refreshBest();

  /* ---------- PWA ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
