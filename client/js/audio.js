/* Sons synthétiques (Web Audio API, aucun fichier audio) + retour haptique */
VIPRA.audio = (function () {
  let ctx = null, enabled = true, haptics = true;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    if (!enabled) return;
    ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function vibrate(pattern) {
    if (haptics && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
  }

  return {
    unlock: ensure, // à appeler sur le premier geste utilisateur (contrainte iOS/Android)
    setEnabled(v) { enabled = v; },
    setHaptics(v) { haptics = v; },
    eat()  { tone(520, 0.09, 'sine', 0.25, 0, 880); vibrate(15); },
    die()  { tone(220, 0.25, 'sawtooth', 0.22, 0, 60); tone(160, 0.4, 'triangle', 0.18, 0.08, 50); vibrate([60, 40, 80]); },
    over() { tone(392, 0.12, 'sine', 0.15); tone(311, 0.14, 'sine', 0.15, 0.12); tone(233, 0.25, 'sine', 0.15, 0.26); },
    click(){ tone(660, 0.05, 'square', 0.08); }
  };
})();
