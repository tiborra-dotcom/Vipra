// Client REST minimal vers l'API Vipra.
Vipra.api = (function () {
  const BASE = Vipra.CONFIG.API_BASE;

  async function request(path, options = {}) {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    submitScore({ pseudo, score, mode, durationMs }) {
      return request('/api/scores', {
        method: 'POST',
        body: JSON.stringify({ pseudo, score, mode, durationMs }),
      });
    },
    leaderboard(mode, limit = 20) {
      return request(`/api/leaderboard?mode=${encodeURIComponent(mode)}&limit=${limit}`);
    },
    health() {
      return request('/api/health');
    },
  };
})();
