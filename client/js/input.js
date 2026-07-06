/* Gestion des entrées : swipe tactile (avec seuil anti faux-positifs),
   tap = pause, clavier flèches / WASD / ZQSD en fallback desktop */
VIPRA.input = (function () {
  const DIRS = {
    up:    { x: 0, y: -1 },
    down:  { x: 0, y: 1 },
    left:  { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };

  function attach(el, handlers) {
    let sx = 0, sy = 0, st = 0, fired = false;

    el.addEventListener('touchstart', function (e) {
      const t = e.changedTouches[0];
      sx = t.clientX; sy = t.clientY; st = Date.now(); fired = false;
    }, { passive: true });

    el.addEventListener('touchmove', function (e) {
      e.preventDefault(); // bloque le scroll pendant le jeu
      if (fired) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      const TH = VIPRA.CONFIG.SWIPE_THRESHOLD;
      if (Math.abs(dx) < TH && Math.abs(dy) < TH) return;
      fired = true;
      if (Math.abs(dx) > Math.abs(dy)) handlers.onDir(dx > 0 ? DIRS.right : DIRS.left);
      else handlers.onDir(dy > 0 ? DIRS.down : DIRS.up);
    }, { passive: false });

    el.addEventListener('touchend', function (e) {
      if (fired) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      // tap franc = pause (mouvement < 10px, durée < 300ms)
      if (Math.hypot(dx, dy) < 10 && Date.now() - st < 300 && handlers.onTap) handlers.onTap();
    }, { passive: true });
  }

  function keyboard(handlers) {
    window.addEventListener('keydown', function (e) {
      const k = e.key.toLowerCase();
      const map = {
        arrowup: 'up', w: 'up', z: 'up',
        arrowdown: 'down', s: 'down',
        arrowleft: 'left', a: 'left', q: 'left',
        arrowright: 'right', d: 'right'
      };
      if (map[k]) { e.preventDefault(); handlers.onDir(DIRS[map[k]]); }
      else if (k === ' ' || k === 'p' || k === 'escape') { e.preventDefault(); if (handlers.onTap) handlers.onTap(); }
    });
  }

  return { attach, keyboard, DIRS };
})();
