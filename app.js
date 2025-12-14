(() => {
  /**
   * 贪吃蛇（Canvas）
   * - 方向键 / WASD 控制
   * - 空格或 P 暂停
   * - 重新开始
   * - 最高分 localStorage
   */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });

  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const statusEl = document.getElementById('status');
  const restartBtn = document.getElementById('restart');
  const pauseBtn = document.getElementById('pause');

  const btnUp = document.getElementById('up');
  const btnDown = document.getElementById('down');
  const btnLeft = document.getElementById('left');
  const btnRight = document.getElementById('right');

  // 基于 canvas 像素尺寸，做网格
  const TILE = 20;
  const GRID_W = Math.floor(canvas.width / TILE);
  const GRID_H = Math.floor(canvas.height / TILE);

  const STORAGE_KEY = 'snake.bestScore.v1';

  const COLORS = {
    bg: '#0b1220',
    grid: 'rgba(255,255,255,0.06)',
    snakeHead: '#60a5fa',
    snakeBody: 'rgba(96,165,250,0.55)',
    food: '#34d399',
    foodGlow: 'rgba(52,211,153,0.35)',
    text: 'rgba(255,255,255,0.92)',
    muted: 'rgba(255,255,255,0.72)',
    danger: '#fb7185',
    panel: 'rgba(0,0,0,0.35)',
  };

  /** @typedef {{x:number,y:number}} Cell */

  /** @type {{snake: Cell[], dir: Cell, nextDir: Cell, food: Cell, score: number, best: number, running: boolean, paused: boolean, gameOver: boolean, tickMs: number, lastTick: number}} */
  const state = {
    snake: [],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 0, y: 0 },
    score: 0,
    best: 0,
    running: false,
    paused: false,
    gameOver: false,
    tickMs: 110,
    lastTick: 0,
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function isOpposite(a, b) {
    return a.x === -b.x && a.y === -b.y;
  }

  function inBounds(c) {
    return c.x >= 0 && c.x < GRID_W && c.y >= 0 && c.y < GRID_H;
  }

  function loadBest() {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(v) && v >= 0 ? v : 0;
  }

  function saveBest(v) {
    localStorage.setItem(STORAGE_KEY, String(v));
  }

  function setStatus(text) {
    statusEl.textContent = `状态: ${text}`;
  }

  function setScore(score) {
    scoreEl.textContent = `得分: ${score}`;
  }

  function setBest(best) {
    bestEl.textContent = `最高分: ${best}`;
  }

  function randomEmptyCell() {
    // 最多尝试若干次，避免极端情况下死循环
    for (let i = 0; i < 2000; i++) {
      const c = {
        x: Math.floor(Math.random() * GRID_W),
        y: Math.floor(Math.random() * GRID_H),
      };
      if (!state.snake.some((s) => sameCell(s, c))) return c;
    }
    // fallback：线性扫描
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const c = { x, y };
        if (!state.snake.some((s) => sameCell(s, c))) return c;
      }
    }
    return { x: 0, y: 0 };
  }

  function resetGame() {
    const midX = Math.floor(GRID_W / 2);
    const midY = Math.floor(GRID_H / 2);

    state.snake = [
      { x: midX - 1, y: midY },
      { x: midX, y: midY },
      { x: midX + 1, y: midY },
    ];
    state.dir = { x: 1, y: 0 };
    state.nextDir = { x: 1, y: 0 };
    state.food = randomEmptyCell();
    state.score = 0;
    state.tickMs = 110;
    state.lastTick = performance.now();
    state.running = true;
    state.paused = false;
    state.gameOver = false;

    setScore(state.score);
    pauseBtn.textContent = '暂停';
    setStatus('进行中');
    draw();
  }

  function endGame() {
    state.running = false;
    state.paused = false;
    state.gameOver = true;
    pauseBtn.textContent = '暂停';
    setStatus('游戏结束（按重新开始）');

    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
      setBest(state.best);
    }

    draw();
  }

  function updateSpeed() {
    // 随分数略微加速：最低 60ms
    const next = clamp(110 - Math.floor(state.score / 3) * 6, 60, 110);
    state.tickMs = next;
  }

  function step() {
    // 确认方向（每 tick 只采样一次 nextDir）
    state.dir = state.nextDir;

    const head = state.snake[state.snake.length - 1];
    const newHead = { x: head.x + state.dir.x, y: head.y + state.dir.y };

    // 撞墙
    if (!inBounds(newHead)) {
      endGame();
      return;
    }

    // 撞自己（允许尾巴移动的情况：先假定会 pop tail，如果没吃到就 pop）
    const willEat = sameCell(newHead, state.food);
    const bodyToCheck = willEat ? state.snake : state.snake.slice(1);
    if (bodyToCheck.some((c) => sameCell(c, newHead))) {
      endGame();
      return;
    }

    state.snake.push(newHead);

    if (willEat) {
      state.score += 1;
      setScore(state.score);
      updateSpeed();
      state.food = randomEmptyCell();
    } else {
      state.snake.shift();
    }

    draw();
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawGrid() {
    ctx.save();
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;

    for (let x = 0; x <= GRID_W; x++) {
      ctx.beginPath();
      ctx.moveTo(x * TILE + 0.5, 0);
      ctx.lineTo(x * TILE + 0.5, GRID_H * TILE);
      ctx.stroke();
    }
    for (let y = 0; y <= GRID_H; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * TILE + 0.5);
      ctx.lineTo(GRID_W * TILE, y * TILE + 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSnake() {
    const n = state.snake.length;
    for (let i = 0; i < n; i++) {
      const c = state.snake[i];
      const isHead = i === n - 1;
      const pad = 2;
      const x = c.x * TILE + pad;
      const y = c.y * TILE + pad;
      const w = TILE - pad * 2;
      const h = TILE - pad * 2;

      ctx.fillStyle = isHead ? COLORS.snakeHead : COLORS.snakeBody;
      roundRect(x, y, w, h, 6);
      ctx.fill();

      if (isHead) {
        // 简单“眼睛”
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        const eyeOffsetX = state.dir.x === -1 ? 6 : state.dir.x === 1 ? w - 10 : w - 12;
        const eyeOffsetY = state.dir.y === -1 ? 6 : state.dir.y === 1 ? h - 10 : 8;
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX, y + eyeOffsetY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFood() {
    const pad = 4;
    const x = state.food.x * TILE + pad;
    const y = state.food.y * TILE + pad;
    const w = TILE - pad * 2;
    const h = TILE - pad * 2;

    ctx.save();
    ctx.shadowColor = COLORS.foodGlow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = COLORS.food;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.restore();
  }

  function drawOverlay(title, subtitle) {
    ctx.save();
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = COLORS.text;
    ctx.font = '700 26px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 16);

    ctx.fillStyle = COLORS.muted;
    ctx.font = '500 14px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 18);
    ctx.restore();
  }

  function draw() {
    // 背景
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawGrid();
    drawFood();
    drawSnake();

    if (!state.running && !state.gameOver) {
      drawOverlay('贪吃蛇', '按方向键/WASD开始，空格暂停');
    } else if (state.paused) {
      drawOverlay('已暂停', '再按空格 / P 继续');
    } else if (state.gameOver) {
      drawOverlay('游戏结束', '点击“重新开始”再来一局');
    }
  }

  function setDirection(dir) {
    // 游戏结束不允许改方向；未开始时改方向并启动
    if (state.gameOver) return;

    // 防止 180 度反向
    if (isOpposite(dir, state.dir)) return;

    state.nextDir = dir;

    if (!state.running && !state.paused) {
      state.running = true;
      setStatus('进行中');
    }
  }

  function togglePause() {
    if (state.gameOver) return;

    if (!state.running) {
      // 未运行：按暂停当作开始
      state.running = true;
      state.paused = false;
      pauseBtn.textContent = '暂停';
      setStatus('进行中');
      return;
    }

    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? '继续' : '暂停';
    setStatus(state.paused ? '暂停' : '进行中');
    draw();
  }

  function onKeyDown(e) {
    const k = e.key;

    if (k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      togglePause();
      return;
    }

    if (k === 'p' || k === 'P') {
      togglePause();
      return;
    }

    switch (k) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        e.preventDefault();
        setDirection({ x: 0, y: -1 });
        break;
      case 'ArrowDown':
      case 's':
      case 'S':
        e.preventDefault();
        setDirection({ x: 0, y: 1 });
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        e.preventDefault();
        setDirection({ x: -1, y: 0 });
        break;
      case 'ArrowRight':
      case 'd':
      case 'D':
        e.preventDefault();
        setDirection({ x: 1, y: 0 });
        break;
      default:
        break;
    }
  }

  function bindHoldButton(btn, dir) {
    // 点击/触控触发一次方向变更
    const handler = (e) => {
      e.preventDefault();
      setDirection(dir);
    };
    btn.addEventListener('click', handler);
    btn.addEventListener('touchstart', handler, { passive: false });
  }

  function loop(now) {
    // 固定 tick 逻辑 + 不卡顿补帧
    const dt = now - state.lastTick;

    if (state.running && !state.paused && !state.gameOver) {
      if (dt >= state.tickMs) {
        // 允许在掉帧时追赶最多 2 步，防止瞬移
        const steps = clamp(Math.floor(dt / state.tickMs), 1, 2);
        for (let i = 0; i < steps; i++) step();
        state.lastTick = now;
      }
    } else {
      state.lastTick = now;
    }

    requestAnimationFrame(loop);
  }

  function init() {
    state.best = loadBest();
    setBest(state.best);
    setScore(0);
    setStatus('准备开始');

    // 初始画面
    state.running = false;
    state.paused = false;
    state.gameOver = false;

    // 初始化蛇与食物（但不启动）
    const midX = Math.floor(GRID_W / 2);
    const midY = Math.floor(GRID_H / 2);
    state.snake = [
      { x: midX - 1, y: midY },
      { x: midX, y: midY },
      { x: midX + 1, y: midY },
    ];
    state.dir = { x: 1, y: 0 };
    state.nextDir = { x: 1, y: 0 };
    state.food = randomEmptyCell();

    draw();

    document.addEventListener('keydown', onKeyDown, { passive: false });

    bindHoldButton(btnUp, { x: 0, y: -1 });
    bindHoldButton(btnDown, { x: 0, y: 1 });
    bindHoldButton(btnLeft, { x: -1, y: 0 });
    bindHoldButton(btnRight, { x: 1, y: 0 });

    restartBtn.addEventListener('click', () => resetGame());
    pauseBtn.addEventListener('click', () => togglePause());

    // 点击画布也可开始/暂停
    canvas.addEventListener('click', () => {
      if (state.gameOver) {
        resetGame();
      } else if (!state.running) {
        state.running = true;
        setStatus('进行中');
      } else {
        togglePause();
      }
    });

    requestAnimationFrame((t) => {
      state.lastTick = t;
      requestAnimationFrame(loop);
    });
  }

  init();
})();
