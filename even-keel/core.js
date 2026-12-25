// Even Keel: game rules, physics, level list, daily generator and solver.
// Pure logic with no drawing, so it also runs in Node for testing.
(function (root) {
  'use strict';

  // Crate shapes as cells [x, y], y goes up from the deck.
  const SHAPES = {
    I1: [[0, 0]],
    I2: [[0, 0], [1, 0]],
    I3: [[0, 0], [1, 0], [2, 0]],
    I4: [[0, 0], [1, 0], [2, 0], [3, 0]],
    O4: [[0, 0], [1, 0], [0, 1], [1, 1]],
    L3: [[0, 0], [1, 0], [0, 1]],
    L4: [[0, 0], [1, 0], [2, 0], [0, 1]],
    J4: [[0, 0], [1, 0], [2, 0], [2, 1]],
    T4: [[0, 0], [1, 0], [2, 0], [1, 1]],
    S4: [[0, 0], [1, 0], [1, 1], [2, 1]],
    Z4: [[1, 0], [2, 0], [0, 1], [1, 1]],
    U5: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]],
    P5: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
    T5: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
    W3: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] // 3x2 block
  };

  function norm(cells) {
    let mx = Infinity, my = Infinity;
    for (const [x, y] of cells) { mx = Math.min(mx, x); my = Math.min(my, y); }
    return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  function rotCells(cells, r) {
    let c = cells;
    for (let i = 0; i < ((r % 4) + 4) % 4; i++) c = c.map(([x, y]) => [y, -x]);
    return norm(c);
  }
  // Distinct rotations of a shape: [{r, cells}]
  const rotCache = {};
  function rotations(shape) {
    if (rotCache[shape]) return rotCache[shape];
    const out = [], seen = new Set();
    for (let r = 0; r < 4; r++) {
      const c = rotCells(SHAPES[shape], r), k = JSON.stringify(c);
      if (!seen.has(k)) { seen.add(k); out.push({ r, cells: c }); }
    }
    return (rotCache[shape] = out);
  }
  function size(cells) {
    let w = 0, h = 0;
    for (const [x, y] of cells) { w = Math.max(w, x + 1); h = Math.max(h, y + 1); }
    return { w, h };
  }

  // ---- Board state ----
  // cell value: 0 empty, -1 ship structure, n>0 crate id
  function newBoard(level) {
    const b = {
      W: level.W, H: level.H,
      cells: new Array(level.W * level.H).fill(0),
      fragile: new Array(level.W * level.H).fill(false),
      mass: [], // [x, y, w] per occupied cell, structure and cargo
      placed: [] // {id, cells:[[x,y]], w, fragile}
    };
    for (const [x, y, w] of level.blocked || []) {
      b.cells[y * b.W + x] = -1;
      b.mass.push([x, y, w || 0]);
    }
    return b;
  }
  function cloneBoard(b) {
    return { W: b.W, H: b.H, cells: b.cells.slice(), fragile: b.fragile.slice(), mass: b.mass.slice(), placed: b.placed.slice() };
  }

  // Where a crate lands when dropped with its left edge at column col.
  // Returns {ok, y, cells, reason}
  function landing(b, cells, col) {
    const { w } = size(cells);
    if (col < 0 || col + w > b.W) return { ok: false, reason: 'edge' };
    let y = 0;
    const lowest = {};
    for (const [x, yy] of cells) if (lowest[x] === undefined || yy < lowest[x]) lowest[x] = yy;
    for (const xs in lowest) {
      const gx = col + +xs;
      let top = 0;
      for (let gy = b.H - 1; gy >= 0; gy--) if (b.cells[gy * b.W + gx] !== 0) { top = gy + 1; break; }
      y = Math.max(y, top - lowest[xs]);
    }
    const out = cells.map(([x, yy]) => [col + x, y + yy]);
    for (const [x, yy] of out) if (yy >= b.H) return { ok: false, y, cells: out, reason: 'height' };
    for (const [x, yy] of out) if (yy > 0 && b.fragile[(yy - 1) * b.W + x] && b.cells[(yy - 1) * b.W + x] > 0) return { ok: false, y, cells: out, reason: 'fragile' };
    return { ok: true, y, cells: out };
  }

  function place(b, id, cellsAbs, w, fragile) {
    const per = w / cellsAbs.length;
    for (const [x, y] of cellsAbs) {
      b.cells[y * b.W + x] = id;
      b.fragile[y * b.W + x] = !!fragile;
      b.mass.push([x, y, per]);
    }
    b.placed.push({ id, cells: cellsAbs, w, fragile: !!fragile });
  }

  // Remove the crate with this id (crane lift). Only if nothing rests on it.
  function canLift(b, id) {
    const p = b.placed.find(q => q.id === id);
    if (!p) return false;
    for (const [x, y] of p.cells) {
      if (y + 1 < b.H) { const v = b.cells[(y + 1) * b.W + x]; if (v !== 0 && v !== id) return false; }
    }
    return true;
  }
  function lift(b, id) {
    const p = b.placed.find(q => q.id === id);
    b.placed = b.placed.filter(q => q.id !== id);
    const keep = new Set();
    for (const [x, y] of p.cells) { b.cells[y * b.W + x] = 0; b.fragile[y * b.W + x] = false; keep.add(x + ',' + y); }
    b.mass = b.mass.filter(m => !(keep.has(m[0] + ',' + m[1]) && b.cells[m[1] * b.W + m[0]] === 0));
    return p;
  }

  // ---- Physics ----
  // Small-angle stability model, kept to plain arithmetic so the daily
  // puzzle gives the same answer on every device.
  const GM0 = 1.5, GMK = 0.55, GMMIN = 0.35, RAD = 57.29578;
  // Ships with a bridge at one end carry ballast, so they start with only a
  // slight lean (level.lean degrees, default 5) instead of the full offset.
  function trimFor(level) {
    if (level._trim !== undefined) return level._trim;
    let torque = 0, D = level.base, mh = 0;
    const W = level.W;
    for (const [x, y, w] of level.blocked || []) { torque += w * (x + 0.5 - W / 2); D += w; mh += w * (y + 0.5); }
    const gm = Math.max(GMMIN, GM0 - GMK * mh / D);
    const heel0 = RAD * torque / (D * gm);
    const lean = level.lean === undefined ? 5 : level.lean;
    const want = Math.sign(heel0) * Math.min(Math.abs(heel0), lean);
    return (level._trim = want / RAD * D * gm - torque);
  }
  function physics(b, level, extra) {
    let torque = trimFor(level), D = level.base, mh = 0;
    const add = (x, y, w) => { torque += w * (x + 0.5 - b.W / 2); D += w; mh += w * (y + 0.5); };
    for (const [x, y, w] of b.mass) add(x, y, w);
    if (extra) { const per = extra.w / extra.cells.length; for (const [x, y] of extra.cells) add(x, y, per); }
    const hc = mh / D;
    const gm = Math.max(GMMIN, GM0 - GMK * hc);
    const heel = RAD * torque / (D * gm);
    return { heel, torque, D, gm, hc };
  }

  // ---- Levels ----
  // blocked: ship structure cells [x, y, weight]
  const LEVELS = [
    {
      name: 'First crates', ship: 'barge', W: 7, H: 4, base: 28, limit: 12, swell: 0, lifts: 1,
      crates: [{ s: 'I2', w: 2 }, { s: 'I2', w: 2 }, { s: 'O4', w: 4 }],
      tip: 'Drag a crate onto the deck. Watch the gauge: weight on one side tips the ship. Keep it level, then it sails.'
    },
    {
      name: 'Heavy and light', ship: 'barge', W: 7, H: 4, base: 16, limit: 12, swell: 1, lifts: 1,
      crates: [{ s: 'I1', w: 5 }, { s: 'I3', w: 3 }, { s: 'I1', w: 1 }, { s: 'I1', w: 1 }, { s: 'L3', w: 3 }],
      tip: 'Numbers are tonnes. A heavy crate far from the middle tilts the ship much more than a light one.'
    },
    {
      name: 'Turn it round', ship: 'barge', W: 7, H: 4, base: 18, limit: 12, swell: 1, lifts: 1,
      crates: [{ s: 'L4', w: 4 }, { s: 'J4', w: 4 }, { s: 'T4', w: 3 }, { s: 'I2', w: 2 }],
      tip: 'Tap a crate on the quay to turn it. On a computer you can also press R or right-click while dragging.'
    },
    {
      name: 'The swell', ship: 'coaster', W: 8, H: 5, base: 20, limit: 12, swell: 3, lifts: 1,
      blocked: [[7, 0, 4], [7, 1, 3]],
      crates: [{ s: 'O4', w: 6 }, { s: 'I3', w: 3 }, { s: 'S4', w: 4 }, { s: 'I1', w: 2 }, { s: 'L3', w: 2 }, { s: 'I2', w: 3 }],
      tip: 'Out at sea the waves rock the ship. The striped band on the gauge shows how level it must be when it sails.'
    },
    {
      name: 'Watch the order', ship: 'barge', W: 7, H: 5, base: 12, limit: 11, swell: 2, lifts: 1,
      crates: [{ s: 'I1', w: 6 }, { s: 'I1', w: 6 }, { s: 'I3', w: 2 }, { s: 'I2', w: 2 }, { s: 'O4', w: 3 }],
      tip: 'The ship can capsize in the harbour too. Sometimes you need to load the other side first.'
    },
    {
      name: 'Glass on top', ship: 'coaster', W: 8, H: 5, base: 20, limit: 12, swell: 2, lifts: 1,
      blocked: [[0, 0, 4], [0, 1, 3]],
      crates: [{ s: 'I2', w: 2, f: 1 }, { s: 'I3', w: 4 }, { s: 'T4', w: 4 }, { s: 'O4', w: 5 }, { s: 'I1', w: 2, f: 1 }, { s: 'L3', w: 3 }],
      tip: 'Crates marked with a glass are fragile. Nothing can be stacked on top of them.'
    },
    {
      name: 'Tall stacks', ship: 'barge', W: 6, H: 6, base: 14, limit: 11, swell: 2, lifts: 1,
      crates: [{ s: 'I4', w: 4 }, { s: 'O4', w: 5 }, { s: 'L4', w: 3 }, { s: 'T4', w: 3 }, { s: 'I2', w: 2 }, { s: 'Z4', w: 4 }],
      tip: 'High cargo makes the ship less stable, so the same weight tilts it further near the top.'
    },
    {
      name: 'The freighter', ship: 'freighter', W: 9, H: 5, base: 22, limit: 12, swell: 2, lifts: 1,
      blocked: [[7, 0, 5], [8, 0, 5], [7, 1, 4], [8, 1, 4], [8, 2, 3]],
      crates: [{ s: 'W3', w: 7 }, { s: 'L4', w: 4 }, { s: 'I3', w: 3 }, { s: 'S4', w: 4 }, { s: 'I1', w: 1, f: 1 }, { s: 'U5', w: 4 }, { s: 'I2', w: 2 }],
      tip: 'The bridge is heavy, so this ship starts off leaning. Use the cargo to even it out.'
    },
    {
      name: 'Odd lot', ship: 'coaster', W: 8, H: 5, base: 18, limit: 11, swell: 2, lifts: 1,
      blocked: [[3, 0, 2], [4, 0, 2]],
      crates: [{ s: 'U5', w: 5 }, { s: 'P5', w: 5 }, { s: 'T5', w: 4 }, { s: 'I2', w: 3, f: 1 }, { s: 'L3', w: 2 }, { s: 'I1', w: 4 }]
    },
    {
      name: 'Narrow barge', ship: 'barge', W: 6, H: 6, base: 12, limit: 10, swell: 2, lifts: 1,
      crates: [{ s: 'I1', w: 6 }, { s: 'I3', w: 3 }, { s: 'S4', w: 4 }, { s: 'Z4', w: 4 }, { s: 'L3', w: 2, f: 1 }, { s: 'O4', w: 4 }, { s: 'I2', w: 3 }]
    },
    {
      name: 'Half loaded', ship: 'freighter', W: 9, H: 5, base: 22, limit: 11, swell: 3, lifts: 1,
      blocked: [[0, 0, 5], [1, 0, 5], [0, 1, 4], [1, 1, 4], [0, 2, 3]],
      pre: [{ s: 'I3', r: 0, x: 3, w: 4 }],
      crates: [{ s: 'W3', w: 6 }, { s: 'T4', w: 4 }, { s: 'J4', w: 4 }, { s: 'I1', w: 5 }, { s: 'I2', w: 2, f: 1 }, { s: 'Z4', w: 3 }, { s: 'I3', w: 2 }]
    },
    {
      name: 'Storm warning', ship: 'coaster', W: 8, H: 6, base: 18, limit: 11, swell: 4, lifts: 1,
      blocked: [[7, 0, 3], [7, 1, 3]],
      crates: [{ s: 'O4', w: 6 }, { s: 'L4', w: 4 }, { s: 'J4', w: 4 }, { s: 'I1', w: 3, f: 1 }, { s: 'T4', w: 5 }, { s: 'I2', w: 2 }, { s: 'S4', w: 3 }]
    },
    {
      name: 'Deep stack', ship: 'barge', W: 7, H: 6, base: 14, limit: 10, swell: 3, lifts: 1,
      crates: [{ s: 'I4', w: 3 }, { s: 'U5', w: 5 }, { s: 'P5', w: 4 }, { s: 'I1', w: 6 }, { s: 'Z4', w: 4 }, { s: 'L3', w: 2, f: 1 }, { s: 'I2', w: 3 }, { s: 'I1', w: 2 }]
    },
    {
      name: 'Last sailing', ship: 'freighter', W: 9, H: 6, base: 20, limit: 10, swell: 3, lifts: 1,
      blocked: [[7, 0, 5], [8, 0, 5], [7, 1, 4], [8, 1, 4], [8, 2, 3], [8, 3, 2]],
      pre: [{ s: 'I2', r: 0, x: 1, w: 3 }],
      crates: [{ s: 'W3', w: 7 }, { s: 'T5', w: 5 }, { s: 'U5', w: 4 }, { s: 'I3', w: 3, f: 1 }, { s: 'S4', w: 4 }, { s: 'J4', w: 3 }, { s: 'I1', w: 6 }, { s: 'I2', w: 2 }]
    }
  ];

  // Set up a board for a level, with pre-placed cargo.
  function setup(level) {
    const b = newBoard(level);
    let id = 1000;
    for (const p of level.pre || []) {
      const c = rotCells(SHAPES[p.s], p.r || 0);
      const L = landing(b, c, p.x);
      place(b, id++, L.cells, p.w, p.f);
    }
    return b;
  }

  // ---- Solver ----
  // Depth-first search over crate order, rotation and column.
  // Finds a loading plan that never tips in harbour and sails within the swell.
  function solve(level, budget) {
    budget = budget || 200000;
    const start = setup(level);
    const crates = level.crates.map((c, i) => ({ ...c, i }));
    const seen = new Set();
    let nodes = 0, best = null;
    const safe = level.limit - level.swell;
    function key(b, left) { return b.cells.join(',') + '|' + left.map(c => c.i).join(','); }
    function rec(b, left, path) {
      if (nodes++ > budget) return true;
      if (!left.length) {
        const ph = physics(b, level);
        if (Math.abs(ph.heel) <= safe && (!best || Math.abs(ph.heel) < Math.abs(best.heel))) best = { heel: ph.heel, path: path.slice() };
        return best && Math.abs(best.heel) < 0.5;
      }
      const k = key(b, left);
      if (seen.has(k)) return false;
      seen.add(k);
      const tried = new Set();
      for (let j = 0; j < left.length; j++) {
        const c = left[j];
        const sig = c.s + ':' + c.w + ':' + (c.f ? 1 : 0);
        if (tried.has(sig)) continue;
        tried.add(sig);
        for (const rot of rotations(c.s)) {
          for (let col = 0; col < b.W; col++) {
            const L = landing(b, rot.cells, col);
            if (!L.ok) continue;
            const ph = physics(b, level, { cells: L.cells, w: c.w });
            if (Math.abs(ph.heel) > level.limit) continue;
            const nb = cloneBoard(b);
            place(nb, c.i + 1, L.cells, c.w, c.f);
            path.push({ i: c.i, r: rot.r, x: col });
            const rest = left.slice(0, j).concat(left.slice(j + 1));
            if (rec(nb, rest, path)) return true;
            path.pop();
          }
        }
      }
      return false;
    }
    rec(start, crates, []);
    return { best, nodes };
  }

  // ---- Daily ship ----
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const EPOCH = Date.UTC(2026, 11, 23); // daily #1
  function dailyNumber(date) {
    const d = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    return Math.floor((d - EPOCH) / 86400000) + 1;
  }
  function dailyLevel(num) {
    const pool = ['I1', 'I2', 'I3', 'I4', 'O4', 'L3', 'L4', 'J4', 'T4', 'S4', 'Z4', 'U5', 'P5', 'T5', 'W3'];
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = rng(hashStr('even-keel-daily-' + num + '-' + attempt));
      const pick = a => a[Math.floor(r() * a.length)];
      const ship = pick(['barge', 'coaster', 'freighter']);
      const W = ship === 'freighter' ? 9 : ship === 'coaster' ? 8 : 7;
      const H = 5 + (r() < 0.5 ? 1 : 0);
      const side = r() < 0.5 ? 0 : 1;
      let blocked = [];
      if (ship === 'coaster') { const x = side ? W - 1 : 0; blocked = [[x, 0, 3], [x, 1, 3]]; }
      if (ship === 'freighter') {
        const a = side ? W - 2 : 0, c = side ? W - 1 : 0, bx = side ? W - 2 : 1;
        blocked = [[a, 0, 5], [a + 1, 0, 5], [a, 1, 4], [a + 1, 1, 4], [c, 2, 3]];
        void bx;
      }
      const n = 6 + Math.floor(r() * 3);
      const crates = [];
      let cellsUsed = 0;
      let fragile = 0;
      for (let i = 0; i < n; i++) {
        const s = pick(pool);
        const w = 1 + Math.floor(r() * 6);
        const f = fragile < 1 && r() < 0.2 && SHAPES[s].length <= 3 ? 1 : 0;
        fragile += f;
        crates.push({ s, w, f });
        cellsUsed += SHAPES[s].length;
      }
      const room = W * H - blocked.length;
      if (cellsUsed > room * 0.62 || cellsUsed < room * 0.35) continue;
      const level = {
        name: 'Daily ship #' + num, ship, W, H, base: 14 + Math.floor(r() * 8), limit: 11, swell: 2 + Math.floor(r() * 2), lifts: 1,
        blocked, crates, daily: num
      };
      const res = solve(level, 60000);
      if (res.best) return level;
    }
    return { ...LEVELS[3], name: 'Daily ship #' + num, daily: num };
  }

  function stars(level, heel) {
    const a = Math.abs(heel);
    if (a <= 1.5) return 3;
    if (a <= 4) return 2;
    return 1;
  }
  function score(level, heel, liftsLeft) {
    return Math.max(100, Math.round(1000 - Math.abs(heel) * 70)) + liftsLeft * 50;
  }

  const Core = { SHAPES, rotCells, rotations, size, newBoard, setup, cloneBoard, landing, place, canLift, lift, physics, LEVELS, solve, dailyNumber, dailyLevel, stars, score, hashStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(this);
