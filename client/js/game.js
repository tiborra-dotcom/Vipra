/* ============================================================
   Cœur du jeu : logique sur grille + rendu Canvas interpolé.
   Optimisations 60 fps :
   - fond (damier + cadre) pré-rendu dans un canvas offscreen,
     redessiné uniquement au resize / changement de thème ;
   - aucune allocation lourde dans la boucle ;
   - dt plafonné + accumulateur => logique stable quel que soit le fps.
   ============================================================ */

(function () {
  const TAU = Math.PI * 2;

  function roundRect(c, x, y, w, h, r) {
    if (c.roundRect) { c.beginPath(); c.roundRect(x, y, w, h, r); return; }
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  VIPRA.Game = class Game {
    constructor(canvas, cb) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.cb = cb || {};
      this.bg = document.createElement('canvas');
      this.state = 'idle'; // idle | playing | paused | dying | over
      this.particles = [];
      this.snake = null;
      this.raf = 0;
      this._loop = this._loop.bind(this);
      window.addEventListener('resize', () => { if (this.state !== 'idle') this.resize(); });
    }

    theme() {
      const light = document.body.classList.contains('light');
      return light
        ? { board: '#ffffff', alt: '#f4f1fb', frame: 'rgba(20,16,40,.08)',  bgOut: '#eceaf4', glow: 'rgba(255,169,64,.35)',  pupil: '#221e38' }
        : { board: '#1b1832', alt: '#201c3c', frame: 'rgba(255,255,255,.07)', bgOut: '#12101f', glow: 'rgba(255,209,102,.30)', pupil: '#1b1832' };
    }

    resize() {
      const wrap = this.canvas.parentElement;
      const C = VIPRA.CONFIG;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      this.cell = Math.floor(Math.min(w / C.COLS, h / C.ROWS));
      this.bw = this.cell * C.COLS;
      this.bh = this.cell * C.ROWS;
      this.ox = Math.floor((w - this.bw) / 2);
      this.oy = Math.floor((h - this.bh) / 2);
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._paintBg();
    }

    _paintBg() {
      const C = VIPRA.CONFIG, t = this.theme();
      this.bg.width = this.canvas.width;
      this.bg.height = this.canvas.height;
      const c = this.bg.getContext('2d');
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.fillStyle = t.bgOut;
      c.fillRect(0, 0, this.w, this.h);
      roundRect(c, this.ox - 6, this.oy - 6, this.bw + 12, this.bh + 12, 18);
      c.fillStyle = t.board; c.fill();
      c.strokeStyle = t.frame; c.lineWidth = 2; c.stroke();
      c.fillStyle = t.alt;
      for (let y = 0; y < C.ROWS; y++)
        for (let x = 0; x < C.COLS; x++)
          if ((x + y) % 2 === 0)
            c.fillRect(this.ox + x * this.cell, this.oy + y * this.cell, this.cell, this.cell);
    }

    start(opts) {
      const C = VIPRA.CONFIG;
      this.mode = opts.mode;
      this.skin = opts.skin;
      this.baseInterval = opts.baseInterval;
      const cx = Math.floor(C.COLS / 2), cy = Math.floor(C.ROWS / 2);
      this.snake = [];
      for (let i = 0; i < C.START_LENGTH; i++) this.snake.push({ x: cx - i, y: cy });
      this.prev = this.snake.map(s => ({ x: s.x, y: s.y }));
      this.dir = { x: 1, y: 0 };
      this.queue = [];
      this.score = 0;
      this.foods = 0;
      this.particles.length = 0;
      this.spawnFood();
      this.acc = 0;
      this.startTime = Date.now();
      this.last = performance.now();
      this.state = 'playing';
      this.resize();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._loop);
      if (this.cb.onScore) this.cb.onScore(0);
    }

    interval() {
      const C = VIPRA.CONFIG;
      return C.MIN_INTERVAL + (this.baseInterval - C.MIN_INTERVAL) * Math.exp(-this.foods / 28);
    }

    /* File de directions (max 2) — le demi-tour instantané est ignoré,
       jamais mortel : on compare avec la dernière direction en attente. */
    setDir(d) {
      if (this.state !== 'playing') return;
      const ref = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
      if (d.x === -ref.x && d.y === -ref.y) return; // demi-tour interdit -> ignoré
      if (d.x === ref.x && d.y === ref.y) return;   // doublon inutile
      if (this.queue.length < 2) this.queue.push(d);
    }

    spawnFood() {
      const C = VIPRA.CONFIG;
      const occ = new Set(this.snake.map(s => s.x + ',' + s.y));
      const free = [];
      for (let y = 0; y < C.ROWS; y++)
        for (let x = 0; x < C.COLS; x++)
          if (!occ.has(x + ',' + y)) free.push({ x, y });
      this.food = free.length ? free[(Math.random() * free.length) | 0] : null;
      this.foodBorn = performance.now();
    }

    tick() {
      const C = VIPRA.CONFIG;
      if (this.queue.length) this.dir = this.queue.shift();
      const head = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };

      if (this.mode === 'portal') {
        head.x = (head.x + C.COLS) % C.COLS;
        head.y = (head.y + C.ROWS) % C.ROWS;
      } else if (head.x < 0 || head.y < 0 || head.x >= C.COLS || head.y >= C.ROWS) {
        return this.die();
      }

      const eats = this.food && head.x === this.food.x && head.y === this.food.y;
      // la queue va bouger sauf si on mange : elle n'est donc pas un obstacle
      const bodyLen = eats ? this.snake.length : this.snake.length - 1;
      for (let i = 0; i < bodyLen; i++)
        if (this.snake[i].x === head.x && this.snake[i].y === head.y) return this.die();

      this.prev = this.snake.map(s => ({ x: s.x, y: s.y }));
      this.snake.unshift(head);
      if (eats) {
        this.foods++;
        this.score += C.POINTS_PER_FOOD;
        this._burst(this.food);
        this.spawnFood();
        VIPRA.audio.eat();
        if (this.cb.onScore) this.cb.onScore(this.score);
      } else {
        this.snake.pop();
      }
    }

    // position précédente du segment i (après unshift, le segment i occupait prev[i-1])
    prevOf(i) {
      if (i === 0) return this.prev[0] || this.snake[0];
      return this.prev[i - 1] || this.snake[i];
    }

    die() {
      if (this.state !== 'playing') return;
      this.state = 'dying';
      this.dieAt = performance.now();
      VIPRA.audio.die();
      const self = this;
      setTimeout(function () {
        if (self.state !== 'dying') return;
        self.state = 'over';
        cancelAnimationFrame(self.raf);
        if (self.cb.onGameOver)
          self.cb.onGameOver({ score: self.score, durationMs: Date.now() - self.startTime });
      }, 650);
    }

    pause() { if (this.state === 'playing') this.state = 'paused'; }
    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._loop);
    }
    stop() { this.state = 'idle'; cancelAnimationFrame(this.raf); }

    _burst(cellPos) {
      const cx = this.ox + (cellPos.x + 0.5) * this.cell;
      const cy = this.oy + (cellPos.y + 0.5) * this.cell;
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU, v = 40 + Math.random() * 90;
        this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, r: 2 + Math.random() * 3 });
      }
    }

    _loop(now) {
      if (this.state === 'paused' || this.state === 'idle' || this.state === 'over') return;
      this.raf = requestAnimationFrame(this._loop);
      const dt = Math.min(50, now - this.last);
      this.last = now;
      if (this.state === 'playing') {
        this.acc += dt;
        let iv = this.interval();
        while (this.acc >= iv && this.state === 'playing') {
          this.acc -= iv;
          this.tick();
          iv = this.interval();
        }
      }
      this.render(now);
    }

    render(now) {
      const ctx = this.ctx, C = VIPRA.CONFIG, cell = this.cell, th = this.theme();
      ctx.drawImage(this.bg, 0, 0, this.w, this.h);
      if (!this.snake) return;

      const iv = this.interval();
      let t = this.state === 'playing' ? Math.min(1, this.acc / iv) : 1;

      /* --- nourriture (pulsation + halo) --- */
      if (this.food) {
        const fx = this.ox + (this.food.x + 0.5) * cell;
        const fy = this.oy + (this.food.y + 0.5) * cell;
        const pulse = 1 + 0.12 * Math.sin((now - this.foodBorn) / 180);
        ctx.beginPath(); ctx.arc(fx, fy, cell * 0.46 * pulse, 0, TAU);
        ctx.fillStyle = th.glow; ctx.fill();
        ctx.beginPath(); ctx.arc(fx, fy, cell * 0.30 * pulse, 0, TAU);
        ctx.fillStyle = C.FOOD_COLOR; ctx.fill();
        ctx.beginPath(); ctx.arc(fx - cell * 0.08, fy - cell * 0.10, cell * 0.08, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
      }

      /* --- serpent : positions interpolées --- */
      const pts = [];
      for (let i = 0; i < this.snake.length; i++) {
        const a = this.prevOf(i), b = this.snake[i];
        let px, py;
        if (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1) { px = b.x; py = b.y; } // passage de portail : pas de lerp
        else { px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t; }
        pts.push({ x: this.ox + (px + 0.5) * cell, y: this.oy + (py + 0.5) * cell });
      }

      let alpha = 1;
      if (this.state === 'dying') {
        const e = (now - this.dieAt) / 650;
        alpha = Math.max(0.15, 1 - e) * (Math.sin(now / 45) > 0 ? 1 : 0.55); // clignotement + fondu
      }
      ctx.globalAlpha = alpha;

      const skin = this.skin;
      const flush = (seg) => {
        if (!seg.length) return;
        const last = seg[seg.length - 1];
        const g = ctx.createLinearGradient(seg[0].x, seg[0].y, last.x + 0.01, last.y + 0.01);
        g.addColorStop(0, skin.head);
        g.addColorStop(1, skin.tail);
        ctx.strokeStyle = g;
        ctx.lineWidth = cell * 0.72;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(seg[0].x, seg[0].y);
        if (seg.length === 1) ctx.lineTo(seg[0].x + 0.01, seg[0].y);
        for (let i = 1; i < seg.length; i++) ctx.lineTo(seg[i].x, seg[i].y);
        ctx.stroke();
      };
      // découpe en tronçons continus (discontinuités = passages de portail)
      let run = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const prev = run[run.length - 1];
        if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > cell * 1.6) { flush(run); run = [pts[i]]; }
        else run.push(pts[i]);
      }
      flush(run);

      /* --- tête + yeux --- */
      const h = pts[0], d = this.dir;
      ctx.beginPath(); ctx.arc(h.x, h.y, cell * 0.40, 0, TAU);
      ctx.fillStyle = skin.head; ctx.fill();
      const fx2 = d.x * cell * 0.12, fy2 = d.y * cell * 0.12;
      const pxp = -d.y * cell * 0.15, pyp = d.x * cell * 0.15;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(h.x + fx2 + pxp, h.y + fy2 + pyp, cell * 0.09, 0, TAU);
      ctx.arc(h.x + fx2 - pxp, h.y + fy2 - pyp, cell * 0.09, 0, TAU);
      ctx.fill();
      ctx.fillStyle = th.pupil;
      ctx.beginPath();
      ctx.arc(h.x + fx2 * 1.4 + pxp, h.y + fy2 * 1.4 + pyp, cell * 0.045, 0, TAU);
      ctx.arc(h.x + fx2 * 1.4 - pxp, h.y + fy2 * 1.4 - pyp, cell * 0.045, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      /* --- particules (prise de nourriture) --- */
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= 0.03;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * 0.016; p.y += p.vy * 0.016;
        p.vx *= 0.92; p.vy *= 0.92;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = C.FOOD_COLOR;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + 1, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  };
})();
