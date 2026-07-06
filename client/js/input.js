// Entrées : swipe tactile (seuil anti faux-positifs) + clavier.
// Deux sources clavier distinctes pour le mode Duel :
//   'keys'   = WASD / ZQSD (joueur 1)
//   'arrows' = flèches     (joueur 2 en duel, joueur 1 sinon)
Vipra.input = (function () {
  const SWIPE_THRESHOLD = 24; // px minimum pour valider un swipe
  let onDirection = null;     // (dir, source) => {}
  let onPause = null;

  const LETTERS = {
    w: 'up', a: 'left', s: 'down', d: 'right',
    z: 'up', q: 'left', // azerty
  };
  const ARROWS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  };

  function emit(dir, source) {
    if (onDirection) onDirection(dir, source);
  }

  // --- Clavier ---
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space') {
      if (onPause) { e.preventDefault(); onPause(); }
      return;
    }
    if (ARROWS[e.key]) {
      e.preventDefault();
      emit(ARROWS[e.key], 'arrows');
      return;
    }
    const dir = LETTERS[e.key.toLowerCase()];
    if (dir) {
      e.preventDefault();
      emit(dir, 'keys');
    }
  });

  // --- Tactile : un swipe par contact, direction = axe dominant ---
  let startX = 0, startY = 0, tracking = false;

  function attach(el) {
    el.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
    }, { passive: true });

    el.addEventListener('touchmove', (e) => {
      if (!tracking) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;
      tracking = false; // un seul swipe par contact
      if (Math.abs(dx) > Math.abs(dy)) emit(dx > 0 ? 'right' : 'left', 'swipe');
      else emit(dy > 0 ? 'down' : 'up', 'swipe');
    }, { passive: true });

    el.addEventListener('touchend', () => { tracking = false; }, { passive: true });
    // Empêche le scroll/zoom pendant le jeu.
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  return {
    attach,
    set onDirection(fn) { onDirection = fn; },
    set onPause(fn) { onPause = fn; },
  };
})();
