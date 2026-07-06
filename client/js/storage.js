/* Persistance locale (localStorage) : meilleurs scores + réglages */
VIPRA.store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('vipra.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, val) {
    try { localStorage.setItem('vipra.' + key, JSON.stringify(val)); } catch (e) {}
  },
  best(mode) { return this.get('best.' + mode, 0); },
  setBest(mode, score) { this.set('best.' + mode, score); },
  settings() {
    return Object.assign(
      { sound: true, haptics: true, light: false, speed: 'normal', skin: 'sunset', pseudo: '' },
      this.get('settings', {})
    );
  },
  saveSettings(s) { this.set('settings', s); }
};
