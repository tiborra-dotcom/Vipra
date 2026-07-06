// Persistance locale : meilleurs scores par mode, réglages, pseudo.
Vipra.storage = (function () {
  const KEY = 'vipra';

  const DEFAULTS = {
    pseudo: '',
    settings: {
      sound: true,
      vibration: true,
      theme: 'dark',      // 'dark' | 'light'
      speed: 'normal',    // 'zen' | 'normal' | 'fast'
      skin: 'indigo',     // cf. Vipra.CONFIG.SKINS
      mode: 'classic',    // dernier mode joué
    },
    best: { classic: 0, portal: 0, maze: 0 },
    totalFoods: 0, // fruits mangés cumulés (déblocage des skins)
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(DEFAULTS);
      const data = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULTS),
        ...data,
        settings: { ...DEFAULTS.settings, ...(data.settings || {}) },
        best: { ...DEFAULTS.best, ...(data.best || {}) },
      };
    } catch {
      return structuredClone(DEFAULTS);
    }
  }

  let state = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* privé/plein */ }
  }

  return {
    get pseudo() { return state.pseudo; },
    set pseudo(v) { state.pseudo = String(v).slice(0, 16); save(); },

    get settings() { return state.settings; },
    setSetting(key, value) { state.settings[key] = value; save(); },

    best(mode) { return state.best[mode] || 0; },
    /** Retourne true si nouveau record. */
    submitBest(mode, score) {
      if (score > (state.best[mode] || 0)) {
        state.best[mode] = score;
        save();
        return true;
      }
      return false;
    },

    get totalFoods() { return state.totalFoods || 0; },
    /** Ajoute des fruits au cumul et retourne les skins fraîchement débloqués. */
    addFoods(n) {
      const before = state.totalFoods || 0;
      state.totalFoods = before + Math.max(0, n | 0);
      save();
      const newly = [];
      for (const [skin, need] of Object.entries(Vipra.CONFIG.UNLOCKS)) {
        if (before < need && state.totalFoods >= need) newly.push(skin);
      }
      return newly;
    },
    skinUnlocked(skin) {
      return (state.totalFoods || 0) >= (Vipra.CONFIG.UNLOCKS[skin] ?? 0);
    },
  };
})();
