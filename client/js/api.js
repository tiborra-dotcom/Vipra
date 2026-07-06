/* Client REST minimal vers le back-end */
VIPRA.api = {
  async submitScore({ pseudo, score, mode, durationMs }) {
    const res = await fetch(VIPRA.CONFIG.API_BASE + '/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pseudo, score, mode, durationMs })
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Erreur serveur (' + res.status + ')');
    }
    return res.json();
  },

  async leaderboard(mode, limit) {
    const url = VIPRA.CONFIG.API_BASE + '/api/leaderboard?mode=' +
      encodeURIComponent(mode) + '&limit=' + (limit || 20);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur serveur');
    return res.json();
  }
};
