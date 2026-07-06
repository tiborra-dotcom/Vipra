// Sons 100 % synthétiques (Web Audio) + vibrations. Aucun fichier audio.
Vipra.audio = (function () {
  let ctx = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function blip({ freq = 440, endFreq, type = 'sine', dur = 0.1, gain = 0.15, when = 0 }) {
    if (!Vipra.storage.settings.sound) return;
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function vibrate(pattern) {
    if (!Vipra.storage.settings.vibration) return;
    if (navigator.vibrate) navigator.vibrate(pattern);
  }

  return {
    /** À appeler sur un geste utilisateur (iOS débloque l'AudioContext). */
    unlock() { ensureCtx(); },

    eat() {
      blip({ freq: 620, endFreq: 940, type: 'square', dur: 0.08, gain: 0.08 });
      vibrate(12);
    },
    turn() {
      blip({ freq: 300, type: 'sine', dur: 0.03, gain: 0.03 });
    },
    die() {
      blip({ freq: 320, endFreq: 70, type: 'sawtooth', dur: 0.4, gain: 0.12 });
      blip({ freq: 200, endFreq: 50, type: 'square', dur: 0.5, gain: 0.08, when: 0.08 });
      vibrate([60, 40, 100]);
    },
    record() {
      [523, 659, 784, 1047].forEach((f, i) =>
        blip({ freq: f, type: 'triangle', dur: 0.12, gain: 0.09, when: i * 0.09 }));
      vibrate([20, 30, 20, 30, 60]);
    },
    ui() {
      blip({ freq: 500, type: 'sine', dur: 0.05, gain: 0.05 });
    },
  };
})();
