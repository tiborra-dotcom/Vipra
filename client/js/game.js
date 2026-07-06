// Logique de grille + rendu Canvas interpolé.
// Modes : classic (murs mortels), portal (traversée des bords),
//         maze (murs qui apparaissent), duel (2 joueurs même écran).
Vipra.Game = (function () {
  const C = Vipra.CONFIG;
  const { cols, rows } = C.GRID;

  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  function create(canvas) {
    const ctx = canvas.getContext('2d');

    // --- État ---
    let mode = 'classic';
    let snakes = [];       // 1 (solo) ou 2 (duel)
    let food = { x: 0, y: 0 };
    let specials = [];     // fruits spéciaux { x, y, type, until }
    let walls = [];        // mode maze : { x, y }
    const wallSet = new Set();
    let running = false;
    let paused = false;
    let ending = false;    // séquence de fin en cours (mort ou victoire duel)
    let endStart = 0;
    let endDelay = 1150;
    let startTime = 0;
    let lastFrame = 0;
    let rafId = 0;

    // Particules pré-allouées (pool fixe → pas de GC en boucle).
    const POOL = 48;
    const particles = new Array(POOL);
    for (let i = 0; i < POOL; i++) particles[i] = { x: 0, y: 0, vx: 0, vy: 0, life: 0, color: '#fff' };

    // --- Callbacks (branchés par main.js) ---
    const on = { score: null, gameOver: null, death: null };

    // --- Dimensionnement + fond pré-rendu offscreen ---
    let cell = 16;
    let bg = null;

    function resize() {
      const wrap = canvas.parentElement;
      const availW = wrap.clientWidth - 16;
      const availH = wrap.clientHeight - 12;
      cell = Math.max(8, Math.floor(Math.min(availW / cols, availH / rows)));
      const w = cell * cols;
      const h = cell * rows;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderBackground(w, h, dpr);
    }

    function cssVar(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    function renderBackground(w, h, dpr) {
      bg = document.createElement('canvas');
      bg.width = w * dpr;
      bg.height = h * dpr;
      const b = bg.getContext('2d');
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      const a = cssVar('--grid-a') || '#191938';
      const c2 = cssVar('--grid-b') || '#1e1e42';
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          b.fillStyle = (x + y) % 2 === 0 ? a : c2;
          b.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    // --- Serpents ---
    function makeSnake(id, skin, head, direction) {
      const [dx, dy] = VEC[direction];
      const body = [];
      for (let i = 0; i < C.INITIAL_LENGTH; i++) {
        body.push({ x: head.x - dx * i, y: head.y - dy * i });
      }
      return {
        id, skin, body,
        prev: body.map((s) => ({ x: s.x, y: s.y })),
        dir: direction,
        pending: [],
        alive: true,
        foods: 0,       // équivalents-fruits (les spéciaux comptent plus)
        score: 0,
        acc: 0,
        interval: 190,
        mult: 1,        // >1 = ralenti (glace), <1 = accéléré (éclair)
        effectUntil: 0,
        effectType: null,
      };
    }

    function speedFor(base, n) {
      const { floor, decay } = C.SPEED;
      return floor + (base - floor) * Math.exp(-n / decay);
    }

    function refreshInterval(s) {
      const base = C.SPEED[Vipra.storage.settings.speed].base;
      s.interval = speedFor(base, s.foods) * s.mult;
    }

    // --- Grille ---
    function cellBusy(x, y) {
      if (wallSet.has(x + ',' + y)) return true;
      if (food.x === x && food.y === y) return true;
      for (const sp of specials) if (sp.x === x && sp.y === y) return true;
      for (const s of snakes) {
        for (const seg of s.body) if (seg.x === x && seg.y === y) return true;
      }
      return false;
    }

    function randomFreeCell(minDistFromHeads = 0) {
      for (let tries = 0; tries < 400; tries++) {
        const x = (Math.random() * cols) | 0;
        const y = (Math.random() * rows) | 0;
        if (cellBusy(x, y)) continue;
        if (minDistFromHeads > 0) {
          let tooClose = false;
          for (const s of snakes) {
            if (!s.alive) continue;
            const h = s.body[0];
            if (Math.abs(h.x - x) + Math.abs(h.y - y) < minDistFromHeads) { tooClose = true; break; }
          }
          if (tooClose) continue;
        }
        return { x, y };
      }
      return null;
    }

    function spawnFood() {
      const c2 = randomFreeCell(2);
      if (c2) { food.x = c2.x; food.y = c2.y; }
    }

    function maybeSpawnSpecial(now) {
      if (mode === 'duel' && specials.length > 0) return;
      if (specials.length > 0 || Math.random() > C.SPECIALS.chance) return;
      const types = Object.keys(C.SPECIALS.types);
      const type = types[(Math.random() * types.length) | 0];
      const c2 = randomFreeCell(2);
      if (c2) specials.push({ x: c2.x, y: c2.y, type, until: now + C.SPECIALS.lifetimeMs });
    }

    function addMazeWalls() {
      if (walls.length >= C.MAZE.maxWalls) return;
      for (let i = 0; i < C.MAZE.wallsPerBatch; i++) {
        const c2 = randomFreeCell(C.MAZE.minDistFromHead);
        if (!c2) return;
        walls.push(c2);
        wallSet.add(c2.x + ',' + c2.y);
      }
    }

    // --- Réinitialisation ---
    function reset(newMode) {
      mode = newMode;
      walls.length = 0;
      wallSet.clear();
      specials.length = 0;
      ending = false;
      for (let i = 0; i < POOL; i++) particles[i].life = 0;

      const skin1 = Vipra.storage.settings.skin;
      if (mode === 'duel') {
        // J2 prend un skin contrasté avec celui de J1.
        const skin2 = skin1 === 'coral' ? 'indigo' : 'coral';
        snakes = [
          makeSnake(0, skin1, { x: 8, y: 6 }, 'right'),
          makeSnake(1, skin2, { x: 8, y: rows - 7 }, 'left'),
        ];
      } else {
        snakes = [makeSnake(0, skin1, { x: (cols / 2) | 0, y: (rows / 2) | 0 }, 'right')];
      }
      for (const s of snakes) refreshInterval(s);
      spawnFood();
    }

    /**
     * Anti demi-tour : file (max 2) par serpent. Une direction opposée à la
     * dernière en attente est IGNORÉE (jamais mortelle) ; les doubles virages
     * en un tick restent possibles.
     */
    function queueDirection(idx, d) {
      if (!running || paused || ending) return;
      const s = snakes[idx];
      if (!s || !s.alive) return;
      const last = s.pending.length ? s.pending[s.pending.length - 1] : s.dir;
      if (d === last || d === OPPOSITE[last]) return;
      if (s.pending.length >= 2) return;
      s.pending.push(d);
      Vipra.audio.turn();
    }

    // --- Fin de partie ---
    function beginEnd(delay) {
      ending = true;
      endStart = performance.now();
      endDelay = delay;
    }

    function kill(s) {
      if (!s.alive) return;
      s.alive = false;
      s.deadAt = performance.now();
      Vipra.audio.die();
      if (on.death) on.death(s.id);
      beginEnd(1150);
    }

    // --- Tick d'un serpent ---
    function savePrev(s) {
      while (s.prev.length < s.body.length) s.prev.push({ x: 0, y: 0 });
      s.prev.length = s.body.length;
      for (let i = 0; i < s.body.length; i++) {
        s.prev[i].x = s.body[i].x;
        s.prev[i].y = s.body[i].y;
      }
    }

    function step(s, now) {
      savePrev(s);
      if (s.pending.length) s.dir = s.pending.shift();

      const [dx, dy] = VEC[s.dir];
      let nx = s.body[0].x + dx;
      let ny = s.body[0].y + dy;

      if (mode === 'portal') {
        nx = (nx + cols) % cols;
        ny = (ny + rows) % rows;
      } else if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) {
        return kill(s);
      }

      if (wallSet.has(nx + ',' + ny)) return kill(s);

      const eats = nx === food.x && ny === food.y;

      // Collision avec soi-même (la queue bouge, sauf si on grandit).
      const lastIdx = eats ? s.body.length : s.body.length - 1;
      for (let i = 0; i < lastIdx; i++) {
        if (s.body[i].x === nx && s.body[i].y === ny) return kill(s);
      }

      // Duel : collision avec l'autre serpent → mort. Tête contre tête → double KO.
      if (mode === 'duel') {
        const other = snakes[1 - s.id];
        if (other.alive) {
          for (let i = 0; i < other.body.length; i++) {
            if (other.body[i].x === nx && other.body[i].y === ny) {
              kill(s);
              if (i === 0) kill(other); // tête contre tête
              return;
            }
          }
        }
      }

      // Avance (réutilisation des objets, pas d'allocation).
      const tail = s.body[s.body.length - 1];
      if (eats) s.body.push({ x: tail.x, y: tail.y });
      for (let i = s.body.length - 1; i > 0; i--) {
        s.body[i].x = s.body[i - 1].x;
        s.body[i].y = s.body[i - 1].y;
      }
      s.body[0].x = nx;
      s.body[0].y = ny;

      if (eats) {
        s.foods += 1;
        s.score += C.POINTS_PER_FOOD;
        refreshInterval(s);
        burst(food.x, food.y, C.FOOD_COLOR);
        spawnFood();
        maybeSpawnSpecial(now);
        if (mode === 'maze' && s.foods % C.MAZE.wallsEvery === 0) addMazeWalls();
        Vipra.audio.eat();
        emitScore();
        if (mode === 'duel' && s.foods >= C.DUEL.targetFoods) beginEnd(600);
      }

      // Fruits spéciaux.
      for (let i = specials.length - 1; i >= 0; i--) {
        const sp = specials[i];
        if (sp.x !== nx || sp.y !== ny) continue;
        const def = C.SPECIALS.types[sp.type];
        if (def.points) s.score += def.points;
        if (def.foods) s.foods += def.foods;
        if (def.mult) {
          s.mult = def.mult;
          s.effectUntil = now + def.effectMs;
          s.effectType = sp.type;
        }
        refreshInterval(s);
        burst(sp.x, sp.y, def.color);
        specials.splice(i, 1);
        Vipra.audio.eat();
        emitScore();
        if (mode === 'duel' && s.foods >= C.DUEL.targetFoods) beginEnd(600);
      }
    }

    function emitScore() {
      if (!on.score) return;
      if (mode === 'duel') {
        on.score({ duel: true, foods: snakes.map((s) => s.foods) });
      } else {
        on.score({ score: snakes[0].score });
      }
    }

    function burst(gx, gy, color) {
      const px = (gx + 0.5) * cell;
      const py = (gy + 0.5) * cell;
      let spawned = 0;
      for (let i = 0; i < POOL && spawned < 12; i++) {
        const p = particles[i];
        if (p.life > 0) continue;
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 120;
        p.x = px; p.y = py;
        p.vx = Math.cos(a) * v;
        p.vy = Math.sin(a) * v;
        p.life = 1;
        p.color = color;
        spawned++;
      }
    }

    // --- Rendu ---
    function roundedCell(px, py, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(px + 1, py + 1, cell - 2, cell - 2, r);
      ctx.fill();
    }

    function drawSegment(px, py, r, color) {
      roundedCell(px, py, r, color);
      if (mode !== 'portal') return;
      const W = cols * cell;
      const H = rows * cell;
      if (px < 0) roundedCell(px + W, py, r, color);
      else if (px > W - cell) roundedCell(px - W, py, r, color);
      if (py < 0) roundedCell(px, py + H, r, color);
      else if (py > H - cell) roundedCell(px, py - H, r, color);
    }

    function shortDelta(from, to, size) {
      let d = to - from;
      if (mode === 'portal') {
        if (d > size / 2) d -= size;
        else if (d < -size / 2) d += size;
      }
      return d;
    }

    function segmentColor(s, i, now) {
      const skin = C.SKINS[s.skin] || C.SKINS.indigo;
      if (skin.rainbow) {
        const hue = (now / 8 + i * 14) % 360;
        return `hsl(${hue} 85% ${i === 0 ? 70 : 58}%)`;
      }
      return i === 0 ? skin.head : skin.body;
    }

    function drawSnake(s, now) {
      // Serpent mort : clignote puis s'efface.
      let alpha = 1;
      let visible = true;
      if (!s.alive) {
        const e = now - s.deadAt;
        if (e < 600) visible = ((e / 100) | 0) % 2 === 0;
        else alpha = Math.max(0, 1 - (e - 600) / 500);
      }
      if (!visible || alpha <= 0) return;

      ctx.globalAlpha = alpha;
      const k = ending ? 1 : Math.min(s.acc / s.interval, 1);

      for (let i = s.body.length - 1; i >= 0; i--) {
        const cur = s.body[i];
        const prev = s.prev[i] || cur;
        const px = (prev.x + shortDelta(prev.x, cur.x, cols) * k) * cell;
        const py = (prev.y + shortDelta(prev.y, cur.y, rows) * k) * cell;
        const isHead = i === 0;
        drawSegment(px, py, isHead ? cell * 0.38 : cell * 0.28, segmentColor(s, i, now));

        if (isHead) {
          const [dx, dy] = VEC[s.dir];
          const ex = px + cell / 2 + dx * cell * 0.18;
          const ey = py + cell / 2 + dy * cell * 0.18;
          const off = cell * 0.14;
          const ox = dy !== 0 ? off : 0;
          const oy = dx !== 0 ? off : 0;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(ex - ox, ey - oy, cell * 0.09, 0, Math.PI * 2);
          ctx.arc(ex + ox, ey + oy, cell * 0.09, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function render(now) {
      ctx.drawImage(bg, 0, 0, cols * cell, rows * cell);

      // Murs (labyrinthe).
      if (walls.length) {
        ctx.fillStyle = cssVar('--wall') || '#3b3b6e';
        for (const w of walls) {
          ctx.beginPath();
          ctx.roundRect(w.x * cell + 1, w.y * cell + 1, cell - 2, cell - 2, cell * 0.18);
          ctx.fill();
        }
      }

      // Nourriture pulsante.
      const pulse = 1 + 0.14 * Math.sin(now / 180);
      const fr = cell * 0.32 * pulse;
      ctx.fillStyle = C.FOOD_COLOR;
      ctx.beginPath();
      ctx.arc((food.x + 0.5) * cell, (food.y + 0.5) * cell, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath();
      ctx.arc((food.x + 0.35) * cell, (food.y + 0.38) * cell, fr * 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Fruits spéciaux (clignotent avant de disparaître).
      for (const sp of specials) {
        const def = C.SPECIALS.types[sp.type];
        const left = sp.until - now;
        if (left < 2000 && ((now / 150) | 0) % 2 === 0) continue;
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.arc((sp.x + 0.5) * cell, (sp.y + 0.5) * cell, cell * 0.36 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `${Math.round(cell * 0.5)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(def.symbol, (sp.x + 0.5) * cell, (sp.y + 0.55) * cell);
      }

      for (const s of snakes) drawSnake(s, now);

      // Particules.
      for (let i = 0; i < POOL; i++) {
        const p = particles[i];
        if (p.life <= 0) continue;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
    }

    // --- Résultat de fin ---
    function finish(now) {
      running = false;
      cancelAnimationFrame(rafId);
      render(now);
      if (!on.gameOver) return;

      const durationMs = Math.round(now - startTime);
      if (mode === 'duel') {
        const [a, b] = snakes;
        let winner = null; // null = égalité
        if (a.alive && !b.alive) winner = 0;
        else if (!a.alive && b.alive) winner = 1;
        else if (a.foods !== b.foods) winner = a.foods > b.foods ? 0 : 1;
        on.gameOver({
          duel: true, winner,
          foods: [a.foods, b.foods],
          durationMs,
          foodsEq: a.foods, // progression des skins : fruits du joueur 1
        });
      } else {
        const s = snakes[0];
        on.gameOver({ score: s.score, mode, durationMs, foodsEq: s.foods });
      }
    }

    // --- Boucle ---
    function frame(now) {
      if (!running) return;
      rafId = requestAnimationFrame(frame);

      const dt = Math.min(now - lastFrame, 100);
      lastFrame = now;

      // Particules.
      for (let i = 0; i < POOL; i++) {
        const p = particles[i];
        if (p.life <= 0) continue;
        p.x += p.vx * dt / 1000;
        p.y += p.vy * dt / 1000;
        p.vy += 300 * dt / 1000;
        p.life -= dt / 450;
      }

      if (!paused && !ending) {
        // Expiration des fruits spéciaux et des effets de vitesse.
        for (let i = specials.length - 1; i >= 0; i--) {
          if (now > specials[i].until) specials.splice(i, 1);
        }
        for (const s of snakes) {
          if (s.effectUntil && now > s.effectUntil) {
            s.mult = 1;
            s.effectUntil = 0;
            s.effectType = null;
            refreshInterval(s);
          }
        }
        // Chaque serpent avance à son propre rythme.
        for (const s of snakes) {
          if (!s.alive) continue;
          s.acc += dt;
          while (s.acc >= s.interval && s.alive && !ending) {
            s.acc -= s.interval;
            step(s, now);
          }
        }
      }

      if (ending && now - endStart > endDelay) {
        finish(now);
        return;
      }

      render(now);
    }

    // --- API publique ---
    return {
      resize,
      refreshTheme() { resize(); },
      start(newMode) {
        resize();
        reset(newMode);
        running = true;
        paused = false;
        startTime = performance.now();
        lastFrame = startTime;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(frame);
        emitScore();
      },
      stop() {
        running = false;
        cancelAnimationFrame(rafId);
      },
      pause() { if (running && !ending) paused = true; },
      resume() {
        if (running && !ending) {
          paused = false;
          lastFrame = performance.now();
        }
      },
      get paused() { return paused; },
      get running() { return running; },
      queueDirection,
      set onScore(fn) { on.score = fn; },
      set onGameOver(fn) { on.gameOver = fn; },
      set onDeath(fn) { on.death = fn; },
    };
  }

  return { create };
})();
