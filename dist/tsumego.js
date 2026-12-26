// v1: 101weiqi-style Go Tsumego Stage Challenge inside the "生活故事" (missions) section.
// Backed by 298 mathematically solver-proven corner life-and-death problems (ko-toolbox/tsumego.koplugin, GPL-3.0).

function defaultWeiqiState() {
  return {
    unlockedStage: 0,
    solved: {},
    wrong: {},
    stats: {
      attempted: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      clearedStages: []
    },
    dailyDone: {},
    confirmMode: false,
    timerEnabled: true,
    soundEnabled: true
  };
}

state.weiqi = {
  ...defaultWeiqiState(),
  ...(state.weiqi && typeof state.weiqi === 'object' ? state.weiqi : {})
};
state.weiqi.solved ||= {};
state.weiqi.wrong ||= {};
state.weiqi.dailyDone ||= {};
state.weiqi.stats = {
  ...defaultWeiqiState().stats,
  ...(state.weiqi.stats || {})
};
state.weiqi.stats.clearedStages = Array.isArray(state.weiqi.stats.clearedStages)
  ? state.weiqi.stats.clearedStages
  : [];

const WEIQI_N = 19;
const WEIQI_EMPTY = 0;
const WEIQI_BLACK = 1;
const WEIQI_WHITE = 2;
const WEIQI_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const WEIQI_COORD_COLS = 'ABCDEFGHJKLMNOPQRST'; // traditional Go skips I
const WEIQI_DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const WEIQI_STAGE_SIZE = 10;
const WEIQI_PASS_SCORE = 8;
const WEIQI_TIME_LIMIT = 45;
const WEIQI_MAX_HEARTS = 3;

let tsumegoBank = null;
let tsumegoBankById = new Map();
let tsumegoBankError = '';

const tsumegoBankReady = (async () => {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('./content/tsumego-bank.json?v=17');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.problems) && Array.isArray(data.stages)) {
      tsumegoBank = data;
      tsumegoBankById = new Map(data.problems.map(p => [p.id, p]));
      return data;
    }
  } catch (err) {
    tsumegoBankError = err?.message || '题库加载失败';
  }
  return null;
})();

// ===== Go Rules Engine (exact port of solver-proven board.lua) =====
function weiqiInBounds(r, c) {
  return r >= 1 && r <= WEIQI_N && c >= 1 && c <= WEIQI_N;
}

function weiqiCopyGrid(grid) {
  return grid.map(row => row.slice());
}

function weiqiHashGrid(grid) {
  let out = '';
  for (let r = 1; r <= WEIQI_N; r++) {
    out += grid[r].slice(1).join('') + '|';
  }
  return out;
}

function weiqiGetGroup(grid, r, c) {
  const color = grid[r][c];
  const seen = new Set([r * 100 + c]);
  const stack = [[r, c]];
  const stones = [];
  const libs = new Set();
  while (stack.length) {
    const [cr, cc] = stack.pop();
    stones.push([cr, cc]);
    for (const [dr, dc] of WEIQI_DIRS4) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (!weiqiInBounds(nr, nc)) continue;
      const v = grid[nr][nc];
      const key = nr * 100 + nc;
      if (v === WEIQI_EMPTY) {
        libs.add(key);
      } else if (v === color && !seen.has(key)) {
        seen.add(key);
        stack.push([nr, nc]);
      }
    }
  }
  return { stones, libs: libs.size };
}

class TsumegoGame {
  constructor(problem) {
    this.problem = problem;
    this.kind = problem.kind; // 'kill' | 'live'
    this.level = problem.level;
    this.rows = problem.rows;
    this.FR = problem.rows.length;
    this.FC = problem.rows[0].length;
    this.orient = problem.id % 8;
    this.reset();
  }

  toBoard(fr, fc) {
    let r = fr;
    let c = fc;
    if (this.orient % 2 === 1) [r, c] = [c, r];
    if (Math.floor(this.orient / 2) % 2 === 1) r = WEIQI_N + 1 - r;
    if (Math.floor(this.orient / 4) % 2 === 1) c = WEIQI_N + 1 - c;
    return [r, c];
  }

  toFrame(r, c) {
    let fr = r;
    let fc = c;
    if (Math.floor(this.orient / 4) % 2 === 1) fc = WEIQI_N + 1 - fc;
    if (Math.floor(this.orient / 2) % 2 === 1) fr = WEIQI_N + 1 - fr;
    if (this.orient % 2 === 1) [fr, fc] = [fc, fr];
    return [fr, fc];
  }

  nameAt(r, c) {
    const [fr, fc] = this.toFrame(r, c);
    if (fr < 1 || fr > this.FR || fc < 1 || fc > this.FC) return null;
    return WEIQI_LETTERS[fc - 1] + WEIQI_LETTERS[fr - 1];
  }

  pointOf(name) {
    const fc = WEIQI_LETTERS.indexOf(name[0]) + 1;
    const fr = WEIQI_LETTERS.indexOf(name[1]) + 1;
    return this.toBoard(fr, fc);
  }

  isInRegion(r, c) {
    if (!weiqiInBounds(r, c)) return false;
    const [fr, fc] = this.toFrame(r, c);
    if (fr < 1 || fr > this.FR || fc < 1 || fc > this.FC) return false;
    return this.rows[fr - 1][fc - 1] !== '#';
  }

  reset() {
    const attacker = this.kind === 'kill' ? WEIQI_BLACK : WEIQI_WHITE;
    const grid = Array.from({ length: WEIQI_N + 1 }, () => new Array(WEIQI_N + 1).fill(WEIQI_EMPTY));
    for (let fr = 1; fr <= this.FR; fr++) {
      for (let fc = 1; fc <= this.FC; fc++) {
        const ch = this.rows[fr - 1][fc - 1];
        const v = ch === '#' ? attacker : ch === 'X' ? WEIQI_BLACK : ch === 'O' ? WEIQI_WHITE : WEIQI_EMPTY;
        const [r, c] = this.toBoard(fr, fc);
        grid[r][c] = v;
      }
    }
    this.grid = grid;
    this.node = this.problem.tree;
    this.status = 'playing'; // 'playing' | 'solved' | 'failed'
    this.history = []; // Black frame-coord move names played so far
    this.lastMove = null;
    this.whitePassed = false;
    this.koForbiddenHash = null;
    this.hintMark = null;
    this.pendingMove = null;
    this.solutionView = null;
    this.usedHint = false;
    this.usedSolution = false;
  }

  _place(r, c, color) {
    if (!weiqiInBounds(r, c) || this.grid[r][c] !== WEIQI_EMPTY) return false;
    const opp = color === WEIQI_BLACK ? WEIQI_WHITE : WEIQI_BLACK;
    const scratch = weiqiCopyGrid(this.grid);
    scratch[r][c] = color;
    let captured = 0;
    for (const [dr, dc] of WEIQI_DIRS4) {
      const nr = r + dr;
      const nc = c + dc;
      if (weiqiInBounds(nr, nc) && scratch[nr][nc] === opp) {
        const grp = weiqiGetGroup(scratch, nr, nc);
        if (grp.libs === 0) {
          for (const [sr, sc] of grp.stones) scratch[sr][sc] = WEIQI_EMPTY;
          captured += grp.stones.length;
        }
      }
    }
    const own = weiqiGetGroup(scratch, r, c);
    if (own.libs === 0) return false;
    const newHash = weiqiHashGrid(scratch);
    if (this.koForbiddenHash && newHash === this.koForbiddenHash) return false;
    const prevHash = weiqiHashGrid(this.grid);
    this.grid = scratch;
    this.koForbiddenHash = captured === 1 && own.stones.length === 1 ? prevHash : null;
    this.lastMove = { r, c };
    return true;
  }

  isLegal(r, c) {
    if (this.status !== 'playing' || !this.isInRegion(r, c)) return false;
    if (this.grid[r][c] !== WEIQI_EMPTY) return false;
    const savedGrid = this.grid;
    const savedKo = this.koForbiddenHash;
    const savedLast = this.lastMove;
    const ok = this._place(r, c, WEIQI_BLACK);
    this.grid = savedGrid;
    this.koForbiddenHash = savedKo;
    this.lastMove = savedLast;
    return ok;
  }

  applyReply(replyName) {
    this.whitePassed = false;
    if (!replyName) {
      this.whitePassed = true;
      this.koForbiddenHash = null;
      return true;
    }
    const [rr, rc] = this.pointOf(replyName);
    return this._place(rr, rc, WEIQI_WHITE);
  }

  playBlack(r, c, { autoReply = true } = {}) {
    if (this.status !== 'playing') return { outcome: 'ignored' };
    if (!this.isInRegion(r, c)) return { outcome: 'outside' };
    if (!this._place(r, c, WEIQI_BLACK)) return { outcome: 'illegal' };

    this.hintMark = null;
    this.pendingMove = null;
    this.whitePassed = false;
    const moveName = this.nameAt(r, c);
    this.history.push(moveName);

    const wMap = this.node?.w || {};
    const lMap = this.node?.l || {};

    if (Object.prototype.hasOwnProperty.call(wMap, moveName)) {
      const branch = wMap[moveName];
      if (branch === 1) {
        this.status = 'solved';
        return { outcome: 'solved', move: { r, c, name: moveName }, reply: '' };
      }
      const reply = branch.r || '';
      this.node = branch.n;
      if (autoReply) this.applyReply(reply);
      return { outcome: 'continue', move: { r, c, name: moveName }, reply, whitePassed: reply === '' };
    }

    const refutation = Object.prototype.hasOwnProperty.call(lMap, moveName) ? lMap[moveName] : '';
    this.status = 'failed';
    if (autoReply && refutation) this.applyReply(refutation);
    return { outcome: 'failed', move: { r, c, name: moveName }, reply: refutation, whitePassed: refutation === '' };
  }

  undo() {
    if (!this.history.length) return false;
    const keepMoves = this.history.slice(0, -1);
    const keepHint = this.usedHint;
    const keepSol = this.usedSolution;
    this.reset();
    this.usedHint = keepHint;
    this.usedSolution = keepSol;
    for (const mv of keepMoves) {
      const [r, c] = this.pointOf(mv);
      this.playBlack(r, c, { autoReply: true });
    }
    return true;
  }

  getHint() {
    if (this.status !== 'playing' || !this.node?.m) return null;
    const [r, c] = this.pointOf(this.node.m);
    return { r, c, name: this.node.m };
  }

  getMainLineSolution() {
    const sim = new TsumegoGame(this.problem);
    const labels = [];
    let num = 1;
    let guard = 0;
    while (sim.status === 'playing' && sim.node?.m && guard++ < 20) {
      const mName = sim.node.m;
      const [br, bc] = sim.pointOf(mName);
      const res = sim.playBlack(br, bc, { autoReply: true });
      labels.push({ r: br, c: bc, n: num++, color: WEIQI_BLACK });
      if (res.outcome === 'continue' && res.reply) {
        const [wr, wc] = sim.pointOf(res.reply);
        labels.push({ r: wr, c: wc, n: num++, color: WEIQI_WHITE });
      }
    }
    return { grid: sim.grid, labels };
  }

  getViewportBounds() {
    let rMin = WEIQI_N;
    let rMax = 1;
    let cMin = WEIQI_N;
    let cMax = 1;
    for (let fr = 1; fr <= this.FR; fr++) {
      for (let fc = 1; fc <= this.FC; fc++) {
        const [r, c] = this.toBoard(fr, fc);
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
        if (c < cMin) cMin = c;
        if (c > cMax) cMax = c;
      }
    }
    // Add 2-line breathing margin on the open sides, clamped to 1..19.
    rMin = Math.max(1, rMin - (rMin === 1 ? 0 : 2));
    rMax = Math.min(WEIQI_N, rMax + (rMax === WEIQI_N ? 0 : 2));
    cMin = Math.max(1, cMin - (cMin === 1 ? 0 : 2));
    cMax = Math.min(WEIQI_N, cMax + (cMax === WEIQI_N ? 0 : 2));

    // Ensure at least 7 lines in each axis for balanced visual proportions
    const minSpan = 7;
    if (rMax - rMin + 1 < minSpan) {
      if (rMin === 1) rMax = Math.min(WEIQI_N, rMin + minSpan - 1);
      else rMin = Math.max(1, rMax - minSpan + 1);
    }
    if (cMax - cMin + 1 < minSpan) {
      if (cMin === 1) cMax = Math.min(WEIQI_N, cMin + minSpan - 1);
      else cMin = Math.max(1, cMax - minSpan + 1);
    }
    return { rMin, rMax, cMin, cMax };
  }
}

// ===== Web Audio Stone Tap Synthesizer =====
let weiqiAudioCtx = null;
function playStoneSound(isWhite = false) {
  if (!state.weiqi?.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!weiqiAudioCtx) weiqiAudioCtx = new AudioCtx();
    if (weiqiAudioCtx.state === 'suspended') weiqiAudioCtx.resume().catch(() => {});
    const now = weiqiAudioCtx.currentTime;
    const osc = weiqiAudioCtx.createOscillator();
    const gain = weiqiAudioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isWhite ? 620 : 510, now);
    osc.frequency.exponentialRampToValueAtTime(isWhite ? 180 : 140, now + 0.045);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(weiqiAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {}
}

// ===== Interactive SVG Goban Renderer =====
function renderGobanSvg(game, { showCoords = true, interactive = true } = {}) {
  const { rMin, rMax, cMin, cMax } = game.getViewportBounds();
  const cols = cMax - cMin + 1;
  const rows = rMax - rMin + 1;
  const cell = 42;
  const pad = showCoords ? 28 : 16;
  const width = (cols - 1) * cell + pad * 2;
  const height = (rows - 1) * cell + pad * 2;

  const grid = game.solutionView ? game.solutionView.grid : game.grid;
  const labelsMap = new Map();
  if (game.solutionView?.labels) {
    for (const lb of game.solutionView.labels) {
      labelsMap.set(lb.r * 100 + lb.c, lb);
    }
  }

  const xOf = c => pad + (c - cMin) * cell;
  const yOf = r => pad + (r - rMin) * cell;

  // Star points (hoshi)
  const stars = [];
  for (const sr of [4, 10, 16]) {
    for (const sc of [4, 10, 16]) {
      if (sr >= rMin && sr <= rMax && sc >= cMin && sc <= cMax) {
        stars.push(`<circle cx="${xOf(sc)}" cy="${yOf(sr)}" r="3.2" fill="#4c381c"/>`);
      }
    }
  }

  // Grid lines (bold on real board edges)
  const lines = [];
  for (let r = rMin; r <= rMax; r++) {
    const isEdge = r === 1 || r === WEIQI_N;
    lines.push(`<line x1="${xOf(cMin)}" y1="${yOf(r)}" x2="${xOf(cMax)}" y2="${yOf(r)}" stroke="#4a3519" stroke-width="${isEdge ? 2.2 : 1.05}" stroke-linecap="square"/>`);
  }
  for (let c = cMin; c <= cMax; c++) {
    const isEdge = c === 1 || c === WEIQI_N;
    lines.push(`<line x1="${xOf(c)}" y1="${yOf(rMin)}" x2="${xOf(c)}" y2="${yOf(rMax)}" stroke="#4a3519" stroke-width="${isEdge ? 2.2 : 1.05}" stroke-linecap="square"/>`);
  }

  // Coordinates
  const coords = [];
  if (showCoords) {
    const labelY = rMin === 1 ? height - 7 : 13;
    const labelX = cMin === 1 ? width - 11 : 11;
    for (let c = cMin; c <= cMax; c++) {
      coords.push(`<text x="${xOf(c)}" y="${labelY}" text-anchor="middle" font-size="10.5" fill="#6b512b" font-family="ui-sans-serif, system-ui">${WEIQI_COORD_COLS[c - 1]}</text>`);
    }
    for (let r = rMin; r <= rMax; r++) {
      const num = WEIQI_N + 1 - r;
      coords.push(`<text x="${labelX}" y="${yOf(r) + 3.5}" text-anchor="middle" font-size="10.5" fill="#6b512b" font-family="ui-sans-serif, system-ui">${num}</text>`);
    }
  }

  // Stones & markers
  const stones = [];
  const stoneR = cell * 0.455;
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      const v = grid[r][c];
      const cx = xOf(c);
      const cy = yOf(r);
      const lb = labelsMap.get(r * 100 + c);

      if (v === WEIQI_BLACK || v === WEIQI_WHITE) {
        const fill = v === WEIQI_BLACK ? 'url(#wBlackStone)' : 'url(#wWhiteStone)';
        const stroke = v === WEIQI_BLACK ? '#121212' : '#9c927d';
        stones.push(`<circle cx="${cx + 1.2}" cy="${cy + 1.8}" r="${stoneR}" fill="rgba(42,28,10,0.28)"/>`);
        stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR}" fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>`);
        if (lb) {
          stones.push(`<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="${v === WEIQI_BLACK ? '#fffdf5' : '#262119'}" font-family="ui-sans-serif, system-ui">${lb.n}</text>`);
        } else if (!game.solutionView && game.lastMove && game.lastMove.r === r && game.lastMove.c === c) {
          stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR * 0.28}" fill="${v === WEIQI_BLACK ? '#f7f3e8' : '#c93c2b'}"/>`);
        }
      } else if (lb) {
        // Captured stone position shown in solution sequence
        const isBlack = lb.color === WEIQI_BLACK;
        stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR * 0.72}" fill="${isBlack ? 'rgba(30,30,30,0.82)' : 'rgba(255,252,244,0.88)'}" stroke="${isBlack ? '#111' : '#8c826e'}" stroke-width="1"/>`);
        stones.push(`<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="13" font-weight="700" fill="${isBlack ? '#fff' : '#262119'}">${lb.n}</text>`);
      }
    }
  }

  // Hint square mark
  if (!game.solutionView && game.hintMark) {
    const { r, c } = game.hintMark;
    if (r >= rMin && r <= rMax && c >= cMin && c <= cMax) {
      const sz = cell * 0.42;
      stones.push(`<rect x="${xOf(c) - sz / 2}" y="${yOf(r) - sz / 2}" width="${sz}" height="${sz}" rx="3" fill="rgba(62,125,75,0.22)" stroke="#2e7d47" stroke-width="2.4"/>`);
    }
  }

  // Pending move preview (tap-to-confirm mode)
  if (!game.solutionView && game.pendingMove) {
    const { r, c } = game.pendingMove;
    if (r >= rMin && r <= rMax && c >= cMin && c <= cMax && grid[r][c] === WEIQI_EMPTY) {
      stones.push(`<circle cx="${xOf(c)}" cy="${yOf(r)}" r="${stoneR}" fill="rgba(26,26,26,0.52)" stroke="#2e7d47" stroke-width="2.4"/>`);
    }
  }

  // Clickable empty intersections inside the playable frame
  const hits = [];
  if (interactive && !game.solutionView && game.status === 'playing') {
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        if (grid[r][c] === WEIQI_EMPTY && game.isInRegion(r, c)) {
          hits.push(`<rect class="weiqi-hit" data-wq-r="${r}" data-wq-c="${c}" x="${xOf(c) - cell / 2}" y="${yOf(r) - cell / 2}" width="${cell}" height="${cell}" fill="transparent"/>`);
        }
      }
    }
  }

  return `<svg class="weiqi-board-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="围棋死活题棋盘">
    <defs>
      <linearGradient id="wWoodGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ebd092"/>
        <stop offset="55%" stop-color="#dfb86e"/>
        <stop offset="100%" stop-color="#cfa253"/>
      </linearGradient>
      <radialGradient id="wBlackStone" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stop-color="#5a5a58"/>
        <stop offset="40%" stop-color="#222220"/>
        <stop offset="100%" stop-color="#0d0d0c"/>
      </radialGradient>
      <radialGradient id="wWhiteStone" cx="32%" cy="28%" r="70%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="65%" stop-color="#f2ede1"/>
        <stop offset="100%" stop-color="#cfc5b2"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" rx="10" fill="url(#wWoodGrad)" stroke="#9a7842" stroke-width="1.5"/>
    ${lines.join('')}
    ${stars.join('')}
    ${coords.join('')}
    ${stones.join('')}
    ${hits.join('')}
  </svg>`;
}

// ===== UI Controller State =====
let missionsSubTab = 'weiqi'; // 'weiqi' (default) | 'stories'
let weiqiView = 'lobby'; // 'lobby' | 'play' | 'practice' | 'summary'
let weiqiMode = 'stage'; // 'stage' | 'free' | 'wrong' | 'daily'
let weiqiGame = null;
let weiqiBusy = false;
let weiqiFeedback = ''; // '' | 'solved' | 'failed' | 'timeout' | 'continue'
let weiqiFeedbackNote = '';
let weiqiTimerId = 0;
let weiqiReplyTimerId = 0;
let weiqiSecondsLeft = WEIQI_TIME_LIMIT;
let weiqiSession = null; // { stageIdx, ids, cursor, hearts, correct, wrongIds }
let weiqiPracticeFilter = 'all'; // 'all' | 'wrong' | 'unsolved' | 'live' | 'kill'
let weiqiPracticeStage = 'all'; // 'all' | '0'..'11'
let weiqiPracticeQueue = [];
let weiqiPracticeIdx = 0;

function clearWeiqiTimers() {
  if (weiqiTimerId) {
    clearInterval(weiqiTimerId);
    weiqiTimerId = 0;
  }
  if (weiqiReplyTimerId) {
    clearTimeout(weiqiReplyTimerId);
    weiqiReplyTimerId = 0;
  }
}

function getDailyProblemId() {
  if (!tsumegoBank?.problems?.length) return 0;
  const dStr = typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10);
  const hash = [...dStr].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return tsumegoBank.problems[hash % tsumegoBank.problems.length].id;
}

function weiqiSolvedCount() {
  return Object.keys(state.weiqi.solved || {}).length;
}

function weiqiWrongIds() {
  return Object.keys(state.weiqi.wrong || {}).map(Number).filter(id => tsumegoBankById.has(id));
}

function weiqiAccuracy() {
  const a = state.weiqi.stats?.attempted || 0;
  const c = state.weiqi.stats?.correct || 0;
  return a > 0 ? Math.round((c / a) * 100) : 0;
}

function currentWeiqiRankLabel() {
  if (!tsumegoBank?.stages?.length) return '15K';
  const idx = Math.min(tsumegoBank.stages.length - 1, Math.max(0, state.weiqi.unlockedStage || 0));
  return tsumegoBank.stages[idx].rank;
}

function startWeiqiCountdown() {
  clearInterval(weiqiTimerId);
  weiqiTimerId = 0;
  if (weiqiView !== 'play' || weiqiMode !== 'stage' || !state.weiqi.timerEnabled) return;
  if (!weiqiGame || weiqiGame.status !== 'playing') return;
  weiqiSecondsLeft = WEIQI_TIME_LIMIT;
  weiqiTimerId = setInterval(() => {
    if (page !== 'missions' || missionsSubTab !== 'weiqi' || weiqiView !== 'play' || !weiqiGame || weiqiGame.status !== 'playing') {
      clearInterval(weiqiTimerId);
      weiqiTimerId = 0;
      return;
    }
    weiqiSecondsLeft = Math.max(0, weiqiSecondsLeft - 1);
    const numEl = $('#weiqiTimerNum');
    const barEl = $('#weiqiTimerBar');
    if (numEl) numEl.textContent = `${weiqiSecondsLeft}s`;
    if (barEl) {
      barEl.style.width = `${Math.round((weiqiSecondsLeft / WEIQI_TIME_LIMIT) * 100)}%`;
      barEl.classList.toggle('low', weiqiSecondsLeft <= 10);
    }
    if (weiqiSecondsLeft <= 0) {
      clearInterval(weiqiTimerId);
      weiqiTimerId = 0;
      handleWeiqiTimeout();
    }
  }, 1000);
}

function recordWeiqiAttempt(problemId, solved, { clean = true } = {}) {
  const w = state.weiqi;
  w.stats.attempted = (w.stats.attempted || 0) + 1;
  if (solved) {
    w.stats.correct = (w.stats.correct || 0) + 1;
    w.stats.streak = (w.stats.streak || 0) + 1;
    w.stats.bestStreak = Math.max(w.stats.bestStreak || 0, w.stats.streak);
    if (clean) {
      w.solved[problemId] = Date.now();
      delete w.wrong[problemId];
    }
    if (weiqiMode === 'daily') {
      const todayKey = typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10);
      w.dailyDone[todayKey] = problemId;
    }
  } else {
    w.stats.streak = 0;
    w.wrong[problemId] = Date.now();
  }
  save();
}

function handleWeiqiTimeout() {
  if (!weiqiGame || weiqiGame.status !== 'playing') return;
  weiqiGame.status = 'failed';
  weiqiFeedback = 'timeout';
  weiqiFeedbackNote = '思考超时！本题计入错题本，可点「看正解」学习变化。';
  recordWeiqiAttempt(weiqiGame.problem.id, false);
  if (weiqiMode === 'stage' && weiqiSession) {
    weiqiSession.hearts = Math.max(0, weiqiSession.hearts - 1);
    weiqiSession.wrongIds.push(weiqiGame.problem.id);
  }
  renderWeiqiBoardUpdate();
}

function pickStageRunIds(stageIdx) {
  const stage = tsumegoBank?.stages?.[stageIdx];
  if (!stage) return [];
  const unsolved = stage.ids.filter(id => !state.weiqi.solved[id]);
  const pool = [...unsolved, ...stage.ids.filter(id => state.weiqi.solved[id])];
  const take = Math.min(WEIQI_STAGE_SIZE, pool.length);
  const chosen = pool.slice(0, take);
  // Keep progressive order inside the run
  return chosen;
}

function launchWeiqiStage(stageIdx) {
  if (!tsumegoBank) return;
  clearWeiqiTimers();
  const ids = pickStageRunIds(stageIdx);
  if (!ids.length) return;
  weiqiMode = 'stage';
  weiqiView = 'play';
  weiqiSession = {
    stageIdx,
    ids,
    cursor: 0,
    hearts: WEIQI_MAX_HEARTS,
    correct: 0,
    wrongIds: []
  };
  openWeiqiProblem(ids[0]);
}

function launchWeiqiDaily() {
  if (!tsumegoBank) return;
  const pid = getDailyProblemId();
  if (!pid) return;
  clearWeiqiTimers();
  weiqiMode = 'daily';
  weiqiView = 'play';
  weiqiSession = null;
  weiqiPracticeQueue = [pid];
  weiqiPracticeIdx = 0;
  openWeiqiProblem(pid);
}

function launchWeiqiPracticeList(ids, startIndex = 0, mode = 'free') {
  if (!ids.length) return;
  clearWeiqiTimers();
  weiqiMode = mode;
  weiqiView = 'play';
  weiqiSession = null;
  weiqiPracticeQueue = ids;
  weiqiPracticeIdx = Math.max(0, Math.min(ids.length - 1, startIndex));
  openWeiqiProblem(ids[weiqiPracticeIdx]);
}

function openWeiqiProblem(id) {
  const prob = tsumegoBankById.get(Number(id));
  if (!prob) return;
  clearWeiqiTimers();
  weiqiGame = new TsumegoGame(prob);
  weiqiBusy = false;
  weiqiFeedback = '';
  weiqiFeedbackNote = '';
  weiqiSecondsLeft = WEIQI_TIME_LIMIT;
  render();
  startWeiqiCountdown();
}

function finishWeiqiStageRun() {
  clearWeiqiTimers();
  if (!weiqiSession || !tsumegoBank) return;
  const sIdx = weiqiSession.stageIdx;
  const stage = tsumegoBank.stages[sIdx];
  const passed = weiqiSession.correct >= Math.min(WEIQI_PASS_SCORE, weiqiSession.ids.length) && weiqiSession.hearts > 0;
  if (passed) {
    if (!state.weiqi.stats.clearedStages.includes(sIdx)) {
      state.weiqi.stats.clearedStages.push(sIdx);
    }
    if (sIdx + 1 > (state.weiqi.unlockedStage || 0)) {
      state.weiqi.unlockedStage = Math.min(tsumegoBank.stages.length - 1, sIdx + 1);
    }
    save();
  }
  weiqiSession.passed = passed;
  weiqiSession.stageRank = stage?.rank || '';
  weiqiSession.stageTitle = stage?.title || '';
  weiqiView = 'summary';
  render();
}

function advanceWeiqiNext() {
  clearWeiqiTimers();
  if (weiqiMode === 'stage' && weiqiSession) {
    const outOfHearts = weiqiSession.hearts <= 0;
    const atEnd = weiqiSession.cursor + 1 >= weiqiSession.ids.length;
    if (outOfHearts || atEnd) {
      finishWeiqiStageRun();
      return;
    }
    weiqiSession.cursor++;
    openWeiqiProblem(weiqiSession.ids[weiqiSession.cursor]);
    return;
  }
  if (weiqiPracticeIdx + 1 < weiqiPracticeQueue.length) {
    weiqiPracticeIdx++;
    openWeiqiProblem(weiqiPracticeQueue[weiqiPracticeIdx]);
  } else {
    weiqiView = weiqiMode === 'daily' ? 'lobby' : 'practice';
    render();
  }
}

function renderWeiqiTabs() {
  return `<div class="weiqi-main-tabs" role="tablist" aria-label="生活故事板块切换">
    <button type="button" class="weiqi-main-tab ${missionsSubTab === 'weiqi' ? 'active' : ''}" data-mission-tab="weiqi">● 围棋死活闯关 <small>101模式</small></button>
    <button type="button" class="weiqi-main-tab ${missionsSubTab === 'stories' ? 'active' : ''}" data-mission-tab="stories">⚑ 德语生活故事 <small>3 个场景</small></button>
  </div>`;
}

function renderWeiqiLobby() {
  if (!tsumegoBank) {
    return `<section class="panel weiqi-loading">${tsumegoBankError ? `<strong>围棋题库加载失败：${esc(tsumegoBankError)}</strong><button type="button" class="secondary" id="retryWeiqiLoad">重试</button>` : '正在加载 298 道求解器验证死活题库…'}</section>`;
  }
  const solvedTotal = weiqiSolvedCount();
  const wrongTotal = weiqiWrongIds().length;
  const dailyId = getDailyProblemId();
  const dailyProb = tsumegoBankById.get(dailyId);
  const todayKey = typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10);
  const dailyDoneToday = state.weiqi.dailyDone?.[todayKey] === dailyId;
  const unlockedIdx = Math.min(tsumegoBank.stages.length - 1, Math.max(0, state.weiqi.unlockedStage || 0));

  return `<section class="intro weiqi-intro">
      <div>
        <div class="eyebrow">WEIQI 101 · LIFE &amp; DEATH CHALLENGE</div>
        <h1>围棋死活闯关，每天练一手。</h1>
        <p>内置 298 道经死活求解器完全验证的角部死活题，含完整正解变化树与白棋最顽强反击。</p>
      </div>
      <div class="weiqi-hero-actions">
        <button type="button" class="secondary" id="openWeiqiPractice">📚 自由题库 / 错题本（${wrongTotal}）</button>
      </div>
    </section>
    <div class="weiqi-stats-row">
      <div class="panel weiqi-stat"><strong>${currentWeiqiRankLabel()}</strong><small>当前段位</small></div>
      <div class="panel weiqi-stat"><strong>${solvedTotal}<small>/${tsumegoBank.count}</small></strong><small>已攻克死活题</small></div>
      <div class="panel weiqi-stat"><strong>${weiqiAccuracy()}%</strong><small>总正确率</small></div>
      <div class="panel weiqi-stat"><strong>${state.weiqi.stats?.bestStreak || 0}</strong><small>最高连胜</small></div>
    </div>
    ${dailyProb ? `<article class="panel weiqi-daily-banner">
      <div>
        <div class="eyebrow">DAILY TSUMEGO · 每日一题</div>
        <h3>#${dailyProb.id} · ${esc(dailyProb.rank)} · ${dailyProb.kind === 'kill' ? '● 黑先杀白' : '● 黑先做活'}</h3>
        <p>${dailyDoneToday ? '✓ 今天的每日一题已完成，随时可以复盘重练。' : '每天精选一道经验证的死活题，保持棋感。'}</p>
      </div>
      <button type="button" class="primary" id="startWeiqiDaily">${dailyDoneToday ? '再练一遍' : '立即挑战'} →</button>
    </article>` : ''}
    <div class="section-heading">
      <h2>级位闯关阶梯 <span>12 STAGES · 15K → 1D–2D</span></h2>
      <span class="weiqi-rule-note">每关 10 题 · 答对 ≥ 8 题晋级 · 3 颗心容错</span>
    </div>
    <div class="weiqi-stage-grid">
      ${tsumegoBank.stages.map(st => {
        const solvedInStage = st.ids.filter(id => state.weiqi.solved[id]).length;
        const pct = Math.round((solvedInStage / st.ids.length) * 100);
        const cleared = state.weiqi.stats.clearedStages.includes(st.idx);
        const isCurrent = st.idx === unlockedIdx && !cleared;
        const isAbove = st.idx > unlockedIdx;
        return `<article class="panel weiqi-stage-card ${cleared ? 'cleared' : isCurrent ? 'current' : ''}">
          <div class="weiqi-stage-top">
            <span class="weiqi-rank-badge">${esc(st.rank)}</span>
            <span class="weiqi-stage-status">${cleared ? '✓ 已通关' : isCurrent ? '当前关' : isAbove ? '跳级挑战' : '可复习'}</span>
          </div>
          <h3>${esc(st.title)}</h3>
          <p>${esc(st.desc)}</p>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <div class="weiqi-stage-foot">
            <span>已掌握 ${solvedInStage} / ${st.ids.length}</span>
            <button type="button" class="${isCurrent ? 'primary' : 'secondary'}" data-start-stage="${st.idx}">${cleared ? '再闯一次' : isAbove ? '跳级挑战' : '开始闯关'} →</button>
          </div>
        </article>`;
      }).join('')}
    </div>`;
}

function renderWeiqiPracticeList() {
  if (!tsumegoBank) return renderWeiqiLobby();
  const wrongSet = new Set(weiqiWrongIds());
  const filtered = tsumegoBank.problems.filter(p => {
    if (weiqiPracticeStage !== 'all' && String(p.stage) !== weiqiPracticeStage) return false;
    if (weiqiPracticeFilter === 'wrong') return wrongSet.has(p.id);
    if (weiqiPracticeFilter === 'unsolved') return !state.weiqi.solved[p.id];
    if (weiqiPracticeFilter === 'live') return p.kind === 'live';
    if (weiqiPracticeFilter === 'kill') return p.kind === 'kill';
    return true;
  });
  return `<div class="weiqi-subnav">
      <button type="button" class="secondary" id="backWeiqiLobby">← 返回闯关大厅</button>
      <div class="weiqi-filter-row">
        ${[['all', `全部 ${tsumegoBank.count}`], ['wrong', `错题本 ${wrongSet.size}`], ['unsolved', '未做'], ['kill', '黑先杀白'], ['live', '黑先做活']].map(([k, lbl]) => `<button type="button" class="vocab-filter ${weiqiPracticeFilter === k ? 'active' : ''}" data-wq-filter="${k}">${lbl}</button>`).join('')}
        <select id="wqStageSelect" class="weiqi-stage-select" aria-label="按级位筛选">
          <option value="all" ${weiqiPracticeStage === 'all' ? 'selected' : ''}>全部级位</option>
          ${tsumegoBank.stages.map(s => `<option value="${s.idx}" ${weiqiPracticeStage === String(s.idx) ? 'selected' : ''}>${esc(s.rank)} · ${esc(s.title)}</option>`).join('')}
        </select>
      </div>
    </div>
    ${filtered.length ? `<div class="weiqi-prob-grid">${filtered.map((p, idx) => {
      const isSolved = !!state.weiqi.solved[p.id];
      const isWrong = wrongSet.has(p.id);
      return `<button type="button" class="panel weiqi-prob-card ${isSolved ? 'solved' : isWrong ? 'wrong' : ''}" data-wq-open-idx="${idx}">
        <div class="weiqi-prob-top">
          <span class="weiqi-rank-mini">${esc(p.rank)}</span>
          <small>#${p.id}</small>
        </div>
        <strong>${p.kind === 'kill' ? '● 黑先杀白' : '● 黑先做活'}</strong>
        <span class="weiqi-prob-state">${isSolved ? '✓ 已掌握' : isWrong ? '× 待复盘' : `约 ${p.level} 手`}</span>
      </button>`;
    }).join('')}</div>` : `<div class="panel vocab-empty"><strong>当前筛选下没有题目</strong><p>${weiqiPracticeFilter === 'wrong' ? '错题本还是空的，保持得很棒！' : '换一个筛选条件试试。'}</p></div>`}`;
}

function renderWeiqiFeedbackHtml() {
  if (!weiqiGame) return '';
  if (weiqiGame.solutionView) {
    const seqText = (weiqiGame.solutionView.labels || [])
      .map(lb => `${lb.n}.${lb.color === WEIQI_BLACK ? '●' : '○'}${WEIQI_COORD_COLS[lb.c - 1]}${WEIQI_N + 1 - lb.r}`)
      .join(' → ');
    return `<div class="weiqi-banner info"><strong>📖 正解变化图已标出</strong><p>按棋盘上的手数 1、2、3… 阅读正确应对${seqText ? `（${esc(seqText)}）` : ''}。点击「回到实战」可继续试下。</p></div>`;
  }
  if (weiqiFeedback === 'solved') {
    return `<div class="weiqi-banner ok"><strong>✓ 解答正确！</strong><p>${esc(weiqiFeedbackNote || (weiqiGame.kind === 'kill' ? '白棋无法做出两眼，已成功杀棋。' : '黑棋成功做出两眼活棋。'))}</p></div>`;
  }
  if (weiqiFeedback === 'failed' || weiqiFeedback === 'timeout') {
    return `<div class="weiqi-banner err"><strong>× ${weiqiFeedback === 'timeout' ? '思考超时' : '这一手有误'}</strong><p>${esc(weiqiFeedbackNote || '白棋已下出最强反击（带红点处）。可点击「看正解」查看正确次序。')}</p></div>`;
  }
  if (weiqiFeedback === 'continue') {
    return `<div class="weiqi-banner info"><strong>● 好棋！请继续</strong><p>${weiqiGame.whitePassed ? '白棋脱先，请再补一手彻底解决！' : '白棋已顽强应对（带红点处），请走出下一手关键点。'}</p></div>`;
  }
  return `<div class="weiqi-banner neutral"><strong>${weiqiGame.kind === 'kill' ? '● 黑先杀白' : '● 黑先做活'}</strong><p>${state.weiqi.confirmMode ? '点选交叉点预览落子，再次点击确认落子。' : '点击棋盘空位直接落子，黑棋先手。'}</p></div>`;
}

function renderWeiqiBoardView() {
  if (!weiqiGame) return renderWeiqiLobby();
  const prob = weiqiGame.problem;
  const isStage = weiqiMode === 'stage' && weiqiSession;
  const st = isStage ? tsumegoBank?.stages?.[weiqiSession.stageIdx] : null;
  const heartsHtml = isStage
    ? `<span class="weiqi-hearts" aria-label="剩余生命 ${weiqiSession.hearts}">${'♥'.repeat(weiqiSession.hearts)}<i>${'♥'.repeat(Math.max(0, WEIQI_MAX_HEARTS - weiqiSession.hearts))}</i></span>`
    : '';
  const solvedNow = weiqiGame.status === 'solved' || weiqiGame.status === 'failed';
  const timerPct = Math.round((weiqiSecondsLeft / WEIQI_TIME_LIMIT) * 100);

  return `<div class="weiqi-play-wrap">
    <div class="weiqi-play-top">
      <button type="button" class="secondary" id="exitWeiqiPlay">← ${isStage ? '退出闯关' : weiqiMode === 'daily' ? '返回大厅' : '返回题库'}</button>
      <div class="weiqi-play-meta">
        <span class="weiqi-rank-badge">${esc(prob.rank)}</span>
        <strong>${isStage ? `${esc(st?.title || '')} · 第 ${weiqiSession.cursor + 1}/${weiqiSession.ids.length} 题` : weiqiMode === 'daily' ? '每日一题' : `题库 #${prob.id} · ${weiqiPracticeIdx + 1}/${weiqiPracticeQueue.length}`}</strong>
        ${heartsHtml}
      </div>
      <div class="weiqi-toggles">
        ${isStage ? `<button type="button" class="weiqi-chip ${state.weiqi.timerEnabled ? 'active' : ''}" id="toggleWqTimer">${state.weiqi.timerEnabled ? `⏱ <span id="weiqiTimerNum">${weiqiSecondsLeft}s</span>` : '不限时'}</button>` : ''}
        <button type="button" class="weiqi-chip ${state.weiqi.confirmMode ? 'active' : ''}" id="toggleWqConfirm">${state.weiqi.confirmMode ? '点选确认' : '直接落子'}</button>
        <button type="button" class="weiqi-chip ${state.weiqi.soundEnabled ? 'active' : ''}" id="toggleWqSound" aria-label="落子音效">${state.weiqi.soundEnabled ? '🔊' : '🔇'}</button>
      </div>
    </div>
    ${isStage && state.weiqi.timerEnabled ? `<div class="weiqi-timer-track"><i id="weiqiTimerBar" class="${weiqiSecondsLeft <= 10 ? 'low' : ''}" style="width:${timerPct}%"></i></div>` : ''}
    <div class="weiqi-play-layout">
      <div class="weiqi-board-panel panel">
        <div id="weiqiBoardMount">${renderGobanSvg(weiqiGame)}</div>
      </div>
      <div class="weiqi-side-panel panel">
        <div class="weiqi-prob-head">
          <span class="weiqi-task-pill ${prob.kind}">${prob.kind === 'kill' ? '● 黑先杀白' : '● 黑先做活'}</span>
          <small>#${prob.id} · 约 ${prob.level} 手正解</small>
        </div>
        <div id="weiqiFeedbackMount">${renderWeiqiFeedbackHtml()}</div>
        <div id="weiqiControlsMount" class="weiqi-controls">
          ${renderWeiqiControlsHtml(isStage, solvedNow)}
        </div>
        <p class="dialog-note weiqi-tip">边缘加粗黑线为真实棋盘边角。围住题目的实心大墙已活棋不可被提，请在包围圈内落子。</p>
      </div>
    </div>
  </div>`;
}

function renderWeiqiControlsHtml(isStage, solvedNow) {
  if (weiqiGame?.solutionView) {
    return `<button type="button" class="secondary" id="wqHideSol">回到实战</button>
      <button type="button" class="secondary" id="wqRetry">↻ 重做此题</button>
      <button type="button" class="primary" id="wqNext">${isStage ? (weiqiSession.hearts <= 0 || weiqiSession.cursor + 1 >= weiqiSession.ids.length ? '查看闯关结算 →' : '下一题 →') : '下一题 →'}</button>`;
  }
  if (isStage) {
    return solvedNow
      ? `<button type="button" class="secondary" id="wqShowSol">📖 看正解</button>
         <button type="button" class="secondary" id="wqRetry">↻ 复盘试下</button>
         <button type="button" class="primary wide" id="wqNext">${weiqiSession.hearts <= 0 || weiqiSession.cursor + 1 >= weiqiSession.ids.length ? '查看闯关结算 →' : '下一题 →'}</button>`
      : `<button type="button" class="secondary" id="wqSkip">跳过本题</button>`;
  }
  return `<div class="weiqi-btn-row">
      <button type="button" class="secondary" id="wqUndo" ${weiqiGame?.history?.length ? '' : 'disabled'}>↶ 悔棋</button>
      <button type="button" class="secondary" id="wqRetry">↻ 重做</button>
      <button type="button" class="secondary" id="wqHint" ${weiqiGame?.status === 'playing' ? '' : 'disabled'}>💡 提示</button>
      <button type="button" class="secondary" id="wqShowSol">📖 看正解</button>
    </div>
    <div class="weiqi-btn-row">
      ${weiqiPracticeIdx > 0 ? `<button type="button" class="secondary" id="wqPrev">← 上一题</button>` : ''}
      <button type="button" class="primary" id="wqNext">${weiqiPracticeIdx + 1 < weiqiPracticeQueue.length ? '下一题 →' : '完成返回 →'}</button>
    </div>`;
}

function renderWeiqiSummary() {
  if (!weiqiSession) return renderWeiqiLobby();
  const s = weiqiSession;
  return `<section class="panel weiqi-summary">
    <div class="eyebrow">${s.passed ? 'STAGE CLEARED · 闯关成功' : 'STAGE FINISHED · 再接再厉'}</div>
    <h2>${s.passed ? `🎉 恭喜通关 ${esc(s.stageRank)} · ${esc(s.stageTitle)}！` : `${esc(s.stageRank)} · ${esc(s.stageTitle)} 本轮结束`}</h2>
    <div class="weiqi-stats-row compact">
      <div class="panel weiqi-stat"><strong>${s.correct}/${s.ids.length}</strong><small>本轮答对</small></div>
      <div class="panel weiqi-stat"><strong>${s.hearts}/${WEIQI_MAX_HEARTS}</strong><small>剩余生命</small></div>
      <div class="panel weiqi-stat"><strong>${s.wrongIds.length}</strong><small>本轮错题</small></div>
    </div>
    <p class="dialog-note">${s.passed ? `已解锁下一级位段位！继续冲关提升你的死活计算力。` : `答对满 ${Math.min(WEIQI_PASS_SCORE, s.ids.length)} 题且保留至少 1 颗心即可通关。错题已自动收进错题本。`}</p>
    <div class="actions">
      ${s.passed && s.stageIdx + 1 < (tsumegoBank?.stages?.length || 0) ? `<button type="button" class="primary" id="wqNextStage">挑战下一关（${esc(tsumegoBank.stages[s.stageIdx + 1].rank)}）→</button>` : ''}
      <button type="button" class="${s.passed ? 'secondary' : 'primary'}" id="wqRetryStage">重新闯关</button>
      ${s.wrongIds.length ? `<button type="button" class="secondary" id="wqReviewWrongs">复盘本轮错题（${s.wrongIds.length}）</button>` : ''}
      <button type="button" class="text-btn" id="backWeiqiLobby">返回大厅</button>
    </div>
  </section>`;
}

function renderWeiqiPage() {
  const inner =
    weiqiView === 'play'
      ? renderWeiqiBoardView()
      : weiqiView === 'practice'
        ? renderWeiqiPracticeList()
        : weiqiView === 'summary'
          ? renderWeiqiSummary()
          : renderWeiqiLobby();
  return `${renderWeiqiTabs()}${inner}`;
}

function renderWeiqiBoardUpdate() {
  if (weiqiView !== 'play' || !weiqiGame) return;
  const boardMount = $('#weiqiBoardMount');
  const fbMount = $('#weiqiFeedbackMount');
  const ctrlMount = $('#weiqiControlsMount');
  const isStage = weiqiMode === 'stage' && !!weiqiSession;
  const solvedNow = weiqiGame.status === 'solved' || weiqiGame.status === 'failed';
  if (boardMount) boardMount.innerHTML = renderGobanSvg(weiqiGame);
  if (fbMount) fbMount.innerHTML = renderWeiqiFeedbackHtml();
  if (ctrlMount) ctrlMount.innerHTML = renderWeiqiControlsHtml(isStage, solvedNow);
  bindWeiqiBoardInteractions();
}

function handleBoardCellTap(r, c) {
  if (weiqiBusy || !weiqiGame || weiqiGame.status !== 'playing' || weiqiGame.solutionView) return;
  if (!weiqiGame.isLegal(r, c)) {
    toast('此处不能落子（禁入点或打劫禁手）。');
    return;
  }
  if (state.weiqi.confirmMode) {
    if (!weiqiGame.pendingMove || weiqiGame.pendingMove.r !== r || weiqiGame.pendingMove.c !== c) {
      weiqiGame.pendingMove = { r, c };
      renderWeiqiBoardUpdate();
      return;
    }
  }
  playStoneSound(false);
  const res = weiqiGame.playBlack(r, c, { autoReply: false });
  if (res.outcome === 'illegal' || res.outcome === 'outside') {
    toast('此处不能落子。');
    return;
  }
  if (res.outcome === 'solved') {
    clearInterval(weiqiTimerId);
    weiqiTimerId = 0;
    weiqiFeedback = 'solved';
    const clean = !weiqiGame.usedHint && !weiqiGame.usedSolution;
    weiqiFeedbackNote = clean
      ? (weiqiGame.kind === 'kill' ? '一击制胜！白棋已无活路。' : '精妙做活！黑棋已立于不败之地。')
      : '解答正确（使用提示/正解后不计入无提示通关）。';
    recordWeiqiAttempt(weiqiGame.problem.id, true, { clean });
    if (weiqiMode === 'stage' && weiqiSession) weiqiSession.correct++;
    renderWeiqiBoardUpdate();
    return;
  }
  if (res.outcome === 'continue') {
    weiqiBusy = true;
    weiqiFeedback = 'continue';
    renderWeiqiBoardUpdate();
    weiqiReplyTimerId = setTimeout(() => {
      weiqiBusy = false;
      if (!weiqiGame) return;
      if (res.reply) {
        weiqiGame.applyReply(res.reply);
        playStoneSound(true);
      } else {
        weiqiGame.applyReply('');
      }
      renderWeiqiBoardUpdate();
    }, 220);
    return;
  }
  if (res.outcome === 'failed') {
    clearInterval(weiqiTimerId);
    weiqiTimerId = 0;
    weiqiBusy = true;
    recordWeiqiAttempt(weiqiGame.problem.id, false);
    if (weiqiMode === 'stage' && weiqiSession) {
      weiqiSession.hearts = Math.max(0, weiqiSession.hearts - 1);
      weiqiSession.wrongIds.push(weiqiGame.problem.id);
    }
    if (res.reply) {
      renderWeiqiBoardUpdate();
      weiqiReplyTimerId = setTimeout(() => {
        weiqiBusy = false;
        if (!weiqiGame) return;
        weiqiGame.applyReply(res.reply);
        playStoneSound(true);
        weiqiFeedback = 'failed';
        weiqiFeedbackNote = '白棋已下出反击（红点处）。可点「看正解」学习正确一手。';
        renderWeiqiBoardUpdate();
      }, 220);
    } else {
      weiqiBusy = false;
      weiqiFeedback = 'failed';
      weiqiFeedbackNote = '这一手未能达成目标。可点「看正解」查看正确次序。';
      renderWeiqiBoardUpdate();
    }
  }
}

function bindWeiqiBoardInteractions() {
  document.querySelectorAll('.weiqi-hit').forEach(el => {
    el.onclick = () => handleBoardCellTap(Number(el.dataset.wqR), Number(el.dataset.wqC));
  });
  if ($('#wqUndo')) {
    $('#wqUndo').onclick = () => {
      if (!weiqiGame || weiqiBusy) return;
      weiqiGame.undo();
      weiqiFeedback = weiqiGame.history.length ? 'continue' : '';
      weiqiFeedbackNote = '';
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqRetry')) {
    $('#wqRetry').onclick = () => {
      if (!weiqiGame) return;
      clearWeiqiTimers();
      weiqiGame.reset();
      weiqiBusy = false;
      weiqiFeedback = '';
      weiqiFeedbackNote = '';
      renderWeiqiBoardUpdate();
      if (weiqiMode === 'free') startWeiqiCountdown();
    };
  }
  if ($('#wqHint')) {
    $('#wqHint').onclick = () => {
      if (!weiqiGame || weiqiGame.status !== 'playing') return;
      const hint = weiqiGame.getHint();
      if (!hint) return;
      weiqiGame.usedHint = true;
      if (weiqiGame.hintMark && weiqiGame.hintMark.r === hint.r && weiqiGame.hintMark.c === hint.c) {
        handleBoardCellTap(hint.r, hint.c);
      } else {
        weiqiGame.hintMark = { r: hint.r, c: hint.c };
        toast('绿色方框已标出正解急所，再点一次「提示」或直接点击即可落子。');
        renderWeiqiBoardUpdate();
      }
    };
  }
  if ($('#wqShowSol')) {
    $('#wqShowSol').onclick = () => {
      if (!weiqiGame) return;
      clearInterval(weiqiTimerId);
      weiqiTimerId = 0;
      weiqiGame.usedSolution = true;
      weiqiGame.solutionView = weiqiGame.getMainLineSolution();
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqHideSol')) {
    $('#wqHideSol').onclick = () => {
      if (!weiqiGame) return;
      weiqiGame.solutionView = null;
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqSkip')) $('#wqSkip').onclick = advanceWeiqiNext;
  if ($('#wqNext')) $('#wqNext').onclick = advanceWeiqiNext;
  if ($('#wqPrev')) {
    $('#wqPrev').onclick = () => {
      if (weiqiPracticeIdx > 0) {
        weiqiPracticeIdx--;
        openWeiqiProblem(weiqiPracticeQueue[weiqiPracticeIdx]);
      }
    };
  }
}

function bindWeiqiTabs() {
  document.querySelectorAll('[data-mission-tab]').forEach(btn => {
    btn.onclick = () => {
      clearWeiqiTimers();
      missionsSubTab = btn.dataset.missionTab;
      if (missionsSubTab === 'weiqi' && !tsumegoBank) {
        tsumegoBankReady.then(() => { if (page === 'missions') render(); });
      }
      render();
    };
  });
}

function bindWeiqiPage() {
  bindWeiqiTabs();
  if ($('#retryWeiqiLoad')) {
    $('#retryWeiqiLoad').onclick = () => {
      location.reload();
    };
  }
  if ($('#openWeiqiPractice')) {
    $('#openWeiqiPractice').onclick = () => {
      weiqiView = 'practice';
      render();
    };
  }
  if ($('#backWeiqiLobby')) {
    $('#backWeiqiLobby').onclick = () => {
      clearWeiqiTimers();
      weiqiView = 'lobby';
      render();
    };
  }
  if ($('#startWeiqiDaily')) $('#startWeiqiDaily').onclick = launchWeiqiDaily;
  document.querySelectorAll('[data-start-stage]').forEach(btn => {
    btn.onclick = () => launchWeiqiStage(Number(btn.dataset.startStage));
  });
  document.querySelectorAll('[data-wq-filter]').forEach(btn => {
    btn.onclick = () => {
      weiqiPracticeFilter = btn.dataset.wqFilter;
      render();
    };
  });
  if ($('#wqStageSelect')) {
    $('#wqStageSelect').onchange = e => {
      weiqiPracticeStage = e.target.value;
      render();
    };
  }
  document.querySelectorAll('[data-wq-open-idx]').forEach(btn => {
    btn.onclick = () => {
      const wrongSet = new Set(weiqiWrongIds());
      const ids = (tsumegoBank?.problems || [])
        .filter(p => {
          if (weiqiPracticeStage !== 'all' && String(p.stage) !== weiqiPracticeStage) return false;
          if (weiqiPracticeFilter === 'wrong') return wrongSet.has(p.id);
          if (weiqiPracticeFilter === 'unsolved') return !state.weiqi.solved[p.id];
          if (weiqiPracticeFilter === 'live') return p.kind === 'live';
          if (weiqiPracticeFilter === 'kill') return p.kind === 'kill';
          return true;
        })
        .map(p => p.id);
      launchWeiqiPracticeList(ids, Number(btn.dataset.wqOpenIdx), weiqiPracticeFilter === 'wrong' ? 'wrong' : 'free');
    };
  });
  if ($('#exitWeiqiPlay')) {
    $('#exitWeiqiPlay').onclick = () => {
      clearWeiqiTimers();
      weiqiView = weiqiMode === 'stage' || weiqiMode === 'daily' ? 'lobby' : 'practice';
      render();
    };
  }
  if ($('#toggleWqTimer')) {
    $('#toggleWqTimer').onclick = () => {
      state.weiqi.timerEnabled = !state.weiqi.timerEnabled;
      save();
      if (state.weiqi.timerEnabled) startWeiqiCountdown();
      else {
        clearInterval(weiqiTimerId);
        weiqiTimerId = 0;
      }
      render();
    };
  }
  if ($('#toggleWqConfirm')) {
    $('#toggleWqConfirm').onclick = () => {
      state.weiqi.confirmMode = !state.weiqi.confirmMode;
      if (weiqiGame) weiqiGame.pendingMove = null;
      save();
      render();
    };
  }
  if ($('#toggleWqSound')) {
    $('#toggleWqSound').onclick = () => {
      state.weiqi.soundEnabled = !state.weiqi.soundEnabled;
      save();
      render();
    };
  }
  if ($('#wqNextStage')) $('#wqNextStage').onclick = () => launchWeiqiStage(weiqiSession.stageIdx + 1);
  if ($('#wqRetryStage')) $('#wqRetryStage').onclick = () => launchWeiqiStage(weiqiSession.stageIdx);
  if ($('#wqReviewWrongs')) $('#wqReviewWrongs').onclick = () => launchWeiqiPracticeList(weiqiSession.wrongIds.slice(), 0, 'wrong');
  bindWeiqiBoardInteractions();
}

// Chain render cleanly after vocab.js
const prevRenderBeforeWeiqi = render;
render = function () {
  if (page !== 'missions') {
    clearWeiqiTimers();
    prevRenderBeforeWeiqi();
    return;
  }
  if (missionsSubTab === 'weiqi') {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'missions'));
    if ($('#pageLabel')) $('#pageLabel').textContent = '生活故事 · 围棋闯关';
    if ($('#app')) $('#app').innerHTML = renderWeiqiPage();
    if (typeof syncDueBadge === 'function') syncDueBadge();
    bindWeiqiPage();
    if (!tsumegoBank) {
      tsumegoBankReady.then(() => {
        if (page === 'missions' && missionsSubTab === 'weiqi') render();
      });
    }
    return;
  }
  clearWeiqiTimers();
  prevRenderBeforeWeiqi();
  const appEl = $('#app');
  if (appEl) {
    appEl.insertAdjacentHTML('afterbegin', renderWeiqiTabs());
    bindWeiqiTabs();
  }
};
