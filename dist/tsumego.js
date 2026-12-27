// v2: 101weiqi-style High-Dan (2K–5D+) & Kyu (15K–3K) Go Tsumego Stage Challenge inside "生活故事" (missions).
// Dan Bank: 2,364 verified problems from 《碁经众妙》, 段位手筋408, 《玄玄棋经》, 《官子谱》.
// Kyu Bank: 298 solver-proven corner problems from ko-toolbox/tsumego.koplugin (GPL-3.0).

const CUSTOM_SGF_KEY = 'wortbild-sgf-v1';

function defaultWeiqiState() {
  return {
    unlockedStage: 0,
    danUnlockedStage: 0,
    solved: {},
    wrong: {},
    stats: {
      attempted: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      clearedStages: [],
      danClearedStages: []
    },
    dailyDone: {},
    confirmMode: false,
    timerEnabled: true,
    soundEnabled: true,
    randomOrient: false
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
state.weiqi.stats.clearedStages = Array.isArray(state.weiqi.stats.clearedStages) ? state.weiqi.stats.clearedStages : [];
state.weiqi.stats.danClearedStages = Array.isArray(state.weiqi.stats.danClearedStages) ? state.weiqi.stats.danClearedStages : [];

function loadCustomSgfProblems() {
  try {
    const arr = JSON.parse(localStorage.getItem(CUSTOM_SGF_KEY));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function saveCustomSgfProblems(list) {
  try {
    localStorage.setItem(CUSTOM_SGF_KEY, JSON.stringify(list));
  } catch {
    toast('本地存储空间不足，无法保存更多自定义 SGF。');
  }
}

const WEIQI_N = 19;
const WEIQI_EMPTY = 0;
const WEIQI_BLACK = 1;
const WEIQI_WHITE = 2;
const WEIQI_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const WEIQI_COORD_COLS = 'ABCDEFGHJKLMNOPQRST'; // traditional Go skips I
const WEIQI_DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const WEIQI_STAGE_SIZE = 10;
const WEIQI_PASS_SCORE = 8;
const WEIQI_DAN_TIME_LIMIT = 60;
const WEIQI_KYU_TIME_LIMIT = 45;
const WEIQI_MAX_HEARTS = 3;
const WEIQI_PAGE_SIZE = 60;

let tsumegoDanBank = null;
let tsumegoKyuBank = null;
let tsumegoBank = null; // alias kept for compatibility (points to active tier)
let tsumegoDanById = new Map();
let tsumegoKyuById = new Map();
let customSgfProblems = loadCustomSgfProblems();
let customSgfById = new Map(customSgfProblems.map(p => [p.id, p]));
let tsumegoBankError = '';

const tsumegoDanReady = (async () => {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('./content/tsumego-dan-bank.json?v=18');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.problems) && Array.isArray(data.stages)) {
      tsumegoDanBank = data;
      tsumegoDanById = new Map(data.problems.map(p => [p.id, p]));
      if (!tsumegoBank) tsumegoBank = data;
      return data;
    }
  } catch (err) {
    tsumegoBankError = err?.message || '高段题库加载失败';
  }
  return null;
})();

const tsumegoKyuReady = (async () => {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('./content/tsumego-bank.json?v=18');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.problems) && Array.isArray(data.stages)) {
      tsumegoKyuBank = data;
      tsumegoKyuById = new Map(data.problems.map(p => [p.id, p]));
      return data;
    }
  } catch {}
  return null;
})();

const tsumegoBankReady = tsumegoDanReady;

function findWeiqiProblem(id) {
  const numId = Number(id);
  return tsumegoDanById.get(numId) || tsumegoKyuById.get(numId) || customSgfById.get(numId) || customSgfById.get(id) || null;
}

// ===== Go Rules Engine (Supports Frame + Full 19×19 SGF, Black/White First, Variations, Sandbox) =====
function weiqiInBounds(r, c) {
  return r >= 1 && r <= WEIQI_N && c >= 1 && c <= WEIQI_N;
}
function weiqiCopyGrid(grid) {
  return grid.map(row => row.slice());
}
function weiqiHashGrid(grid) {
  let out = '';
  for (let r = 1; r <= WEIQI_N; r++) out += grid[r].slice(1).join('') + '|';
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
      if (v === WEIQI_EMPTY) libs.add(key);
      else if (v === color && !seen.has(key)) {
        seen.add(key);
        stack.push([nr, nc]);
      }
    }
  }
  return { stones, libs: libs.size };
}

class TsumegoGame {
  constructor(problem, { orient = null } = {}) {
    this.problem = problem;
    this.isSgf = !Array.isArray(problem.rows);
    this.kind = problem.kind || (problem.cat === '做活' ? 'live' : 'kill');
    this.level = problem.level || 1;
    this.playerColor = (problem.pl === 'W') ? WEIQI_WHITE : WEIQI_BLACK;
    this.oppColor = this.playerColor === WEIQI_BLACK ? WEIQI_WHITE : WEIQI_BLACK;
    if (!this.isSgf) {
      this.rows = problem.rows;
      this.FR = problem.rows.length;
      this.FC = problem.rows[0].length;
      this.orient = orient !== null ? orient : (problem.id % 8);
    } else {
      this.rows = null;
      this.FR = WEIQI_N;
      this.FC = WEIQI_N;
      this.orient = orient !== null ? orient : 0;
    }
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

  getViewportBounds() {
    if (this._bounds && this._boundsOrient === this.orient) return this._bounds;
    let rMin = WEIQI_N;
    let rMax = 1;
    let cMin = WEIQI_N;
    let cMax = 1;
    if (!this.isSgf) {
      for (let fr = 1; fr <= this.FR; fr++) {
        for (let fc = 1; fc <= this.FC; fc++) {
          const [r, c] = this.toBoard(fr, fc);
          if (r < rMin) rMin = r;
          if (r > rMax) rMax = r;
          if (c < cMin) cMin = c;
          if (c > cMax) cMax = c;
        }
      }
    } else {
      const scanPts = (str) => {
        for (let i = 0; i + 1 < (str || '').length; i += 2) {
          const [r, c] = this.pointOf(str.slice(i, i + 2));
          if (r < rMin) rMin = r;
          if (r > rMax) rMax = r;
          if (c < cMin) cMin = c;
          if (c > cMax) cMax = c;
        }
      };
      scanPts(this.problem.ab);
      scanPts(this.problem.aw);
      if (Array.isArray(this.problem.branches)) {
        for (const b of this.problem.branches.slice(0, 3)) scanPts(b.moves);
      }
      if (rMin > rMax) {
        rMin = 1; rMax = 11; cMin = 1; cMax = 11;
      }
    }
    rMin = Math.max(1, rMin - (rMin <= 2 ? rMin - 1 : 2));
    rMax = Math.min(WEIQI_N, rMax + (rMax >= WEIQI_N - 1 ? WEIQI_N - rMax : 2));
    cMin = Math.max(1, cMin - (cMin <= 2 ? cMin - 1 : 2));
    cMax = Math.min(WEIQI_N, cMax + (cMax >= WEIQI_N - 1 ? WEIQI_N - cMax : 2));

    const minSpan = this.isSgf ? 9 : 7;
    if (rMax - rMin + 1 < minSpan) {
      if (rMin === 1) rMax = Math.min(WEIQI_N, rMin + minSpan - 1);
      else rMin = Math.max(1, rMax - minSpan + 1);
    }
    if (cMax - cMin + 1 < minSpan) {
      if (cMin === 1) cMax = Math.min(WEIQI_N, cMin + minSpan - 1);
      else cMin = Math.max(1, cMax - minSpan + 1);
    }
    this._bounds = { rMin, rMax, cMin, cMax };
    this._boundsOrient = this.orient;
    return this._bounds;
  }

  isInRegion(r, c) {
    if (!weiqiInBounds(r, c)) return false;
    if (this.isSgf) {
      const b = this.getViewportBounds();
      return r >= b.rMin && r <= b.rMax && c >= b.cMin && c <= b.cMax;
    }
    const [fr, fc] = this.toFrame(r, c);
    if (fr < 1 || fr > this.FR || fc < 1 || fc > this.FC) return false;
    return this.rows[fr - 1][fc - 1] !== '#';
  }

  reset() {
    const grid = Array.from({ length: WEIQI_N + 1 }, () => new Array(WEIQI_N + 1).fill(WEIQI_EMPTY));
    if (!this.isSgf) {
      const attacker = this.kind === 'kill' ? WEIQI_BLACK : WEIQI_WHITE;
      for (let fr = 1; fr <= this.FR; fr++) {
        for (let fc = 1; fc <= this.FC; fc++) {
          const ch = this.rows[fr - 1][fc - 1];
          const v = ch === '#' ? attacker : ch === 'X' ? WEIQI_BLACK : ch === 'O' ? WEIQI_WHITE : WEIQI_EMPTY;
          const [r, c] = this.toBoard(fr, fc);
          grid[r][c] = v;
        }
      }
    } else {
      const putList = (str, val) => {
        for (let i = 0; i + 1 < (str || '').length; i += 2) {
          const [r, c] = this.pointOf(str.slice(i, i + 2));
          if (weiqiInBounds(r, c)) grid[r][c] = val;
        }
      };
      putList(this.problem.ab, WEIQI_BLACK);
      putList(this.problem.aw, WEIQI_WHITE);
    }
    this.grid = grid;
    this.node = this.problem.tree;
    this.status = 'playing'; // 'playing' | 'solved' | 'failed'
    this.history = [];
    this.lastMove = null;
    this.oppPassed = false;
    this.whitePassed = false; // legacy alias
    this.koForbiddenHash = null;
    this.hintMark = null;
    this.pendingMove = null;
    this.solutionView = null;
    this.solutionBranchIdx = 0;
    this.usedHint = false;
    this.usedSolution = false;
    this.sandboxMode = false;
    this.sandboxTurn = this.playerColor;
    this.sandboxMoves = [];
    this.sandboxSnapshot = null;
    this._bounds = null;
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

  isLegal(r, c, color = this.sandboxMode ? this.sandboxTurn : this.playerColor) {
    if (!this.sandboxMode && this.status !== 'playing') return false;
    if (!this.isInRegion(r, c)) return false;
    if (this.grid[r][c] !== WEIQI_EMPTY) return false;
    const savedGrid = this.grid;
    const savedKo = this.koForbiddenHash;
    const savedLast = this.lastMove;
    const ok = this._place(r, c, color);
    this.grid = savedGrid;
    this.koForbiddenHash = savedKo;
    this.lastMove = savedLast;
    return ok;
  }

  applyReply(replyName) {
    this.oppPassed = false;
    this.whitePassed = false;
    if (!replyName) {
      this.oppPassed = true;
      this.whitePassed = true;
      this.koForbiddenHash = null;
      return true;
    }
    const [rr, rc] = this.pointOf(replyName);
    return this._place(rr, rc, this.oppColor);
  }

  playMove(r, c, { autoReply = true } = {}) {
    if (this.sandboxMode) {
      if (!this.isInRegion(r, c)) return { outcome: 'outside' };
      const col = this.sandboxTurn;
      if (!this._place(r, c, col)) return { outcome: 'illegal' };
      this.sandboxMoves.push({ r, c, color: col, n: this.sandboxMoves.length + 1 });
      this.sandboxTurn = col === WEIQI_BLACK ? WEIQI_WHITE : WEIQI_BLACK;
      return { outcome: 'sandbox', move: { r, c, color: col } };
    }
    if (this.status !== 'playing') return { outcome: 'ignored' };
    if (!this.isInRegion(r, c)) return { outcome: 'outside' };
    if (!this._place(r, c, this.playerColor)) return { outcome: 'illegal' };

    this.hintMark = null;
    this.pendingMove = null;
    this.oppPassed = false;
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
      return { outcome: 'continue', move: { r, c, name: moveName }, reply, oppPassed: reply === '', whitePassed: reply === '' };
    }

    const refutation = Object.prototype.hasOwnProperty.call(lMap, moveName) ? lMap[moveName] : '';
    this.status = 'failed';
    if (autoReply && refutation) this.applyReply(refutation);
    return {
      outcome: 'failed',
      move: { r, c, name: moveName },
      reply: refutation,
      hasRefutation: !!refutation,
      oppPassed: refutation === ''
    };
  }

  playBlack(r, c, opts) {
    return this.playMove(r, c, opts);
  }

  enterSandbox() {
    if (this.sandboxMode) return;
    this.sandboxSnapshot = {
      grid: weiqiCopyGrid(this.grid),
      ko: this.koForbiddenHash,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
      status: this.status,
      solutionView: this.solutionView
    };
    this.solutionView = null;
    this.resetSandboxBoard();
    this.sandboxMode = true;
  }

  resetSandboxBoard() {
    const sim = new TsumegoGame(this.problem, { orient: this.orient });
    this.grid = sim.grid;
    this.koForbiddenHash = null;
    this.lastMove = null;
    this.sandboxTurn = this.playerColor;
    this.sandboxMoves = [];
  }

  sandboxUndo() {
    if (!this.sandboxMode || !this.sandboxMoves.length) return false;
    const keep = this.sandboxMoves.slice(0, -1);
    this.resetSandboxBoard();
    for (const m of keep) {
      this._place(m.r, m.c, m.color);
      this.sandboxMoves.push({ ...m });
    }
    this.sandboxTurn = keep.length
      ? (keep[keep.length - 1].color === WEIQI_BLACK ? WEIQI_WHITE : WEIQI_BLACK)
      : this.playerColor;
    return true;
  }

  exitSandbox() {
    if (!this.sandboxMode) return;
    this.sandboxMode = false;
    if (this.sandboxSnapshot) {
      this.grid = this.sandboxSnapshot.grid;
      this.koForbiddenHash = this.sandboxSnapshot.ko;
      this.lastMove = this.sandboxSnapshot.lastMove;
      this.status = this.sandboxSnapshot.status;
      this.solutionView = this.sandboxSnapshot.solutionView;
      this.sandboxSnapshot = null;
    }
    this.sandboxMoves = [];
  }

  undo() {
    if (this.sandboxMode) return this.sandboxUndo();
    if (!this.history.length) return false;
    const keepMoves = this.history.slice(0, -1);
    const keepHint = this.usedHint;
    const keepSol = this.usedSolution;
    this.reset();
    this.usedHint = keepHint;
    this.usedSolution = keepSol;
    for (const mv of keepMoves) {
      const [r, c] = this.pointOf(mv);
      this.playMove(r, c, { autoReply: true });
    }
    return true;
  }

  getHint() {
    if (this.status !== 'playing' || !this.node?.m) return null;
    const [r, c] = this.pointOf(this.node.m);
    return { r, c, name: this.node.m };
  }

  getMainLineSolution() {
    const sim = new TsumegoGame(this.problem, { orient: this.orient });
    const labels = [];
    let num = 1;
    let guard = 0;
    while (sim.status === 'playing' && sim.node?.m && guard++ < 36) {
      const mName = sim.node.m;
      const [pr, pc] = sim.pointOf(mName);
      const res = sim.playMove(pr, pc, { autoReply: true });
      labels.push({ r: pr, c: pc, n: num++, color: sim.playerColor });
      if (res.outcome === 'continue' && res.reply) {
        const [or, oc] = sim.pointOf(res.reply);
        labels.push({ r: or, c: oc, n: num++, color: sim.oppColor });
      }
    }
    return { grid: sim.grid, labels, tag: '正解', comment: this.problem.c || '' };
  }

  getBranchSolution(idx = 0) {
    const branches = this.problem.branches;
    if (!Array.isArray(branches) || !branches.length) {
      return this.getMainLineSolution();
    }
    const b = branches[Math.max(0, Math.min(branches.length - 1, idx))];
    const sim = new TsumegoGame(this.problem, { orient: this.orient });
    const labels = [];
    let col = sim.playerColor;
    let num = 1;
    for (let i = 0; i + 1 < (b.moves || '').length; i += 2) {
      const coord = b.moves.slice(i, i + 2);
      const [r, c] = sim.pointOf(coord);
      if (!sim._place(r, c, col)) break;
      labels.push({ r, c, n: num++, color: col });
      col = col === WEIQI_BLACK ? WEIQI_WHITE : WEIQI_BLACK;
    }
    return { grid: sim.grid, labels, tag: b.tag || '变化', comment: b.c || '' };
  }
}

// ===== Client-Side Local .SGF Parser =====
function parseClientSgfText(text, fileName = 'imported.sgf') {
  let i = 0;
  const n = text.length;
  const skipWs = () => { while (i < n && /\s/.test(text[i])) i++; };
  const readVal = () => {
    i++; // [
    let out = '';
    while (i < n) {
      const ch = text[i++];
      if (ch === '\\' && i < n) out += text[i++];
      else if (ch === ']') break;
      else out += ch;
    }
    return out;
  };
  const readNode = () => {
    i++; // ;
    const props = {};
    while (true) {
      skipWs();
      if (i >= n || ';()'.includes(text[i])) break;
      let k = '';
      while (i < n && /[A-Za-z]/.test(text[i])) k += text[i++];
      k = k.toUpperCase();
      if (!k) { i++; continue; }
      const vals = [];
      while (true) {
        skipWs();
        if (i < n && text[i] === '[') vals.push(readVal());
        else break;
      }
      props[k] = (props[k] || []).concat(vals);
    }
    return { props, children: [] };
  };
  const readTree = () => {
    skipWs();
    if (i >= n || text[i] !== '(') return null;
    i++;
    const nodes = [];
    const kids = [];
    while (true) {
      skipWs();
      if (i >= n) break;
      if (text[i] === ';') nodes.push(readNode());
      else if (text[i] === '(') { const sub = readTree(); if (sub) kids.push(sub); }
      else if (text[i] === ')') { i++; break; }
      else i++;
    }
    if (!nodes.length) return null;
    for (let j = 0; j < nodes.length - 1; j++) nodes[j].children.push(nodes[j + 1]);
    nodes[nodes.length - 1].children.push(...kids);
    return nodes[0];
  };

  const coordOk = s => /^[a-s]{2}$/.test(s);
  const expand = vals => {
    const out = [];
    for (const raw of vals || []) {
      const v = raw.trim().toLowerCase();
      if (coordOk(v)) out.push(v);
      else if (/^[a-s]{2}:[a-s]{2}$/.test(v)) {
        const c1 = WEIQI_LETTERS.indexOf(v[0]), r1 = WEIQI_LETTERS.indexOf(v[1]);
        const c2 = WEIQI_LETTERS.indexOf(v[3]), r2 = WEIQI_LETTERS.indexOf(v[4]);
        for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
          for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) out.push(WEIQI_LETTERS[c] + WEIQI_LETTERS[r]);
        }
      }
    }
    return [...new Set(out)];
  };
  const getMv = node => {
    if (node.props.B?.[0]) return ['B', coordOk(node.props.B[0].toLowerCase()) ? node.props.B[0].toLowerCase() : ''];
    if (node.props.W?.[0]) return ['W', coordOk(node.props.W[0].toLowerCase()) ? node.props.W[0].toLowerCase() : ''];
    return [null, null];
  };
  const buildTree = (nodes, pl, opp, depth = 0) => {
    if (depth > 28) return null;
    const pMoves = nodes.map(nd => [nd, getMv(nd)]).filter(([, [c, m]]) => c === pl && m);
    if (!pMoves.length) return null;
    const w = {}, l = {};
    let firstWin = null;
    for (const [nd, [, mv]] of pMoves) {
      const cm = (nd.props.C || []).join(' ');
      const isFail = (nd.props.TR || []).includes(mv) || /(失败|错|不行|fail|wrong)/i.test(cm);
      if (isFail) {
        const oppNode = nd.children.find(ch => getMv(ch)[0] === opp && getMv(ch)[1]);
        l[mv] = oppNode ? getMv(oppNode)[1] : '';
        continue;
      }
      const oppNode = nd.children.find(ch => getMv(ch)[0] === opp && getMv(ch)[1]);
      if (!oppNode) {
        w[mv] = 1;
      } else {
        const next = buildTree(oppNode.children, pl, opp, depth + 1);
        w[mv] = next ? { r: getMv(oppNode)[1], n: next } : 1;
      }
      if (!firstWin) firstWin = mv;
    }
    if (!firstWin) {
      const fallbackMv = pMoves[0][1][1];
      w[fallbackMv] = 1;
      firstWin = fallbackMv;
    }
    const res = { m: firstWin, w };
    if (Object.keys(l).length) res.l = l;
    return res;
  };
  const flatBranches = (rootKids) => {
    const out = [];
    const walk = (nds, path, cs, tag) => {
      if (out.length >= 6) return;
      if (!nds.length) {
        if (path.length) out.push({ tag: tag || (out.length ? '变化' : '正解'), moves: path.join(''), c: cs.join(' / ').slice(0, 120) });
        return;
      }
      for (const nd of nds) {
        const [c, m] = getMv(nd);
        const cm = (nd.props.C || []).join(' ').trim();
        if (!c || !m) { walk(nd.children, path, cs, tag); continue; }
        const t = ((nd.props.TR || []).includes(m) || /(失败|错|fail|wrong)/i.test(cm)) ? '失败' : tag;
        walk(nd.children, path.concat(m), cm ? cs.concat(cm) : cs, t);
      }
    };
    walk(rootKids, [], [], '');
    return out;
  };

  const results = [];
  while (i < n) {
    const pos = text.indexOf('(', i);
    if (pos < 0) break;
    i = pos;
    const root = readTree();
    if (!root) continue;
    const ab = expand(root.props.AB);
    const aw = expand(root.props.AW);
    if ((!ab.length && !aw.length) || !root.children.length) continue;
    const [fc] = getMv(root.children[0]);
    const pl = fc === 'W' || fc === 'B' ? fc : (root.props.PL?.[0]?.toUpperCase() === 'W' ? 'W' : 'B');
    const opp = pl === 'B' ? 'W' : 'B';
    const tree = buildTree(root.children, pl, opp);
    if (!tree) continue;
    const branches = flatBranches(root.children);
    const gn = (root.props.GN || []).join(' ').trim();
    const cm = (root.props.C || []).join(' ').trim();
    const pid = 900000 + Math.floor(Math.random() * 99999) + results.length;
    results.push({
      id: pid,
      src: 'custom',
      book: '自定义 SGF',
      title: (gn || fileName.replace(/\.sgf$/i, '')).slice(0, 32),
      cat: '自定义死活',
      rank: '自定义',
      stage: -1,
      pl,
      ab: ab.join(''),
      aw: aw.join(''),
      level: Math.max(1, Math.ceil((branches[0]?.moves?.length || 2) / 4)),
      c: cm.slice(0, 120),
      tree,
      branches
    });
  }
  return results;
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
  const cell = cols >= 13 || rows >= 13 ? 34 : 42;
  const pad = showCoords ? 26 : 14;
  const width = (cols - 1) * cell + pad * 2;
  const height = (rows - 1) * cell + pad * 2;

  const grid = game.solutionView ? game.solutionView.grid : game.grid;
  const labelsMap = new Map();
  if (game.solutionView?.labels) {
    for (const lb of game.solutionView.labels) labelsMap.set(lb.r * 100 + lb.c, lb);
  } else if (game.sandboxMode && game.sandboxMoves?.length) {
    for (const lb of game.sandboxMoves) labelsMap.set(lb.r * 100 + lb.c, lb);
  }

  const xOf = c => pad + (c - cMin) * cell;
  const yOf = r => pad + (r - rMin) * cell;

  const stars = [];
  for (const sr of [4, 10, 16]) {
    for (const sc of [4, 10, 16]) {
      if (sr >= rMin && sr <= rMax && sc >= cMin && sc <= cMax) {
        stars.push(`<circle cx="${xOf(sc)}" cy="${yOf(sr)}" r="${cell >= 40 ? 3.2 : 2.6}" fill="#4c381c"/>`);
      }
    }
  }

  const lines = [];
  for (let r = rMin; r <= rMax; r++) {
    const isEdge = r === 1 || r === WEIQI_N;
    lines.push(`<line x1="${xOf(cMin)}" y1="${yOf(r)}" x2="${xOf(cMax)}" y2="${yOf(r)}" stroke="#4a3519" stroke-width="${isEdge ? 2.2 : 1.05}" stroke-linecap="square"/>`);
  }
  for (let c = cMin; c <= cMax; c++) {
    const isEdge = c === 1 || c === WEIQI_N;
    lines.push(`<line x1="${xOf(c)}" y1="${yOf(rMin)}" x2="${xOf(c)}" y2="${yOf(rMax)}" stroke="#4a3519" stroke-width="${isEdge ? 2.2 : 1.05}" stroke-linecap="square"/>`);
  }

  const coords = [];
  if (showCoords) {
    const labelY = rMin === 1 ? height - 7 : 13;
    const labelX = cMin === 1 ? width - 11 : 11;
    const fs = cell >= 40 ? 10.5 : 9.2;
    for (let c = cMin; c <= cMax; c++) {
      coords.push(`<text x="${xOf(c)}" y="${labelY}" text-anchor="middle" font-size="${fs}" fill="#6b512b" font-family="ui-sans-serif, system-ui">${WEIQI_COORD_COLS[c - 1]}</text>`);
    }
    for (let r = rMin; r <= rMax; r++) {
      coords.push(`<text x="${labelX}" y="${yOf(r) + 3.2}" text-anchor="middle" font-size="${fs}" fill="#6b512b" font-family="ui-sans-serif, system-ui">${WEIQI_N + 1 - r}</text>`);
    }
  }

  const stones = [];
  const stoneR = cell * 0.455;
  const numFs = cell >= 40 ? 13.5 : 11;
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      const v = grid[r][c];
      const cx = xOf(c);
      const cy = yOf(r);
      const lb = labelsMap.get(r * 100 + c);

      if (v === WEIQI_BLACK || v === WEIQI_WHITE) {
        const fill = v === WEIQI_BLACK ? 'url(#wBlackStone)' : 'url(#wWhiteStone)';
        const stroke = v === WEIQI_BLACK ? '#121212' : '#9c927d';
        stones.push(`<circle cx="${cx + 1.1}" cy="${cy + 1.6}" r="${stoneR}" fill="rgba(42,28,10,0.28)"/>`);
        stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR}" fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>`);
        if (lb) {
          stones.push(`<text x="${cx}" y="${cy + numFs * 0.36}" text-anchor="middle" font-size="${numFs}" font-weight="700" fill="${v === WEIQI_BLACK ? '#fffdf5' : '#262119'}" font-family="ui-sans-serif, system-ui">${lb.n}</text>`);
        } else if (!game.solutionView && game.lastMove && game.lastMove.r === r && game.lastMove.c === c) {
          stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR * 0.28}" fill="${v === WEIQI_BLACK ? '#f7f3e8' : '#c93c2b'}"/>`);
        }
      } else if (lb) {
        const isBlack = lb.color === WEIQI_BLACK;
        stones.push(`<circle cx="${cx}" cy="${cy}" r="${stoneR * 0.72}" fill="${isBlack ? 'rgba(30,30,30,0.82)' : 'rgba(255,252,244,0.88)'}" stroke="${isBlack ? '#111' : '#8c826e'}" stroke-width="1"/>`);
        stones.push(`<text x="${cx}" y="${cy + numFs * 0.34}" text-anchor="middle" font-size="${numFs - 1}" font-weight="700" fill="${isBlack ? '#fff' : '#262119'}">${lb.n}</text>`);
      }
    }
  }

  if (!game.solutionView && !game.sandboxMode && game.hintMark) {
    const { r, c } = game.hintMark;
    if (r >= rMin && r <= rMax && c >= cMin && c <= cMax) {
      const sz = cell * 0.42;
      stones.push(`<rect x="${xOf(c) - sz / 2}" y="${yOf(r) - sz / 2}" width="${sz}" height="${sz}" rx="3" fill="rgba(62,125,75,0.22)" stroke="#2e7d47" stroke-width="2.4"/>`);
    }
  }

  if (!game.solutionView && game.pendingMove) {
    const { r, c } = game.pendingMove;
    if (r >= rMin && r <= rMax && c >= cMin && c <= cMax && grid[r][c] === WEIQI_EMPTY) {
      const previewColor = (game.sandboxMode ? game.sandboxTurn : game.playerColor) === WEIQI_BLACK ? 'rgba(26,26,26,0.52)' : 'rgba(255,252,244,0.75)';
      stones.push(`<circle cx="${xOf(c)}" cy="${yOf(r)}" r="${stoneR}" fill="${previewColor}" stroke="#2e7d47" stroke-width="2.4"/>`);
    }
  }

  const hits = [];
  if (interactive && !game.solutionView && (game.sandboxMode || game.status === 'playing')) {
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
let missionsSubTab = 'weiqi'; // 'weiqi' | 'stories'
let weiqiTier = 'dan'; // 'dan' (default 2K–5D+) | 'kyu' (15K–3K)
let weiqiView = 'lobby'; // 'lobby' | 'play' | 'practice' | 'summary'
let weiqiMode = 'stage'; // 'stage' | 'free' | 'wrong' | 'daily'
let weiqiGame = null;
let weiqiBusy = false;
let weiqiFeedback = '';
let weiqiFeedbackNote = '';
let weiqiTimerId = 0;
let weiqiReplyTimerId = 0;
let weiqiSecondsLeft = WEIQI_DAN_TIME_LIMIT;
let weiqiSession = null;
let weiqiPracticeFilter = 'all';
let weiqiPracticeBook = 'all';
let weiqiPracticeStage = 'all';
let weiqiPracticeLimit = WEIQI_PAGE_SIZE;
let weiqiPracticeQueue = [];
let weiqiPracticeIdx = 0;
let weiqiQuestionGraded = false;
let weiqiQuestionOutcome = '';

function currentBank() {
  return weiqiTier === 'kyu' ? tsumegoKyuBank : tsumegoDanBank;
}
function currentTimeLimit() {
  return weiqiTier === 'kyu' ? WEIQI_KYU_TIME_LIMIT : WEIQI_DAN_TIME_LIMIT;
}
function currentUnlockedStage() {
  const bank = currentBank();
  if (!bank?.stages?.length) return 0;
  const raw = weiqiTier === 'kyu' ? state.weiqi.unlockedStage : state.weiqi.danUnlockedStage;
  return Math.min(bank.stages.length - 1, Math.max(0, Number(raw || 0)));
}
function currentClearedStages() {
  return weiqiTier === 'kyu' ? state.weiqi.stats.clearedStages : state.weiqi.stats.danClearedStages;
}
function clearWeiqiTimers() {
  if (weiqiTimerId) { clearInterval(weiqiTimerId); weiqiTimerId = 0; }
  if (weiqiReplyTimerId) { clearTimeout(weiqiReplyTimerId); weiqiReplyTimerId = 0; }
}
function problemPromptLabel(p) {
  const who = p.pl === 'W' ? '○ 白先' : '● 黑先';
  if (p.cat) return `${who} · ${p.cat}`;
  return p.kind === 'live' ? `${who}做活` : `${who}杀棋`;
}
function getDailyProblemId() {
  const bank = tsumegoDanBank || tsumegoKyuBank;
  if (!bank?.problems?.length) return 0;
  const dStr = typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10);
  const hash = [...dStr].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 13);
  return bank.problems[hash % bank.problems.length].id;
}
function weiqiWrongIds() {
  return Object.keys(state.weiqi.wrong || {}).map(Number).filter(id => !!findWeiqiProblem(id));
}
function weiqiAccuracy() {
  const a = state.weiqi.stats?.attempted || 0;
  const c = state.weiqi.stats?.correct || 0;
  return a > 0 ? Math.round((c / a) * 100) : 0;
}
function currentWeiqiRankLabel() {
  const bank = currentBank();
  if (!bank?.stages?.length) return weiqiTier === 'kyu' ? '15K' : '2K';
  return bank.stages[currentUnlockedStage()].rank;
}

function startWeiqiCountdown() {
  clearInterval(weiqiTimerId);
  weiqiTimerId = 0;
  if (weiqiView !== 'play' || weiqiMode !== 'stage' || !state.weiqi.timerEnabled || weiqiQuestionGraded) return;
  if (!weiqiGame || weiqiGame.status !== 'playing' || weiqiGame.sandboxMode) return;
  const limit = currentTimeLimit();
  weiqiSecondsLeft = limit;
  weiqiTimerId = setInterval(() => {
    if (page !== 'missions' || missionsSubTab !== 'weiqi' || weiqiView !== 'play' || weiqiQuestionGraded || !weiqiGame || weiqiGame.status !== 'playing' || weiqiGame.sandboxMode) {
      clearInterval(weiqiTimerId);
      weiqiTimerId = 0;
      return;
    }
    weiqiSecondsLeft = Math.max(0, weiqiSecondsLeft - 1);
    const numEl = $('#weiqiTimerNum');
    const barEl = $('#weiqiTimerBar');
    if (numEl) numEl.textContent = `${weiqiSecondsLeft}s`;
    if (barEl) {
      barEl.style.width = `${Math.round((weiqiSecondsLeft / limit) * 100)}%`;
      barEl.classList.toggle('low', weiqiSecondsLeft <= 12);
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
  weiqiFeedbackNote = '思考超时！本题已收入错题本，可点「看正解 / 变化图」或「试下研究」复盘（复盘不再重复计错）。';
  if (!weiqiQuestionGraded) {
    weiqiQuestionGraded = true;
    weiqiQuestionOutcome = 'failed';
    recordWeiqiAttempt(weiqiGame.problem.id, false);
    if (weiqiMode === 'stage' && weiqiSession) {
      weiqiSession.hearts = Math.max(0, weiqiSession.hearts - 1);
      if (!weiqiSession.wrongIds.includes(weiqiGame.problem.id)) {
        weiqiSession.wrongIds.push(weiqiGame.problem.id);
      }
    }
  }
  renderWeiqiBoardUpdate();
}

function pickStageRunIds(stageIdx) {
  const stage = currentBank()?.stages?.[stageIdx];
  if (!stage) return [];
  const unsolved = stage.ids.filter(id => !state.weiqi.solved[id]);
  const pool = [...unsolved, ...stage.ids.filter(id => state.weiqi.solved[id])];
  const take = Math.min(WEIQI_STAGE_SIZE, pool.length);
  // Shuffle unsolved pool lightly so repeated 2K/1K/1D runs stay fresh
  const head = pool.slice(0, Math.min(40, pool.length));
  for (let i = head.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [head[i], head[j]] = [head[j], head[i]];
  }
  return head.slice(0, take);
}

function launchWeiqiStage(stageIdx) {
  if (!currentBank()) return;
  clearWeiqiTimers();
  const ids = pickStageRunIds(stageIdx);
  if (!ids.length) return;
  weiqiMode = 'stage';
  weiqiView = 'play';
  weiqiSession = {
    tier: weiqiTier,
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
  const prob = findWeiqiProblem(id);
  if (!prob) return;
  clearWeiqiTimers();
  const orient = state.weiqi.randomOrient
    ? Math.floor(Math.random() * 8)
    : (Array.isArray(prob.rows) ? prob.id % 8 : 0);
  weiqiGame = new TsumegoGame(prob, { orient });
  weiqiQuestionGraded = false;
  weiqiQuestionOutcome = '';
  weiqiBusy = false;
  weiqiFeedback = '';
  weiqiFeedbackNote = '';
  weiqiSecondsLeft = currentTimeLimit();
  render();
  startWeiqiCountdown();
}

function finishWeiqiStageRun() {
  clearWeiqiTimers();
  const bank = weiqiSession?.tier === 'kyu' ? tsumegoKyuBank : tsumegoDanBank;
  if (!weiqiSession || !bank) return;
  const sIdx = weiqiSession.stageIdx;
  const stage = bank.stages[sIdx];
  const passed = weiqiSession.correct >= Math.min(WEIQI_PASS_SCORE, weiqiSession.ids.length) && weiqiSession.hearts > 0;
  if (passed) {
    const clearedArr = weiqiSession.tier === 'kyu' ? state.weiqi.stats.clearedStages : state.weiqi.stats.danClearedStages;
    if (!clearedArr.includes(sIdx)) clearedArr.push(sIdx);
    const key = weiqiSession.tier === 'kyu' ? 'unlockedStage' : 'danUnlockedStage';
    if (sIdx + 1 > (state.weiqi[key] || 0)) {
      state.weiqi[key] = Math.min(bank.stages.length - 1, sIdx + 1);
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

function getFilteredPracticeProblems() {
  const wrongSet = new Set(weiqiWrongIds());
  let source = [];
  if (weiqiPracticeBook === 'custom') {
    source = customSgfProblems;
  } else if (weiqiTier === 'kyu') {
    source = tsumegoKyuBank?.problems || [];
  } else {
    source = [...customSgfProblems, ...(tsumegoDanBank?.problems || [])];
  }
  return source.filter(p => {
    if (weiqiPracticeBook !== 'all' && weiqiPracticeBook !== 'custom' && p.src !== weiqiPracticeBook) return false;
    if (weiqiPracticeStage !== 'all' && String(p.stage) !== weiqiPracticeStage) return false;
    if (weiqiPracticeFilter === 'wrong') return wrongSet.has(p.id);
    if (weiqiPracticeFilter === 'unsolved') return !state.weiqi.solved[p.id];
    if (weiqiPracticeFilter === 'live') return p.cat === '做活' || p.kind === 'live';
    if (weiqiPracticeFilter === 'kill') return p.cat === '杀棋' || p.kind === 'kill';
    if (weiqiPracticeFilter === 'ko') return p.cat === '打劫';
    if (weiqiPracticeFilter === 'semeai') return p.cat === '杀气' || p.cat === '倒扑';
    if (weiqiPracticeFilter === 'guanzipu') return p.cat === '官子死活';
    return true;
  });
}

function renderWeiqiTabs() {
  return `<div class="weiqi-main-tabs" role="tablist" aria-label="生活故事板块切换">
    <button type="button" class="weiqi-main-tab ${missionsSubTab === 'weiqi' ? 'active' : ''}" data-mission-tab="weiqi">● 围棋死活闯关 <small>2K–5D+</small></button>
    <button type="button" class="weiqi-main-tab ${missionsSubTab === 'stories' ? 'active' : ''}" data-mission-tab="stories">⚑ 德语生活故事 <small>3 个场景</small></button>
  </div>`;
}

function renderWeiqiLobby() {
  const bank = currentBank();
  if (!bank) {
    return `<section class="panel weiqi-loading">${tsumegoBankError ? `<strong>题库加载失败：${esc(tsumegoBankError)}</strong><button type="button" class="secondary" id="retryWeiqiLoad">重试</button>` : '正在加载 2,364 道高段古谱死活题库…'}</section>`;
  }
  const danCount = tsumegoDanBank?.count || 0;
  const kyuCount = tsumegoKyuBank?.count || 298;
  const solvedTotal = Object.keys(state.weiqi.solved || {}).length;
  const solvedInTier = bank.problems.filter(p => state.weiqi.solved[p.id]).length;
  const wrongTotal = weiqiWrongIds().length;
  const dailyId = getDailyProblemId();
  const dailyProb = findWeiqiProblem(dailyId);
  const todayKey = typeof day === 'function' ? day() : new Date().toISOString().slice(0, 10);
  const dailyDoneToday = state.weiqi.dailyDone?.[todayKey] === dailyId;
  const unlockedIdx = currentUnlockedStage();
  const clearedList = currentClearedStages();

  return `<section class="intro weiqi-intro">
      <div>
        <div class="eyebrow">${weiqiTier === 'dan' ? 'HIGH-DAN TSUMEGO · 业余高段专场（2K → 5D+）' : 'KYU WARMUP · 级位热身（15K → 3K）'}</div>
        <h1>${weiqiTier === 'dan' ? '古谱名著 · 高段死活闯关。' : '级位热身 · 基础死活训练。'}</h1>
        <p>${weiqiTier === 'dan'
          ? '内置《碁经众妙》(520) + 段位手筋(407) + 《玄玄棋经》(347) + 《官子谱》(1,090)，共 2,364 题，全部经过 19×19 围棋规则校验。'
          : '内置 298 道经求解器完全验证的基础角部死活题，适合热身和练急所。'}</p>
      </div>
      <div class="weiqi-hero-actions">
        <button type="button" class="secondary" id="openWeiqiPractice">📚 典籍题库 / 错题本（${wrongTotal}）</button>
        <button type="button" class="secondary" id="triggerSgfImport">📂 导入 SGF${customSgfProblems.length ? `（${customSgfProblems.length}）` : ''}</button>
        <a class="secondary weiqi-ext-link" href="https://www.101weiqi.com/" target="_blank" rel="noopener noreferrer">101围棋官网 ↗</a>
        <input id="sgfFileInput" type="file" accept=".sgf,text/plain" multiple hidden>
      </div>
    </section>
    <div class="weiqi-tier-switch" role="group" aria-label="选择难度题库">
      <button type="button" class="weiqi-tier-pill ${weiqiTier === 'dan' ? 'active' : ''}" data-wq-tier="dan">🔥 高段闯关（2K → 5D+ · ${danCount} 题）</button>
      <button type="button" class="weiqi-tier-pill ${weiqiTier === 'kyu' ? 'active' : ''}" data-wq-tier="kyu">🌱 级位热身（15K–3K · ${kyuCount} 题）</button>
    </div>
    <div class="weiqi-stats-row">
      <div class="panel weiqi-stat"><strong>${currentWeiqiRankLabel()}</strong><small>当前闯关段位</small></div>
      <div class="panel weiqi-stat"><strong>${solvedInTier}<small>/${bank.count}</small></strong><small>本库已攻克（总 ${solvedTotal}）</small></div>
      <div class="panel weiqi-stat"><strong>${weiqiAccuracy()}%</strong><small>总正确率</small></div>
      <div class="panel weiqi-stat"><strong>${state.weiqi.stats?.bestStreak || 0}</strong><small>最高连胜</small></div>
    </div>
    ${dailyProb ? `<article class="panel weiqi-daily-banner">
      <div>
        <div class="eyebrow">DAILY DAN TSUMEGO · 每日高段一题</div>
        <h3>${esc(dailyProb.title || `#${dailyProb.id}`)} · ${esc(dailyProb.rank)} · ${esc(problemPromptLabel(dailyProb))}</h3>
        <p>${dailyDoneToday ? '✓ 今天的每日一题已完成，随时可再练或试下研究。' : `来自 ${esc(dailyProb.book || '经典题库')} · 约 ${dailyProb.level} 手变化，保持每日计算手感。`}</p>
      </div>
      <button type="button" class="primary" id="startWeiqiDaily">${dailyDoneToday ? '再练一遍' : '立即挑战'} →</button>
    </article>` : ''}
    <div class="section-heading">
      <h2>${weiqiTier === 'dan' ? '高段闯关阶梯' : '级位热身阶梯'} <span>${weiqiTier === 'dan' ? '8 STAGES · 2K → 5D+' : '12 STAGES · 15K → 1D–2D'}</span></h2>
      <span class="weiqi-rule-note">每关 10 题 · ${currentTimeLimit()}秒/题（可关） · 3 颗心容错 · 答对 ≥ 8 题晋级</span>
    </div>
    <div class="weiqi-stage-grid">
      ${bank.stages.map(st => {
        const solvedInStage = st.ids.filter(id => state.weiqi.solved[id]).length;
        const pct = Math.round((solvedInStage / st.ids.length) * 100);
        const cleared = clearedList.includes(st.idx);
        const isCurrent = st.idx === unlockedIdx && !cleared;
        const isAbove = st.idx > unlockedIdx;
        return `<article class="panel weiqi-stage-card ${cleared ? 'cleared' : isCurrent ? 'current' : ''}">
          <div class="weiqi-stage-top">
            <span class="weiqi-rank-badge ${weiqiTier === 'dan' ? 'dan' : ''}">${esc(st.rank)}</span>
            <span class="weiqi-stage-status">${cleared ? '✓ 已通关' : isCurrent ? '当前关' : isAbove ? '自由挑战' : '可复习'}</span>
          </div>
          <h3>${esc(st.title)}</h3>
          <p>${esc(st.desc)}</p>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <div class="weiqi-stage-foot">
            <span>已掌握 ${solvedInStage} / ${st.ids.length}</span>
            <button type="button" class="${isCurrent ? 'primary' : 'secondary'}" data-start-stage="${st.idx}">${cleared ? '再闯一次' : '开始闯关'} →</button>
          </div>
        </article>`;
      }).join('')}
    </div>`;
}

function renderWeiqiPracticeList() {
  const wrongSet = new Set(weiqiWrongIds());
  const filtered = getFilteredPracticeProblems();
  const shown = filtered.slice(0, weiqiPracticeLimit);
  return `<div class="weiqi-subnav">
      <div class="weiqi-subnav-left">
        <button type="button" class="secondary" id="backWeiqiLobby">← 返回闯关大厅</button>
        <button type="button" class="secondary" id="triggerSgfImport">📂 导入本地 SGF</button>
        <input id="sgfFileInput" type="file" accept=".sgf,text/plain" multiple hidden>
      </div>
      <div class="weiqi-filter-row">
        ${[['all', `全部 ${filtered.length}`], ['wrong', `错题本 ${wrongSet.size}`], ['unsolved', '未做'], ['live', '做活'], ['kill', '杀棋'], ...(weiqiTier === 'dan' ? [['ko', '打劫'], ['semeai', '杀气/倒扑'], ['guanzipu', '官子死活']] : [])].map(([k, lbl]) => `<button type="button" class="vocab-filter ${weiqiPracticeFilter === k ? 'active' : ''}" data-wq-filter="${k}">${lbl}</button>`).join('')}
        ${weiqiTier === 'dan' ? `<select id="wqBookSelect" class="weiqi-stage-select" aria-label="按典籍筛选">
          <option value="all" ${weiqiPracticeBook === 'all' ? 'selected' : ''}>全部典籍</option>
          <option value="gokyo" ${weiqiPracticeBook === 'gokyo' ? 'selected' : ''}>《碁经众妙》 (520)</option>
          <option value="dan408" ${weiqiPracticeBook === 'dan408' ? 'selected' : ''}>段位手筋408 (407)</option>
          <option value="xuanxuan" ${weiqiPracticeBook === 'xuanxuan' ? 'selected' : ''}>《玄玄棋经》 (347)</option>
          <option value="guanzipu" ${weiqiPracticeBook === 'guanzipu' ? 'selected' : ''}>《官子谱》 (1,090)</option>
          ${customSgfProblems.length ? `<option value="custom" ${weiqiPracticeBook === 'custom' ? 'selected' : ''}>自定义 SGF (${customSgfProblems.length})</option>` : ''}
        </select>` : ''}
        <select id="wqStageSelect" class="weiqi-stage-select" aria-label="按段位筛选">
          <option value="all" ${weiqiPracticeStage === 'all' ? 'selected' : ''}>全部级位</option>
          ${(currentBank()?.stages || []).map(s => `<option value="${s.idx}" ${weiqiPracticeStage === String(s.idx) ? 'selected' : ''}>${esc(s.rank)} · ${esc(s.title)}</option>`).join('')}
        </select>
      </div>
    </div>
    ${shown.length ? `<div class="weiqi-prob-grid">${shown.map((p, idx) => {
      const isSolved = !!state.weiqi.solved[p.id];
      const isWrong = wrongSet.has(p.id);
      return `<button type="button" class="panel weiqi-prob-card ${isSolved ? 'solved' : isWrong ? 'wrong' : ''}" data-wq-open-id="${p.id}" data-wq-open-idx="${idx}">
        <div class="weiqi-prob-top">
          <span class="weiqi-rank-mini">${esc(p.rank || '练习')}</span>
          <small>${p.pl === 'W' ? '○白先' : '●黑先'}</small>
        </div>
        <strong>${esc(p.title || `#${p.id}`)}</strong>
        <span class="weiqi-prob-state">${isSolved ? '✓ 已掌握' : isWrong ? '× 待复盘' : `${esc(p.cat || '死活')} · 约${p.level}手`}</span>
      </button>`;
    }).join('')}</div>
    ${filtered.length > shown.length ? `<div class="weiqi-load-more"><button type="button" class="secondary" id="wqLoadMore">加载更多（当前 ${shown.length} / ${filtered.length}）</button></div>` : ''}`
    : `<div class="panel vocab-empty"><strong>当前筛选下没有题目</strong><p>${weiqiPracticeFilter === 'wrong' ? '错题本还是空的，保持得很棒！' : '换一个筛选条件试试，或点击上方「导入本地 SGF」。'}</p></div>`}`;
}

function formatMoveSequence(labels) {
  return (labels || [])
    .map(lb => `${lb.n}.${lb.color === WEIQI_BLACK ? '●' : '○'}${WEIQI_COORD_COLS[lb.c - 1]}${WEIQI_N + 1 - lb.r}`)
    .join(' → ');
}

function renderWeiqiFeedbackHtml() {
  if (!weiqiGame) return '';
  const whoText = weiqiGame.playerColor === WEIQI_BLACK ? '● 黑棋' : '○ 白棋';
  if (weiqiGame.sandboxMode) {
    const turnStr = weiqiGame.sandboxTurn === WEIQI_BLACK ? '● 黑棋' : '○ 白棋';
    return `<div class="weiqi-banner info"><strong>♟ 自由试下研究中（轮到 ${turnStr}）</strong><p>黑白交替自由摆棋，完整支持提子与打劫规则（已摆 ${weiqiGame.sandboxMoves.length} 手）。</p></div>`;
  }
  if (weiqiGame.solutionView) {
    const branches = weiqiGame.problem.branches || [];
    const seqText = formatMoveSequence(weiqiGame.solutionView.labels);
    const tabsHtml = branches.length > 1
      ? `<div class="weiqi-var-tabs">${branches.map((b, i) => `<button type="button" class="weiqi-var-tab ${weiqiGame.solutionBranchIdx === i ? 'active' : ''} ${b.tag === '失败' ? 'fail' : ''}" data-wq-branch="${i}">${esc(b.tag)}${i > 0 ? i : ''}</button>`).join('')}</div>`
      : '';
    return `<div class="weiqi-banner info">
      <strong>📖 ${esc(weiqiGame.solutionView.tag || '正解')}变化图</strong>
      ${tabsHtml}
      ${weiqiGame.solutionView.comment ? `<p class="weiqi-sol-comment">古谱注：${esc(weiqiGame.solutionView.comment)}</p>` : ''}
      <p class="weiqi-sol-seq">${esc(seqText || '见棋盘编号')}</p>
    </div>`;
  }
  if (weiqiFeedback === 'solved') {
    return `<div class="weiqi-banner ok"><strong>✓ 解答正确！</strong><p>${esc(weiqiFeedbackNote || '已完整走出正解变化，可点「看正解 / 变化图」核对其他分支或「试下研究」。')}</p></div>`;
  }
  if (weiqiFeedback === 'failed' || weiqiFeedback === 'timeout') {
    return `<div class="weiqi-banner err"><strong>× ${weiqiFeedback === 'timeout' ? '思考超时' : '这一手有误'}</strong><p>${esc(weiqiFeedbackNote || '偏离正解变化。可点「看正解 / 变化图」对照研究。')}</p></div>`;
  }
  if (weiqiFeedback === 'continue') {
    return `<div class="weiqi-banner info"><strong>${whoText} 好棋！请继续</strong><p>${weiqiGame.oppPassed ? '对手脱先，请继续补完正解！' : '对手已应手（红点处），请走出下一手关键点。'}</p></div>`;
  }
  if (weiqiQuestionGraded) {
    return `<div class="weiqi-banner neutral">
      <strong>复盘试下中 · ${esc(problemPromptLabel(weiqiGame.problem))}</strong>
      <p>可自由在棋盘摆各种变化验证算路，本题已结算，不再扣心或重复计错。</p>
    </div>`;
  }
  return `<div class="weiqi-banner neutral">
    <strong>${esc(problemPromptLabel(weiqiGame.problem))}</strong>
    <p>${weiqiGame.problem.c ? esc(weiqiGame.problem.c) : `${whoText}先手。${state.weiqi.confirmMode ? '点选交叉点预览，再点确认落子。' : '点击交叉点直接落子。'}`}</p>
  </div>`;
}

function renderWeiqiControlsHtml(isStage, solvedNow) {
  if (weiqiGame?.sandboxMode) {
    return `<div class="weiqi-btn-row">
      <button type="button" class="secondary" id="wqSandboxUndo" ${weiqiGame.sandboxMoves.length ? '' : 'disabled'}>↶ 退一手</button>
      <button type="button" class="secondary" id="wqSandboxReset">↻ 重置摆盘</button>
      <button type="button" class="primary" id="wqExitSandbox">退出试下</button>
    </div>`;
  }
  if (weiqiGame?.solutionView) {
    return `<div class="weiqi-btn-row">
      <button type="button" class="secondary" id="wqHideSol">回到实战</button>
      <button type="button" class="secondary" id="wqSandbox">♟ 试下研究</button>
      <button type="button" class="secondary" id="wqRetry">↻ 重做</button>
    </div>
    <button type="button" class="primary wide" id="wqNext">${isStage && (weiqiSession.hearts <= 0 || weiqiSession.cursor + 1 >= weiqiSession.ids.length) ? '查看闯关结算 →' : '下一题 →'}</button>`;
  }
  if (isStage) {
    return solvedNow
      ? `<div class="weiqi-btn-row">
          <button type="button" class="secondary" id="wqShowSol">📖 正解/变化图</button>
          <button type="button" class="secondary" id="wqSandbox">♟ 试下研究</button>
          <button type="button" class="secondary" id="wqRetry">↻ 复盘</button>
        </div>
        <button type="button" class="primary wide" id="wqNext">${weiqiSession.hearts <= 0 || weiqiSession.cursor + 1 >= weiqiSession.ids.length ? '查看闯关结算 →' : '下一题 →'}</button>`
      : `<div class="weiqi-btn-row">
          <button type="button" class="secondary" id="wqSkip">跳过本题</button>
        </div>`;
  }
  return `<div class="weiqi-btn-row">
      <button type="button" class="secondary" id="wqUndo" ${weiqiGame?.history?.length ? '' : 'disabled'}>↶ 悔棋</button>
      <button type="button" class="secondary" id="wqRetry">↻ 重做</button>
      <button type="button" class="secondary" id="wqHint" ${weiqiGame?.status === 'playing' ? '' : 'disabled'}>💡 提示</button>
      <button type="button" class="secondary" id="wqShowSol">📖 变化图</button>
      <button type="button" class="secondary" id="wqSandbox">♟ 试下</button>
    </div>
    <div class="weiqi-btn-row">
      ${weiqiPracticeIdx > 0 ? `<button type="button" class="secondary" id="wqPrev">← 上一题</button>` : ''}
      <button type="button" class="primary" id="wqNext">${weiqiPracticeIdx + 1 < weiqiPracticeQueue.length ? '下一题 →' : '完成返回 →'}</button>
    </div>`;
}

function renderWeiqiHeartsContent() {
  if (!weiqiSession) return '';
  return `${'♥'.repeat(weiqiSession.hearts)}<i>${'♥'.repeat(Math.max(0, WEIQI_MAX_HEARTS - weiqiSession.hearts))}</i>`;
}

function renderWeiqiBoardView() {
  if (!weiqiGame) return renderWeiqiLobby();
  const prob = weiqiGame.problem;
  const isStage = weiqiMode === 'stage' && !!weiqiSession;
  const bank = weiqiSession?.tier === 'kyu' ? tsumegoKyuBank : tsumegoDanBank;
  const st = isStage ? bank?.stages?.[weiqiSession.stageIdx] : null;
  const heartsHtml = isStage
    ? `<span class="weiqi-hearts" id="weiqiHearts" aria-label="剩余生命 ${weiqiSession.hearts}">${renderWeiqiHeartsContent()}</span>`
    : '';
  const solvedNow = weiqiGame.status === 'solved' || weiqiGame.status === 'failed' || weiqiQuestionGraded;
  const limit = currentTimeLimit();
  const timerPct = Math.round((weiqiSecondsLeft / limit) * 100);

  return `<div class="weiqi-play-wrap">
    <div class="weiqi-play-top">
      <button type="button" class="secondary" id="exitWeiqiPlay">← ${isStage ? '退出闯关' : weiqiMode === 'daily' ? '返回大厅' : '返回题库'}</button>
      <div class="weiqi-play-meta">
        <span class="weiqi-rank-badge ${weiqiTier === 'dan' ? 'dan' : ''}">${esc(prob.rank || '练习')}</span>
        <strong>${isStage ? `${esc(st?.title || '')} · 第 ${weiqiSession.cursor + 1}/${weiqiSession.ids.length} 题` : weiqiMode === 'daily' ? `每日一题 · ${esc(prob.book || '')}` : `${esc(prob.title || `#${prob.id}`)} · ${weiqiPracticeIdx + 1}/${weiqiPracticeQueue.length}`}</strong>
        ${heartsHtml}
      </div>
      <div class="weiqi-toggles">
        ${isStage ? `<button type="button" class="weiqi-chip ${state.weiqi.timerEnabled ? 'active' : ''}" id="toggleWqTimer">${state.weiqi.timerEnabled ? `⏱ <span id="weiqiTimerNum">${weiqiSecondsLeft}s</span>` : '不限时'}</button>` : ''}
        <button type="button" class="weiqi-chip ${state.weiqi.randomOrient ? 'active' : ''}" id="toggleWqOrient" title="随机旋转镜像棋盘">🔀 变向</button>
        <button type="button" class="weiqi-chip ${state.weiqi.confirmMode ? 'active' : ''}" id="toggleWqConfirm">${state.weiqi.confirmMode ? '点选确认' : '直接落子'}</button>
        <button type="button" class="weiqi-chip ${state.weiqi.soundEnabled ? 'active' : ''}" id="toggleWqSound" aria-label="落子音效">${state.weiqi.soundEnabled ? '🔊' : '🔇'}</button>
      </div>
    </div>
    ${isStage && state.weiqi.timerEnabled && !weiqiGame.sandboxMode ? `<div class="weiqi-timer-track"><i id="weiqiTimerBar" class="${weiqiSecondsLeft <= 12 ? 'low' : ''}" style="width:${timerPct}%"></i></div>` : ''}
    <div class="weiqi-play-layout">
      <div class="weiqi-board-panel panel">
        <div id="weiqiBoardMount">${renderGobanSvg(weiqiGame)}</div>
      </div>
      <div class="weiqi-side-panel panel">
        <div class="weiqi-prob-head">
          <span class="weiqi-task-pill ${prob.pl === 'W' ? 'white-first' : (prob.cat === '做活' || prob.kind === 'live' ? 'live' : 'kill')}">${esc(problemPromptLabel(prob))}</span>
          <small>${esc(prob.book || '')} · 约 ${prob.level} 手</small>
        </div>
        <div id="weiqiFeedbackMount">${renderWeiqiFeedbackHtml()}</div>
        <div id="weiqiControlsMount" class="weiqi-controls">${renderWeiqiControlsHtml(isStage, solvedNow)}</div>
        <p class="dialog-note weiqi-tip">${prob.isSgf !== false && !Array.isArray(prob.rows) ? '古谱题目支持自由在棋盘局部试下与查看全部变化图，可随时点「♟ 试下研究」黑白交替摆棋验证你的算路。' : '边缘加粗黑线为真实棋盘边角。围住题目的实心大墙已活棋不可被提。'}</p>
      </div>
    </div>
  </div>`;
}

function renderWeiqiSummary() {
  if (!weiqiSession) return renderWeiqiLobby();
  const s = weiqiSession;
  const bank = s.tier === 'kyu' ? tsumegoKyuBank : tsumegoDanBank;
  return `<section class="panel weiqi-summary">
    <div class="eyebrow">${s.passed ? 'STAGE CLEARED · 闯关成功' : 'STAGE FINISHED · 再接再厉'}</div>
    <h2>${s.passed ? `🎉 恭喜通关 ${esc(s.stageRank)} · ${esc(s.stageTitle)}！` : `${esc(s.stageRank)} · ${esc(s.stageTitle)} 本轮结束`}</h2>
    <div class="weiqi-stats-row compact">
      <div class="panel weiqi-stat"><strong>${s.correct}/${s.ids.length}</strong><small>本轮答对</small></div>
      <div class="panel weiqi-stat"><strong>${s.hearts}/${WEIQI_MAX_HEARTS}</strong><small>剩余生命</small></div>
      <div class="panel weiqi-stat"><strong>${s.wrongIds.length}</strong><small>本轮错题</small></div>
    </div>
    <p class="dialog-note">${s.passed ? '已解锁下一级段位！继续冲关检验深度算路。' : `答对满 ${Math.min(WEIQI_PASS_SCORE, s.ids.length)} 题且保留至少 1 颗心即可通关。错题已自动收进错题本。`}</p>
    <div class="actions">
      ${s.passed && s.stageIdx + 1 < (bank?.stages?.length || 0) ? `<button type="button" class="primary" id="wqNextStage">挑战下一关（${esc(bank.stages[s.stageIdx + 1].rank)}）→</button>` : ''}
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
  const heartsEl = $('#weiqiHearts');
  const isStage = weiqiMode === 'stage' && !!weiqiSession;
  const solvedNow = weiqiGame.status === 'solved' || weiqiGame.status === 'failed' || weiqiQuestionGraded;
  if (isStage && heartsEl) {
    heartsEl.innerHTML = renderWeiqiHeartsContent();
    heartsEl.setAttribute('aria-label', `剩余生命 ${weiqiSession.hearts}`);
  }
  if (boardMount) boardMount.innerHTML = renderGobanSvg(weiqiGame);
  if (fbMount) fbMount.innerHTML = renderWeiqiFeedbackHtml();
  if (ctrlMount) ctrlMount.innerHTML = renderWeiqiControlsHtml(isStage, solvedNow);
  bindWeiqiBoardInteractions();
}

function handleBoardCellTap(r, c) {
  if (weiqiBusy || !weiqiGame || weiqiGame.solutionView) return;
  if (!weiqiGame.sandboxMode && weiqiGame.status !== 'playing') return;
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
  const playedColor = weiqiGame.sandboxMode ? weiqiGame.sandboxTurn : weiqiGame.playerColor;
  playStoneSound(playedColor === WEIQI_WHITE);
  const res = weiqiGame.playMove(r, c, { autoReply: false });
  if (res.outcome === 'sandbox') {
    weiqiGame.pendingMove = null;
    renderWeiqiBoardUpdate();
    return;
  }
  if (res.outcome === 'illegal' || res.outcome === 'outside') {
    toast('此处不能落子。');
    return;
  }
  if (res.outcome === 'solved') {
    clearInterval(weiqiTimerId);
    weiqiTimerId = 0;
    weiqiFeedback = 'solved';
    const clean = !weiqiGame.usedHint && !weiqiGame.usedSolution;
    const firstGrade = !weiqiQuestionGraded;
    if (firstGrade) {
      weiqiQuestionGraded = true;
      weiqiQuestionOutcome = 'solved';
      weiqiFeedbackNote = clean
        ? '精准走出正解！可点「正解/变化图」核对古谱全部变化或「试下研究」。'
        : '解答正确（使用提示/变化图后不计入无提示通关）。';
      recordWeiqiAttempt(weiqiGame.problem.id, true, { clean });
      if (weiqiMode === 'stage' && weiqiSession) weiqiSession.correct++;
    } else {
      weiqiFeedbackNote = weiqiQuestionOutcome === 'failed'
        ? '复盘走出正解！（本题首次作答已结算，复盘不再重复计分或计错）'
        : '再次走出正解！（本题已结算，不再重复计数）';
    }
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
      weiqiGame.applyReply(res.reply || '');
      if (res.reply) playStoneSound(weiqiGame.oppColor === WEIQI_WHITE);
      renderWeiqiBoardUpdate();
    }, 220);
    return;
  }
  if (res.outcome === 'failed') {
    clearInterval(weiqiTimerId);
    weiqiTimerId = 0;
    weiqiBusy = true;
    const firstGrade = !weiqiQuestionGraded;
    if (firstGrade) {
      weiqiQuestionGraded = true;
      weiqiQuestionOutcome = 'failed';
      recordWeiqiAttempt(weiqiGame.problem.id, false);
      if (weiqiMode === 'stage' && weiqiSession) {
        weiqiSession.hearts = Math.max(0, weiqiSession.hearts - 1);
        if (!weiqiSession.wrongIds.includes(weiqiGame.problem.id)) {
          weiqiSession.wrongIds.push(weiqiGame.problem.id);
        }
      }
    }
    if (res.reply) {
      renderWeiqiBoardUpdate();
      weiqiReplyTimerId = setTimeout(() => {
        weiqiBusy = false;
        if (!weiqiGame) return;
        weiqiGame.applyReply(res.reply);
        playStoneSound(weiqiGame.oppColor === WEIQI_WHITE);
        weiqiFeedback = 'failed';
        weiqiFeedbackNote = firstGrade
          ? '对手已下出反击（红点处）。可点「正解/变化图」对比研究，或点「复盘」继续摆变化（不再重复计错）。'
          : '对手已下出反击（红点处）。本题已结算，复盘摆变化不再扣心或重复计错。';
        renderWeiqiBoardUpdate();
      }, 220);
    } else {
      weiqiBusy = false;
      weiqiFeedback = 'failed';
      weiqiFeedbackNote = firstGrade
        ? '这一手偏离正解变化。可点「正解/变化图」或点「复盘」继续摆变化（不再重复计错）。'
        : '这一手偏离正解变化。本题已结算，复盘摆变化不再扣心或重复计错。';
      renderWeiqiBoardUpdate();
    }
  }
}

function bindWeiqiBoardInteractions() {
  document.querySelectorAll('.weiqi-hit').forEach(el => {
    el.onclick = () => handleBoardCellTap(Number(el.dataset.wqR), Number(el.dataset.wqC));
  });
  document.querySelectorAll('[data-wq-branch]').forEach(btn => {
    btn.onclick = () => {
      if (!weiqiGame) return;
      const idx = Number(btn.dataset.wqBranch);
      weiqiGame.solutionBranchIdx = idx;
      weiqiGame.solutionView = weiqiGame.getBranchSolution(idx);
      renderWeiqiBoardUpdate();
    };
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
        toast('绿色方框已标出下一手急所，再点一次即可落子。');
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
      weiqiGame.solutionBranchIdx = 0;
      weiqiGame.solutionView = weiqiGame.getBranchSolution(0);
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
  if ($('#wqSandbox')) {
    $('#wqSandbox').onclick = () => {
      if (!weiqiGame) return;
      clearInterval(weiqiTimerId);
      weiqiTimerId = 0;
      weiqiGame.enterSandbox();
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqSandboxUndo')) {
    $('#wqSandboxUndo').onclick = () => {
      if (!weiqiGame) return;
      weiqiGame.sandboxUndo();
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqSandboxReset')) {
    $('#wqSandboxReset').onclick = () => {
      if (!weiqiGame) return;
      weiqiGame.resetSandboxBoard();
      renderWeiqiBoardUpdate();
    };
  }
  if ($('#wqExitSandbox')) {
    $('#wqExitSandbox').onclick = () => {
      if (!weiqiGame) return;
      weiqiGame.exitSandbox();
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
      if (missionsSubTab === 'weiqi') {
        Promise.all([tsumegoDanReady, tsumegoKyuReady]).then(() => {
          if (page === 'missions') render();
        });
      }
      render();
    };
  });
}

function bindSgfImporter() {
  const trigger = $('#triggerSgfImport');
  const inp = $('#sgfFileInput');
  if (!trigger || !inp) return;
  trigger.onclick = () => inp.click();
  inp.onchange = async () => {
    const files = [...(inp.files || [])];
    if (!files.length) return;
    const imported = [];
    for (const f of files) {
      try {
        const buf = await f.arrayBuffer();
        let txt = new TextDecoder('utf-8').decode(buf);
        if ((txt.match(/\uFFFD/g) || []).length > 3) {
          try { txt = new TextDecoder('gb18030').decode(buf); } catch {}
        }
        imported.push(...parseClientSgfText(txt, f.name));
      } catch {}
    }
    inp.value = '';
    if (!imported.length) {
      toast('未在所选 SGF 文件中解析出有效死活题。');
      return;
    }
    customSgfProblems = [...imported, ...customSgfProblems].slice(0, 300);
    customSgfById = new Map(customSgfProblems.map(p => [p.id, p]));
    saveCustomSgfProblems(customSgfProblems);
    toast(`已成功导入 ${imported.length} 道本地 SGF 题目！`);
    weiqiPracticeBook = 'custom';
    weiqiPracticeFilter = 'all';
    weiqiPracticeStage = 'all';
    weiqiView = 'practice';
    render();
  };
}

function bindWeiqiPage() {
  bindWeiqiTabs();
  bindSgfImporter();
  if ($('#retryWeiqiLoad')) $('#retryWeiqiLoad').onclick = () => location.reload();
  document.querySelectorAll('[data-wq-tier]').forEach(btn => {
    btn.onclick = () => {
      weiqiTier = btn.dataset.wqTier;
      tsumegoBank = currentBank();
      weiqiPracticeBook = 'all';
      weiqiPracticeFilter = 'all';
      weiqiPracticeStage = 'all';
      weiqiPracticeLimit = WEIQI_PAGE_SIZE;
      render();
    };
  });
  if ($('#openWeiqiPractice')) {
    $('#openWeiqiPractice').onclick = () => {
      weiqiPracticeLimit = WEIQI_PAGE_SIZE;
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
      weiqiPracticeLimit = WEIQI_PAGE_SIZE;
      render();
    };
  });
  if ($('#wqBookSelect')) {
    $('#wqBookSelect').onchange = e => {
      weiqiPracticeBook = e.target.value;
      weiqiPracticeLimit = WEIQI_PAGE_SIZE;
      render();
    };
  }
  if ($('#wqStageSelect')) {
    $('#wqStageSelect').onchange = e => {
      weiqiPracticeStage = e.target.value;
      weiqiPracticeLimit = WEIQI_PAGE_SIZE;
      render();
    };
  }
  if ($('#wqLoadMore')) {
    $('#wqLoadMore').onclick = () => {
      weiqiPracticeLimit += WEIQI_PAGE_SIZE;
      render();
    };
  }
  document.querySelectorAll('[data-wq-open-id]').forEach(btn => {
    btn.onclick = () => {
      const ids = getFilteredPracticeProblems().map(p => p.id);
      const targetId = Number(btn.dataset.wqOpenId);
      const idx = Math.max(0, ids.indexOf(targetId));
      launchWeiqiPracticeList(ids, idx, weiqiPracticeFilter === 'wrong' ? 'wrong' : 'free');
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
      else { clearInterval(weiqiTimerId); weiqiTimerId = 0; }
      render();
    };
  }
  if ($('#toggleWqOrient')) {
    $('#toggleWqOrient').onclick = () => {
      state.weiqi.randomOrient = !state.weiqi.randomOrient;
      save();
      if (weiqiGame) {
        weiqiGame.orient = state.weiqi.randomOrient ? Math.floor(Math.random() * 8) : (Array.isArray(weiqiGame.problem.rows) ? weiqiGame.problem.id % 8 : 0);
        weiqiGame.reset();
        weiqiFeedback = '';
        weiqiFeedbackNote = '';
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
    if ($('#pageLabel')) $('#pageLabel').textContent = '生活故事 · 围棋高段闯关';
    if ($('#app')) $('#app').innerHTML = renderWeiqiPage();
    if (typeof syncDueBadge === 'function') syncDueBadge();
    bindWeiqiPage();
    if (!currentBank()) {
      Promise.all([tsumegoDanReady, tsumegoKyuReady]).then(() => {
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
