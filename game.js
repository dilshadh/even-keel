// Even Keel: drawing, input, sound and screens.
(() => {
  'use strict';
  const C = window.Core;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Ad hooks (no ad code yet) ----------
  // Swap these bodies for a portal SDK (CrazyGames, Poki, GameDistribution)
  // or Google H5 Games Ads later. The game only ever calls these two.
  const Ads = {
    betweenLevels(done, info) { done(); },            // interstitial, then done()
    rewarded(onReward, onCancel, info) { onReward(); } // call onReward only if the ad was watched
  };
  window.EvenKeelAds = Ads;

  // ---------- Build settings ----------
  // Each copy of index.html can set window.EK_CONFIG:
  //   landInGame: open straight into the next level (portals want this)
  //   analytics:  send anonymous counts (no cookies, no ids) to GoatCounter,
  //               only if the page also loads GoatCounter's count.js
  const CFG = window.EK_CONFIG || {};
  function track(name) {
    if (!CFG.analytics) return;
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) { }
  }

  // ---------- Storage (this device only) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  let progress = store.get('ek-progress', { unlocked: 1, stars: [], best: [] });
  let muted = store.get('ek-muted', false);

  // ---------- Sound (made in code, no files) ----------
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume().catch(() => { });
    return ac;
  }
  function tone(o) {
    const a = !muted && audio(); if (!a) return;
    const t0 = a.currentTime + (o.delay || 0), t = o.t || 0.15;
    const os = a.createOscillator(), g = a.createGain();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f || 440, t0);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t0 + t);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.v || 0.2, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
    os.connect(g).connect(a.destination);
    os.start(t0); os.stop(t0 + t + 0.05);
  }
  let noiseBuf = null;
  function noise(o) {
    const a = !muted && audio(); if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 1.5, a.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = a.currentTime + (o.delay || 0), t = o.t || 0.3;
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noiseBuf;
    f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 800, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + t);
    g.gain.setValueAtTime(o.v || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0); src.stop(t0 + t + 0.05);
  }
  const sfx = {
    pick() { tone({ f: 480, f2: 720, t: 0.08, type: 'triangle', v: 0.12 }); },
    rotate() { tone({ f: 700, f2: 950, t: 0.06, type: 'square', v: 0.05 }); },
    drop(w) { noise({ t: 0.16, v: 0.2 + w * 0.04, f: 900 - w * 80 }); tone({ f: 130 - w * 8, f2: 55, t: 0.2, v: 0.35 }); },
    creak() { tone({ f: 95, f2: 70, t: 0.6, type: 'sawtooth', v: 0.05 }); tone({ f: 140, f2: 118, t: 0.45, type: 'sawtooth', v: 0.03, delay: 0.15 }); },
    splash() { noise({ t: 1.1, v: 0.45, f: 2200, f2: 250 }); noise({ t: 0.6, v: 0.25, f: 600, delay: 0.25 }); },
    horn() { tone({ f: 147, t: 1.0, type: 'sawtooth', v: 0.1 }); tone({ f: 110, t: 1.0, type: 'sawtooth', v: 0.09 }); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone({ f, t: 0.2, type: 'triangle', v: 0.12, delay: 0.2 + i * 0.09 })); },
    fail() { [392, 330, 262, 196].forEach((f, i) => tone({ f, t: 0.25, type: 'triangle', v: 0.1, delay: i * 0.12 })); },
    bad() { tone({ f: 190, f2: 140, t: 0.12, type: 'square', v: 0.07 }); },
    lift() { tone({ f: 300, f2: 600, t: 0.25, type: 'triangle', v: 0.1 }); }
  };
  function buzz(ms) { try { if (!muted && navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  // ---------- Look ----------
  const WCOL = [null, '#f5d996', '#ebb55c', '#5fb0d4', '#3383b8', '#e5743f', '#c8462e', '#8f2f25', '#6b241c'];
  const WDARK = [null, '#a8823a', '#9a6a22', '#2b6f90', '#1d5784', '#a54520', '#86271a', '#5c1a14', '#40120d'];
  const FONT = "'Lilita One', Nunito, sans-serif";

  // ---------- State ----------
  const G = {
    screen: 'title', level: null, idx: 0, daily: null,
    board: null, crates: [], moves: [], history: [], lifts: 1, bonusUsed: false,
    heel: 0, heelV: 0, target: 0, sink: 0, shipX: 0,
    drag: null, anim: null, parts: [], shake: 0, t: 0,
    free: 0.9, sail: null, capsize: null, hideCargo: false, busy: false,
    handHint: false, lastCreak: 0
  };
  let L = {}; // layout
  let dailyCache = {};
  const today = () => C.dailyNumber(new Date());

  // ---------- Layout ----------
  function layout() {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = r.width, h = r.height;
    const lvl = G.level || C.LEVELS[0];
    const gaugeH = 124;
    const quayH = Math.max(118, Math.min(200, h * 0.27));
    const csW = (w * 0.92) / (lvl.W + 1.8);
    const csH = (h - gaugeH - quayH) / (lvl.H + 2.5);
    const cs = Math.max(14, Math.min(csW, csH, 62));
    const quayTop = h - quayH;
    const seaY = quayTop - cs * 1.25;
    L = { w, h, cs, cx: w / 2, seaY, quayTop, quayH, gaugeH, W: lvl.W, H: lvl.H, gridLeft: -lvl.W * cs / 2 };
    layoutTray();
  }

  function cellsOf(c) { return C.rotations(c.s)[c.ri].cells; }

  // Fixed slots on the quay; a crate always goes back to its own slot.
  function layoutTray(snap) {
    if (!G.crates.length) return;
    const pad = 14, availW = L.w - pad * 2, availH = L.quayH - 26;
    const dims = G.crates.map(c => { const s = C.SHAPES[c.s]; let m = 1; for (const [x, y] of s) m = Math.max(m, x + 1, y + 1); return m; });
    function flow(ts) {
      const gap = Math.max(10, ts * 0.5), rows = [];
      let row = [], rw = 0;
      dims.forEach((d, i) => {
        const sw = d * ts;
        if (row.length && rw + gap + sw > availW) { rows.push({ items: row, w: rw }); row = []; rw = 0; }
        rw += (row.length ? gap : 0) + sw; row.push(i);
      });
      if (row.length) rows.push({ items: row, w: rw });
      const hgt = rows.reduce((a, r) => a + Math.max(...r.items.map(i => dims[i])) * ts, 0) + (rows.length - 1) * gap;
      return { rows, hgt, gap };
    }
    let lo = 8, hi = Math.min(L.cs * 0.85, 44), best = lo;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (flow(m).hgt <= availH) { best = m; lo = m; } else hi = m; }
    const ts = best, f = flow(ts);
    let y = L.quayTop + 16 + (availH - f.hgt) / 2;
    for (const r of f.rows) {
      const rh = Math.max(...r.items.map(i => dims[i])) * ts;
      let x = L.cx - r.w / 2;
      for (const i of r.items) {
        const c = G.crates[i], sw = dims[i] * ts;
        c.slot = { x, y, s: sw, ts };
        x += sw + f.gap;
      }
      y += rh + f.gap;
    }
    for (const c of G.crates) { homeOf(c); if (snap || c.sc === undefined) { c.x = c.hx; c.y = c.hy; c.sc = c.ts; } }
  }
  function homeOf(c) {
    const sz = C.size(cellsOf(c)), sl = c.slot; if (!sl) return;
    c.ts = sl.ts;
    c.hx = sl.x + (sl.s - sz.w * sl.ts) / 2;
    c.hy = sl.y + sl.s - (sl.s - sz.h * sl.ts) / 2; // bottom edge
  }

  // ---------- Ship frame helpers ----------
  function pivot() { return { x: L.cx + G.shipX, y: L.seaY + G.sink + Math.sin(G.t * 1.3) * (G.sail ? 0 : 1.2) }; }
  function deckY() { return -L.cs * G.free; }
  function toLocal(sx, sy) {
    const p = pivot(), a = -G.heel * Math.PI / 180, dx = sx - p.x, dy = sy - p.y;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }
  function toScreen(lx, ly) {
    const p = pivot(), a = G.heel * Math.PI / 180;
    return { x: p.x + lx * Math.cos(a) - ly * Math.sin(a), y: p.y + lx * Math.sin(a) + ly * Math.cos(a) };
  }
  function cellLocal(x, y) { return { x: L.gridLeft + x * L.cs, y: deckY() - (y + 1) * L.cs }; } // top-left

  // ---------- Level flow ----------
  function levelLabel() { return G.daily ? 'Daily ship #' + G.daily : 'Level ' + (G.idx + 1); }
  function loadLevel(level, idx) {
    G.level = level; G.idx = idx; G.daily = level.daily || null;
    G.board = C.setup(level);
    G.crates = level.crates.map((c, i) => ({ i, s: c.s, w: c.w, f: !!c.f, ri: 0, placed: false, spin: 0 }));
    G.moves = []; G.history = []; G.lifts = level.lifts || 1; G.bonusUsed = false;
    G.drag = null; G.anim = null; G.sail = null; G.sailAt = 0; G.capsize = null; G.hideCargo = false; G.busy = false;
    G.parts = []; G.sink = 0; G.shipX = 0;
    const ph = C.physics(G.board, level);
    G.target = G.heel = ph.heel; G.heelV = 0;
    G.free = freeboardFor();
    G.screen = 'play';
    G.handHint = !G.daily && idx === 0;
    layout(); layoutTray(true);
    $('lvlName').textContent = levelLabel() + ' · ' + level.name.replace(/^Daily ship #\d+/, 'Same ship for everyone');
    $('seaInfo').textContent = level.swell ? 'Swell ±' + level.swell + '°' : 'Calm sea';
    $('hud').style.display = '';
    updateHud(); save();
  }
  function startLevel(idx) {
    loadLevel(C.LEVELS[idx], idx);
    track('level-' + (idx + 1) + '-start');
    const lv = C.LEVELS[idx];
    if (lv.tip) showIntro(levelLabel(), lv.name, lv.tip);
    else toast(levelLabel() + ' · ' + lv.name + (lv.swell ? ' · swell ±' + lv.swell + '°' : ''));
  }
  function startDaily() {
    const n = today();
    track('daily-start');
    if (!dailyCache[n]) dailyCache[n] = C.dailyLevel(n);
    loadLevel(JSON.parse(JSON.stringify(dailyCache[n])), -1);
    const res = store.get('ek-daily-' + n, null);
    showIntro('Daily ship #' + n, 'Same ship for everyone',
      (res ? 'You sailed this one already with ' + res.score + ' points. Replays don\'t change your score. ' : 'Everyone gets this ship today. Sail it as level as you can, then share your score. ') +
      'Swell ±' + G.level.swell + '°.');
  }
  function freeboardFor() {
    const tot = (G.level.crates.reduce((a, c) => a + c.w, 0) + (G.level.pre || []).reduce((a, c) => a + c.w, 0)) || 1;
    let now = 0; for (const p of G.board.placed) now += p.w;
    return 0.95 - 0.45 * Math.min(1, now / tot);
  }
  function remaining() { return G.crates.filter(c => !c.placed).length; }

  // ---------- Input ----------
  let ptr = null;
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hitTray(p) {
    let hit = null;
    for (const c of G.crates) {
      if (c.placed) continue;
      const sz = C.size(cellsOf(c)), s = c.sc;
      const x0 = c.x - 8, x1 = c.x + sz.w * s + 8, y0 = c.y - sz.h * s - 8, y1 = c.y + 8;
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
        // prefer an actual filled cell
        const cx = Math.floor((p.x - c.x) / s), cy = Math.floor((c.y - p.y) / s);
        const on = cellsOf(c).some(([x, y]) => x === cx && y === cy);
        if (!hit || on) hit = c;
        if (on) break;
      }
    }
    return hit;
  }
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    audio();
    if (G.screen !== 'play' || G.busy || G.drag) return;
    const p = pos(e), c = hitTray(p);
    if (!c) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (er) { }
    const s = c.sc;
    G.drag = {
      c, id: e.pointerId, t0: performance.now(), sx: p.x, sy: p.y, px: p.x, py: p.y, moved: false,
      fx: (p.x - c.x) / s, fy: (c.y - p.y) / s, touch: e.pointerType !== 'mouse', ghost: null
    };
    G.handHint = false;
    sfx.pick();
  });
  cv.addEventListener('pointermove', e => {
    const d = G.drag; if (!d || e.pointerId !== d.id) return;
    const p = pos(e); d.px = p.x; d.py = p.y;
    if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 8) d.moved = true;
    if (d.moved) computeGhost();
  });
  function endDrag(e, cancel) {
    const d = G.drag; if (!d || (e && e.pointerId !== d.id)) return;
    G.drag = null;
    if (cancel) return;
    if (!d.moved && performance.now() - d.t0 < 400) { rotateCrate(d.c); return; }
    computeGhost(d);
    const gh = d.ghost;
    if (gh && gh.land.ok) dropCrate(d, gh);
    else if (gh) { sfx.bad(); toast(gh.land.reason === 'fragile' ? 'Fragile crate below, nothing can go on top' : 'Too high, the stack is at its limit'); }
  }
  cv.addEventListener('pointerup', e => endDrag(e));
  cv.addEventListener('pointercancel', e => endDrag(e, true));
  cv.addEventListener('wheel', e => { if (G.drag) { e.preventDefault(); rotateCrate(G.drag.c, true); } }, { passive: false });
  cv.addEventListener('mousedown', e => { if (e.button === 2 && G.drag) rotateCrate(G.drag.c, true); });
  addEventListener('keydown', e => {
    if ((e.key === 'r' || e.key === 'R') && G.drag) rotateCrate(G.drag.c, true);
    if (e.key === 'Escape' && G.drag) { G.drag = null; }
  });

  function rotateCrate(c, keepGrab) {
    const rots = C.rotations(c.s);
    if (rots.length < 2) { c.spin = 0.25; sfx.bad(); return; }
    c.ri = (c.ri + 1) % rots.length;
    c.spin = 1;
    homeOf(c);
    if (!keepGrab) { c.x = c.hx; c.y = c.hy; }
    sfx.rotate();
    if (G.drag && G.drag.c === c) { const sz = C.size(cellsOf(c)); G.drag.fx = Math.min(G.drag.fx, sz.w - 0.5); G.drag.fy = Math.min(G.drag.fy, sz.h - 0.5); computeGhost(); }
  }

  // Where the dragged crate is drawn (screen, bottom-left) and where it would land.
  function dragBox(d) {
    const s = L.cs, lift = d.touch ? s * 1.15 : 0;
    return { x: d.px - d.fx * s, y: d.py + d.fy * s - lift - (d.touch ? s * 0.3 : 0), s };
  }
  function computeGhost(dd) {
    const d = dd || G.drag; if (!d) return;
    const c = d.c, cells = cellsOf(c), sz = C.size(cells), b = dragBox(d);
    d.ghost = null;
    if (b.y > L.quayTop + L.cs * 0.2) return; // still over the quay
    const lp = toLocal(b.x + L.cs / 2, b.y);
    let col = Math.round((lp.x - L.cs / 2 - L.gridLeft) / L.cs);
    if (col < -2 || col > G.board.W - sz.w + 2) return; // far off the ship
    col = Math.max(0, Math.min(G.board.W - sz.w, col));
    const land = C.landing(G.board, cells, col);
    const ph = C.physics(G.board, G.level, { cells: land.cells, w: c.w });
    d.ghost = { col, land, ph };
  }

  // ---------- Placing and lifting ----------
  function dropCrate(d, gh) {
    const c = d.c, b = dragBox(d);
    const from = toLocal(b.x, b.y);
    const tl = cellLocal(gh.land.cells[0][0] - cellsOf(c)[0][0], gh.land.y);
    const to = { x: tl.x, y: tl.y + L.cs };
    c.placed = true; G.busy = true;
    G.anim = { c, cells: gh.land.cells, from, to, t: 0, dur: 0.16 + Math.min(0.2, Math.abs(to.y - from.y) / 2500), col: gh.col, y: gh.land.y };
  }
  function commitDrop() {
    const a = G.anim; G.anim = null;
    const c = a.c;
    C.place(G.board, c.i + 1, a.cells, c.w, c.f);
    G.moves.push({ i: c.i, ri: c.ri, x: a.col });
    const ph = C.physics(G.board, G.level);
    G.history.push(ph.heel);
    G.target = ph.heel;
    G.heelV += (ph.heel - G.heel) * 0.04 + Math.sign(ph.heel - G.heel || 1) * c.w * 0.25;
    G.shake = Math.min(10, 2 + c.w * 1.2);
    G.free = freeboardFor();
    sfx.drop(c.w); buzz(20 + c.w * 6);
    // dust where it landed
    for (const [x, y] of a.cells) {
      if (y > 0 && G.board.cells[(y - 1) * G.board.W + x] === c.i + 1) continue;
      const tl = cellLocal(x, y), s = toScreen(tl.x + L.cs / 2, tl.y + L.cs);
      for (let k = 0; k < 4; k++) G.parts.push({ x: s.x + (Math.random() - 0.5) * L.cs, y: s.y, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 60, life: 0.5, max: 0.5, r: 2 + Math.random() * 3, col: '#f1e3c5', g: 120 });
    }
    G.busy = false;
    const lim = G.level.limit;
    if (Math.abs(ph.heel) > lim) { startCapsize('harbour'); return; }
    if (Math.abs(ph.heel) > lim * 0.7 && G.t - G.lastCreak > 1) { sfx.creak(); G.lastCreak = G.t; }
    if (!remaining()) { G.busy = true; G.sailAt = G.t + 0.65; }
    updateHud(); save();
  }
  function liftLast(free) {
    if (!G.moves.length) { toast('Nothing to lift yet'); return false; }
    const m = G.moves.pop();
    const c = G.crates[m.i];
    const p = G.board.placed.find(q => q.id === c.i + 1);
    let minx = Infinity, miny = Infinity;
    for (const [x, y] of p.cells) { minx = Math.min(minx, x); miny = Math.min(miny, y); }
    const tl = cellLocal(minx, miny), s = toScreen(tl.x, tl.y + L.cs);
    C.lift(G.board, c.i + 1);
    G.history.pop();
    c.placed = false; c.x = s.x; c.y = s.y; c.sc = L.cs;
    if (!free) G.lifts--;
    const ph = C.physics(G.board, G.level);
    G.target = ph.heel; G.free = freeboardFor();
    sfx.lift();
    updateHud(); save();
    return true;
  }
  function liftPressed() {
    if (G.screen !== 'play' || G.busy || G.drag) return;
    if (!G.moves.length) { toast('Load a crate first'); return; }
    if (G.lifts > 0) { liftLast(); return; }
    if (!G.bonusUsed) {
      Ads.rewarded(() => { G.bonusUsed = true; liftLast(true); }, () => { }, { reason: 'extra-lift' });
    }
  }
  function updateHud() {
    const lb = $('liftBtn'), lt = $('liftTxt');
    if (G.lifts > 0) { lt.textContent = 'Lift back · ' + G.lifts; lb.disabled = false; }
    else if (!G.bonusUsed) { lt.textContent = 'Bonus lift'; lb.disabled = false; }
    else { lt.textContent = 'No lifts left'; lb.disabled = true; }
  }

  // ---------- Capsize and sailing ----------
  function startCapsize(where) {
    G.busy = true;
    const dir = Math.sign(G.target) || 1;
    G.capsize = { t: 0, dir, where, at: Math.abs(where === 'sea' ? G.level.limit + 0.5 : G.target), debris: false };
    if (G.daily) { const k = 'ek-dtries-' + G.daily; store.set(k, store.get(k, 1) + 1); }
    track((G.daily ? 'daily' : 'level-' + (G.idx + 1)) + '-capsized');
    sfx.creak(); buzz([40, 60, 120]);
  }
  function spawnDebris() {
    const dir = G.capsize.dir;
    for (const p of G.board.placed) {
      for (const [x, y] of p.cells) {
        const tl = cellLocal(x, y), s = toScreen(tl.x + L.cs / 2, tl.y + L.cs / 2);
        G.parts.push({ x: s.x, y: s.y, vx: dir * (60 + Math.random() * 120), vy: -40 - Math.random() * 120, life: 2.2, max: 2.2, sq: L.cs * 0.9, col: WCOL[Math.min(8, Math.round(p.w))], rot: 0, vr: (Math.random() - 0.5) * 8, g: 520, sea: true, back: true });
      }
    }
    G.hideCargo = true;
  }
  function splash(x, n) {
    for (let k = 0; k < n; k++) G.parts.push({ x: x + (Math.random() - 0.5) * 30, y: L.seaY, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 260, life: 1, max: 1, r: 2 + Math.random() * 4, col: '#e6f7fb', g: 600, back: true });
  }
  function startSail() {
    if (G.screen !== 'play' || G.capsize) return;
    const ph = C.physics(G.board, G.level);
    G.sail = { t: 0, heel: ph.heel, amp: G.level.swell, tipped: false, done: false };
    sfx.horn();
  }
  function finishSail() {
    G.sail.done = true;
    const heel = G.sail.heel, lv = G.level;
    const st = C.stars(lv, heel), sc = C.score(lv, heel, G.lifts);
    sfx.win(); buzz(30);
    if (st === 3) confetti();
    track((G.daily ? 'daily' : 'level-' + (G.idx + 1)) + '-sailed-' + st + '-stars');
    if (G.daily) {
      const n = G.daily, k = 'ek-daily-' + n;
      let rec = store.get(k, null), fresh = false;
      if (!rec) { rec = { tries: store.get('ek-dtries-' + n, 1), heel, score: sc, stars: st, bar: shareBar() }; store.set(k, rec); fresh = true; }
      showResult({ daily: true, heel, score: sc, stars: st, best: rec.score, fresh, rec });
    } else {
      const i = G.idx;
      const prevBest = progress.best[i] || 0;
      progress.stars[i] = Math.max(progress.stars[i] || 0, st);
      progress.best[i] = Math.max(prevBest, sc);
      progress.unlocked = Math.max(progress.unlocked, Math.min(C.LEVELS.length, i + 2));
      store.set('ek-progress', progress);
      showResult({ daily: false, heel, score: sc, stars: st, best: progress.best[i], newBest: sc > prevBest && prevBest > 0 });
    }
    G.screen = 'result'; save();
  }
  function confetti() {
    if (reduceMotion) return;
    const cols = ['#e2552d', '#f6b93b', '#5fb0d4', '#ffffff', '#7bd389'];
    for (let k = 0; k < 90; k++) G.parts.push({ x: Math.random() * L.w, y: -10 - Math.random() * 80, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, life: 3, max: 3, sq: 6 + Math.random() * 5, col: cols[k % cols.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, g: 40 });
  }
  function shareBar() {
    const safe = G.level.limit - G.level.swell;
    return G.history.map(h => Math.abs(h) <= safe * 0.4 ? '🟩' : Math.abs(h) <= safe ? '🟨' : '🟧').join('') + '⛵';
  }
  function shareText(rec) {
    const st = '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars);
    return 'Even Keel · Daily ship #' + G.daily + '\n' +
      'Sailed at ' + Math.abs(rec.heel).toFixed(1) + '° ' + st + (rec.tries > 1 ? ' (try ' + rec.tries + ')' : ' (first try)') + '\n' +
      'Score ' + rec.score + '\n' + rec.bar;
  }

  // ---------- Screens ----------
  const ovs = ['ovTitle', 'ovLevels', 'ovIntro', 'ovResult', 'ovFeedback'];
  function show(id) { for (const o of ovs) $(o).classList.toggle('on', o === id); }
  function goTitle() {
    G.screen = 'title'; G.drag = null;
    $('hud').style.display = 'none';
    $('lvlName').textContent = 'Even Keel'; $('seaInfo').textContent = '';
    const n = today(), res = store.get('ek-daily-' + n, null);
    $('dailyBtn').textContent = res ? 'Daily ship #' + n + ' · ' + res.score + ' pts' : 'Daily ship #' + n;
    const next = Math.min(progress.unlocked, C.LEVELS.length);
    $('playBtn').textContent = progress.unlocked > 1 ? 'Continue · level ' + next : 'Play';
    titleScene();
    show('ovTitle'); save();
  }
  function titleScene() {
    // a calm, half-loaded ship behind the title
    const lv = C.LEVELS[7];
    loadLevel(lv, 7);
    const plan = [[0, 0, 0], [1, 0, 3], [2, 1, 4], [5, 0, 0]];
    for (const [i, ri, x] of plan) {
      const c = G.crates[i]; c.ri = Math.min(ri, C.rotations(c.s).length - 1);
      const land = C.landing(G.board, cellsOf(c), x);
      if (land.ok) { C.place(G.board, c.i + 1, land.cells, c.w, c.f); c.placed = true; }
    }
    G.target = G.heel = 1.5;
    G.free = freeboardFor();
    G.screen = 'title'; G.handHint = false;
    $('hud').style.display = 'none';
    $('lvlName').textContent = 'Even Keel'; $('seaInfo').textContent = '';
  }
  function showLevels() {
    const g = $('grid'); g.innerHTML = '';
    C.LEVELS.forEach((lv, i) => {
      const b = document.createElement('button');
      const st = progress.stars[i] || 0, open = i < progress.unlocked;
      b.disabled = !open;
      if (st) b.className = 'done';
      b.innerHTML = '<b></b><span></span>';
      b.firstChild.textContent = i + 1;
      b.lastChild.textContent = open ? '★'.repeat(st) + '☆'.repeat(3 - st) : 'locked';
      b.setAttribute('aria-label', 'Level ' + (i + 1) + ', ' + lv.name + (open ? ', ' + st + ' stars' : ', locked'));
      b.onclick = () => { show(null); startLevel(i); };
      g.appendChild(b);
    });
    show('ovLevels');
  }
  function showIntro(tag, name, tip) {
    $('introTag').textContent = tag; $('introName').textContent = name; $('introTip').textContent = tip;
    G.busy = true; show('ovIntro');
  }
  const STAR = on => `<svg viewBox="0 0 24 24" class="${on ? 's' : ''}"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" fill="${on ? '#f6b93b' : '#d8d2c4'}" stroke="#13293a" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
  function showResult(r) {
    $('resTag').textContent = levelLabel();
    $('resTitle').textContent = r.stars === 3 ? 'Dead level!' : r.stars === 2 ? 'She sails!' : 'Made it, just';
    const sw = $('resStars'); sw.innerHTML = '';
    for (let k = 0; k < 3; k++) { const s = document.createElement('span'); s.innerHTML = STAR(k < r.stars); if (k < r.stars) s.firstChild.style.animationDelay = (0.25 + k * 0.18) + 's'; sw.appendChild(s.firstChild); }
    $('resHeel').textContent = Math.abs(r.heel).toFixed(1) + '°';
    $('resScore').textContent = r.score;
    $('resBest').textContent = r.best;
    const msgs = r.stars === 3 ? 'Perfectly balanced. The crew can sleep tonight.' : r.stars === 2 ? 'A little lean. Under 1.5° earns three stars.' : 'She leans a lot. Under 4° earns two stars.';
    $('resMsg').textContent = r.daily && !r.fresh ? msgs + ' Your daily score stays at ' + r.best + '.' : msgs + (r.newBest ? ' New best!' : '');
    const ta = $('share'); ta.style.display = 'none';
    const bb = $('resBtns'); bb.innerHTML = '';
    const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = fn; bb.appendChild(b); return b; };
    if (r.daily) {
      const t = shareText(r.rec);
      ta.value = t; ta.style.display = 'block';
      btn('Copy my result', 'pri', function () {
        const done = () => { this.textContent = 'Copied'; };
        const fallback = () => { ta.focus(); ta.select(); this.textContent = 'Select the text above and copy it'; };
        try { navigator.clipboard.writeText(t).then(done, fallback); } catch (e) { fallback(); }
      });
      btn('Sail it again', '', () => { show(null); startDaily(); });
      btn('Harbour', '', goTitle);
    } else {
      const last = G.idx >= C.LEVELS.length - 1;
      if (!last) btn('Next level', 'pri', () => { show(null); Ads.betweenLevels(() => startLevel(G.idx + 1), { completed: G.idx + 1 }); });
      else btn('Try the daily ship', 'pri', () => { show(null); startDaily(); });
      const row = document.createElement('div'); row.className = 'btns row';
      bb.appendChild(row);
      const b1 = btn('Replay', '', () => { show(null); startLevel(G.idx); }); row.appendChild(b1);
      const b2 = btn('Levels', '', showLevels); row.appendChild(b2);
      if (last) { const m = document.createElement('p'); m.className = 'small'; m.textContent = 'That was the last level in this test build.'; bb.appendChild(m); }
    }
    $('resBestWrap').style.display = '';
    if (CFG.feedback && !store.get('ek-rated', false) && (G.daily || G.idx >= 1)) {
      const b = document.createElement('button'); b.textContent = 'Rate the game'; b.onclick = () => openFeedback('ovResult'); bb.appendChild(b);
    }
    show('ovResult');
  }

  // ---------- Player feedback (site build only) ----------
  // Stars and tags are sent as anonymous GoatCounter events. A free-text
  // comment is sent only if CFG.formUrl is set (for example a Formspree form).
  const FB_TAGS = ['Fun', 'Too hard', 'Too easy', 'Hard to drag', 'Want more levels', 'Want new ships'];
  let fb = { stars: 0, tags: new Set(), back: 'ovTitle' };
  function openFeedback(back) {
    fb = { stars: 0, tags: new Set(), back };
    const st = $('fbStars'); st.innerHTML = '';
    for (let k = 1; k <= 5; k++) {
      const b = document.createElement('button');
      b.setAttribute('role', 'radio'); b.setAttribute('aria-label', k + (k > 1 ? ' stars' : ' star'));
      b.onclick = () => { fb.stars = k; drawStars(); $('fbSend').disabled = false; sfx.rotate(); };
      st.appendChild(b);
    }
    drawStars();
    const ch = $('fbChips'); ch.innerHTML = '';
    for (const t of FB_TAGS) {
      const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', 'false');
      b.onclick = () => { const on = !fb.tags.has(t); on ? fb.tags.add(t) : fb.tags.delete(t); b.setAttribute('aria-pressed', on); };
      ch.appendChild(b);
    }
    const tx = $('fbText'); tx.value = ''; tx.hidden = !CFG.formUrl;
    $('fbSend').disabled = true; $('fbSend').textContent = 'Send';
    show('ovFeedback');
  }
  function drawStars() {
    [...$('fbStars').children].forEach((b, i) => { b.innerHTML = STAR(i < fb.stars).replace(' class="s"', ''); b.setAttribute('aria-checked', i + 1 === fb.stars); });
  }
  function sendFeedback() {
    if (!fb.stars) return;
    const slug = t => t.toLowerCase().replace(/[^a-z]+/g, '-');
    track('feedback-' + fb.stars + '-stars');
    for (const t of fb.tags) track('feedback-' + slug(t));
    const text = CFG.formUrl ? $('fbText').value.trim().slice(0, 500) : '';
    if (CFG.formUrl && (text || fb.tags.size)) {
      try {
        fetch(CFG.formUrl, {
          method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ stars: fb.stars, tags: [...fb.tags].join(', '), comment: text, level: G.daily ? 'daily ' + G.daily : 'level ' + (G.idx + 1) })
        }).catch(() => { });
      } catch (e) { }
    }
    store.set('ek-rated', true);
    $('rateBtn').hidden = true;
    sfx.win();
    toast('Thanks for the feedback!');
    show(fb.back === 'ovResult' ? 'ovResult' : 'ovTitle');
    if (fb.back === 'ovResult') { const rb = [...$('resBtns').children].find(b => b.textContent === 'Rate the game'); if (rb) rb.remove(); }
  }
  $('fbSend').onclick = sendFeedback;
  $('fbCancel').onclick = () => show(fb.back);
  $('rateBtn').onclick = () => { audio(); openFeedback('ovTitle'); };
  if (CFG.feedback) $('rateBtn').hidden = false;
  function showCapsized() {
    G.screen = 'capsized';
    $('resTag').textContent = levelLabel();
    $('resTitle').textContent = G.capsize.where === 'sea' ? 'Rolled over at sea' : 'Capsized!';
    $('resStars').innerHTML = '';
    $('resHeel').textContent = Math.abs(G.capsize.where === 'sea' ? G.sail.heel : G.target).toFixed(1) + '°';
    $('resScore').textContent = '0';
    $('resBestWrap').style.display = 'none';
    $('resMsg').textContent = G.capsize.where === 'sea'
      ? 'She was level enough for the harbour, but the swell pushed her past ' + G.level.limit + '°. Keep the lean inside the striped band.'
      : 'Too much weight on one side. She tips past ' + G.level.limit + '°. Try loading the other side first.';
    $('share').style.display = 'none';
    const bb = $('resBtns'); bb.innerHTML = '';
    const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = fn; bb.appendChild(b); return b; };
    const undo = () => { show(null); restoreAfterCapsize(); };
    if (G.lifts > 0) btn('Undo last crate · uses 1 lift', 'pri', () => { undo(); liftLast(); });
    else if (!G.bonusUsed) btn('Undo last crate · bonus', 'pri', () => Ads.rewarded(() => { G.bonusUsed = true; undo(); liftLast(true); }, () => { }, { reason: 'undo-capsize' }));
    btn('Start over', G.lifts > 0 || !G.bonusUsed ? '' : 'pri', () => { show(null); G.daily ? startDailyQuiet() : startLevelQuiet(G.idx); });
    show('ovResult');
    sfx.fail();
  }
  function startLevelQuiet(i) { loadLevel(C.LEVELS[i], i); }
  function startDailyQuiet() { loadLevel(JSON.parse(JSON.stringify(dailyCache[today()] || C.dailyLevel(today()))), -1); }
  function restoreAfterCapsize() {
    G.capsize = null; G.sail = null; G.hideCargo = false; G.sink = 0; G.shipX = 0; G.busy = false;
    G.parts = G.parts.filter(p => !p.sea);
    G.screen = 'play';
    const ph = C.physics(G.board, G.level); G.heel = Math.sign(ph.heel) * Math.min(Math.abs(ph.heel), G.level.limit + 2); G.heelV = 0; G.target = ph.heel;
  }

  let toastT = 0;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  // ---------- Buttons ----------
  $('playBtn').onclick = () => { audio(); show(null); startLevel(Math.min(progress.unlocked, C.LEVELS.length) - 1); };
  $('dailyBtn').onclick = () => { audio(); show(null); startDaily(); };
  $('levelsBtn').onclick = () => { audio(); showLevels(); };
  $('levelsBack').onclick = () => { G.screen === 'title' ? show('ovTitle') : (show(null), G.busy = false); };
  $('levelsDaily').onclick = () => { show(null); startDaily(); };
  $('introGo').onclick = () => { audio(); show(null); G.busy = false; };
  $('menuBtn').onclick = () => { audio(); if (G.screen === 'title') showLevels(); else goTitle(); };
  $('liftBtn').onclick = () => { audio(); liftPressed(); };
  $('restartBtn').onclick = () => { audio(); if (G.screen === 'play' && !G.busy) { G.daily ? startDailyQuiet() : startLevelQuiet(G.idx); toast('Fresh start'); } };
  function soundIcon() { $('soundBtn').style.opacity = muted ? 0.45 : 1; $('soundBtn').setAttribute('aria-label', muted ? 'Sound off' : 'Sound on'); }
  $('soundBtn').onclick = () => { muted = !muted; store.set('ek-muted', muted); soundIcon(); if (!muted) sfx.pick(); };
  soundIcon();

  // ---------- Drawing ----------
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function drawSky() {
    const { w, seaY } = L;
    const g = ctx.createLinearGradient(0, 0, 0, seaY);
    g.addColorStop(0, '#6ec3e6'); g.addColorStop(0.65, '#bfe6f2'); g.addColorStop(1, '#fde3bf');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, seaY + 2);
    // sun
    const sx = w * 0.82, sy = seaY * 0.42;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 70);
    sg.addColorStop(0, '#fff6d8'); sg.addColorStop(0.35, '#ffe9a8aa'); sg.addColorStop(1, '#ffe9a800');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 70, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, 7); ctx.fill();
    // clouds
    ctx.fillStyle = '#ffffffd0';
    for (let k = 0; k < 4; k++) {
      const cx = ((k * 0.31 + G.t * 0.006 * (1 + k * 0.3)) % 1.3 - 0.15) * w, cy = 30 + k * 23 + (k % 2) * 30;
      const s = 0.7 + (k % 3) * 0.25;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34 * s, 11 * s, 0, 0, 7); ctx.ellipse(cx - 18 * s, cy + 3, 20 * s, 9 * s, 0, 0, 7); ctx.ellipse(cx + 16 * s, cy - 5 * s, 20 * s, 12 * s, 0, 0, 7);
      ctx.fill();
    }
    // far harbour: hills, warehouses and cranes
    ctx.fillStyle = '#9cc7c9';
    ctx.beginPath(); ctx.moveTo(0, seaY);
    for (let x = 0; x <= w; x += 20) ctx.lineTo(x, seaY - 16 - Math.sin(x * 0.012) * 10 - Math.sin(x * 0.031) * 5);
    ctx.lineTo(w, seaY); ctx.fill();
    ctx.fillStyle = '#a9cdd1';
    const base = seaY - 4;
    for (let k = 0; k < 6; k++) { const x = w * (0.04 + k * 0.11), bw = 26 + (k % 3) * 10, bh = 10 + (k % 2) * 8; ctx.fillRect(x, base - bh, bw, bh + 4); }
    ctx.strokeStyle = '#a2c8cc'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (const fx of [0.1, 0.24, 0.66]) {
      const x = w * fx, top = base - 96;
      ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, top); ctx.lineTo(x + 40, top); ctx.moveTo(x - 12, top); ctx.lineTo(x, top);
      ctx.moveTo(x, top + 10); ctx.lineTo(x + 26, top); ctx.moveTo(x + 32, top); ctx.lineTo(x + 32, top + 16);
      ctx.stroke();
    }
    // gulls
    ctx.strokeStyle = '#2b4a5a'; ctx.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const gx = ((G.t * (14 + k * 5) + k * 260) % (w + 120)) - 60, gy = 40 + k * 26 + Math.sin(G.t * 0.8 + k) * 6;
      const f = Math.sin(G.t * 6 + k * 2) * 3;
      ctx.beginPath(); ctx.moveTo(gx - 7, gy - f); ctx.quadraticCurveTo(gx - 3, gy - 4, gx, gy); ctx.quadraticCurveTo(gx + 3, gy - 4, gx + 7, gy - f); ctx.stroke();
    }
  }
  function drawSeaBack() {
    const { w, h, seaY } = L;
    const g = ctx.createLinearGradient(0, seaY, 0, h);
    g.addColorStop(0, '#2a8ca3'); g.addColorStop(0.4, '#17657f'); g.addColorStop(1, '#0c3f55');
    ctx.fillStyle = g; ctx.fillRect(0, seaY, w, h - seaY);
    ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      const y = seaY + 8 + k * 16, off = (G.t * (12 + k * 4) + k * 50) % 60;
      ctx.beginPath();
      for (let x = -60 + off; x < w; x += 60) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 3, x + 20, y); }
      ctx.stroke();
    }
  }
  function waveY(x) {
    const amp = G.sail ? 3 + G.sail.amp * 1.2 : 2.2;
    return L.seaY + Math.sin(x * 0.03 + G.t * 2) * amp + Math.sin(x * 0.07 - G.t * 1.3) * amp * 0.4;
  }
  function drawSeaFront() {
    const { w } = L;
    ctx.fillStyle = '#1f7f98c8';
    ctx.beginPath(); ctx.moveTo(0, L.quayTop);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, waveY(x) + 3);
    ctx.lineTo(w, L.quayTop); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= w + 8; x += 8) { const y = waveY(x) + 3; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }

  function drawCrate(cells, x0, y0, s, w, fragile, opt) {
    opt = opt || {};
    const set = new Set(cells.map(([x, y]) => x + ',' + y));
    const col = opt.col || WCOL[Math.min(8, Math.max(1, Math.round(w)))], dark = WDARK[Math.min(8, Math.max(1, Math.round(w)))];
    const container = w >= 3 && w <= 4;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    for (const [x, y] of cells) {
      const rx = x0 + x * s, ry = y0 - (y + 1) * s;
      ctx.fillStyle = fragile ? '#f4efe4' : col;
      ctx.fillRect(rx, ry, s + 0.6, s + 0.6);
      ctx.strokeStyle = fragile ? '#d9cdb5' : dark; ctx.globalAlpha *= 0.35; ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.beginPath();
      if (container) for (let k = 1; k < 5; k++) { ctx.moveTo(rx + k * s / 5, ry + s * 0.12); ctx.lineTo(rx + k * s / 5, ry + s * 0.88); }
      else for (let k = 1; k < 3; k++) { ctx.moveTo(rx + s * 0.08, ry + k * s / 3); ctx.lineTo(rx + s * 0.92, ry + k * s / 3); }
      ctx.stroke();
      ctx.globalAlpha /= 0.35;
    }
    if (fragile) {
      ctx.strokeStyle = '#d6452f'; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.globalAlpha *= 0.8;
      for (const [x, y] of cells) { const rx = x0 + x * s, ry = y0 - (y + 1) * s; ctx.beginPath(); ctx.moveTo(rx, ry + s * 0.2); ctx.lineTo(rx + s, ry + s * 0.2); ctx.stroke(); }
      ctx.globalAlpha /= 0.8;
    }
    // outline only on outside edges
    ctx.strokeStyle = opt.edge || '#13293a'; ctx.lineWidth = Math.max(1.4, s * 0.075); ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of cells) {
      const rx = x0 + x * s, ry = y0 - (y + 1) * s;
      if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(rx, ry); ctx.lineTo(rx + s, ry); }
      if (!set.has(x + ',' + (y - 1))) { ctx.moveTo(rx, ry + s); ctx.lineTo(rx + s, ry + s); }
      if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + s); }
      if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(rx + s, ry); ctx.lineTo(rx + s, ry + s); }
    }
    ctx.stroke();
    // weight label on the most central cell
    let mx = 0, my = 0; for (const [x, y] of cells) { mx += x; my += y; } mx /= cells.length; my /= cells.length;
    let lc = cells[0], bd = Infinity;
    for (const c of cells) { const d = (c[0] - mx) ** 2 + (c[1] - my) ** 2; if (d < bd) { bd = d; lc = c; } }
    const lx = x0 + (lc[0] + 0.5) * s, ly = y0 - (lc[1] + 0.5) * s;
    if (s >= 11) {
      ctx.fillStyle = fragile ? '#13293a' : (w >= 5 || container ? '#fffaf0' : '#13293a');
      ctx.font = Math.round(s * 0.5) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(w + 't', lx, ly + s * 0.04);
      if (fragile) drawGlass(x0 + (lc[0] + 0.82) * s, y0 - (lc[1] + 0.78) * s, s * 0.32);
    }
    ctx.restore();
  }
  function drawGlass(x, y, s) {
    ctx.save(); ctx.strokeStyle = '#d6452f'; ctx.lineWidth = Math.max(1.2, s * 0.14); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.35, y - s * 0.5); ctx.quadraticCurveTo(x - s * 0.4, y, x, y + s * 0.05); ctx.quadraticCurveTo(x + s * 0.4, y, x + s * 0.35, y - s * 0.5); ctx.closePath();
    ctx.moveTo(x, y + s * 0.05); ctx.lineTo(x, y + s * 0.45); ctx.moveTo(x - s * 0.25, y + s * 0.45); ctx.lineTo(x + s * 0.25, y + s * 0.45);
    ctx.stroke(); ctx.restore();
  }

  function drawShip() {
    const lv = G.level; if (!lv) return;
    const cs = L.cs, W = lv.W, dk = deckY(), p = pivot();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(G.heel * Math.PI / 180);
    const hw = W * cs / 2 + cs * 0.5, depth = cs * 1.55;
    const bowUp = lv.ship === 'barge' ? 0 : cs * 0.45;
    // hull
    ctx.beginPath();
    ctx.moveTo(-hw, dk);
    ctx.lineTo(hw - cs * 0.2, dk);
    if (lv.ship === 'barge') { ctx.lineTo(hw + cs * 0.15, dk + cs * 0.25); ctx.lineTo(hw - cs * 0.1, dk + depth); }
    else { ctx.lineTo(hw + cs * 0.55, dk - bowUp); ctx.quadraticCurveTo(hw + cs * 0.3, dk + depth * 0.7, hw - cs * 0.45, dk + depth); }
    ctx.lineTo(-hw + cs * 0.25, dk + depth);
    ctx.quadraticCurveTo(-hw - cs * 0.1, dk + depth * 0.6, -hw, dk);
    ctx.closePath();
    ctx.save(); ctx.clip();
    ctx.fillStyle = lv.ship === 'freighter' ? '#24506b' : lv.ship === 'coaster' ? '#2f6b4f' : '#c4462e';
    ctx.fillRect(-hw - cs, dk - bowUp - 2, hw * 2 + cs * 2, depth + bowUp + 4);
    ctx.fillStyle = '#8f2f25'; ctx.fillRect(-hw - cs, dk + depth * 0.62, hw * 2 + cs * 2, depth);
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(-hw - cs, dk + cs * 0.22, hw * 2 + cs * 2, cs * 0.12);
    // portholes / rivets
    ctx.fillStyle = '#ffffff55';
    for (let x = -hw + cs * 0.6; x < hw - cs * 0.4; x += cs * 0.9) { ctx.beginPath(); ctx.arc(x, dk + cs * 0.55, cs * 0.07, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = '#13293a'; ctx.lineWidth = Math.max(2, cs * 0.07); ctx.lineJoin = 'round'; ctx.stroke();
    // name on the bow
    ctx.fillStyle = '#fffaf0'; ctx.font = Math.round(cs * 0.28) + 'px ' + FONT; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(lv.ship === 'freighter' ? 'KEEL STAR' : lv.ship === 'coaster' ? 'MALABAR' : 'BARGE 7', hw - cs * 0.3, dk + cs * 1.0);
    // deck
    ctx.fillStyle = '#d9b27a'; ctx.fillRect(-hw + cs * 0.1, dk - cs * 0.12, hw * 2 - cs * 0.3, cs * 0.12);
    // load limit line and column marks
    const topY = dk - lv.H * cs;
    const showGuide = G.drag && G.drag.moved;
    ctx.save();
    ctx.setLineDash([cs * 0.18, cs * 0.14]);
    ctx.strokeStyle = showGuide ? '#13293a88' : '#13293a33'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(L.gridLeft - cs * 0.2, topY); ctx.lineTo(-L.gridLeft + cs * 0.2, topY); ctx.stroke();
    ctx.restore();
    if (showGuide) {
      ctx.fillStyle = '#ffffff22';
      for (let x = 0; x < W; x += 2) ctx.fillRect(L.gridLeft + x * cs, topY, cs, lv.H * cs);
    }
    // railing posts at ends
    ctx.strokeStyle = '#13293a'; ctx.lineWidth = 2;
    for (const x of [-hw + cs * 0.15, hw - cs * 0.3]) { ctx.beginPath(); ctx.moveTo(x, dk - cs * 0.12); ctx.lineTo(x, dk - cs * 0.55); ctx.stroke(); }
    // mast on the coaster
    if (lv.ship === 'coaster') {
      const mx = hw + cs * 0.1;
      ctx.beginPath(); ctx.moveTo(mx, dk - bowUp); ctx.lineTo(mx, dk - bowUp - cs * 1.4); ctx.stroke();
      ctx.fillStyle = '#e2552d'; ctx.beginPath(); ctx.moveTo(mx, dk - bowUp - cs * 1.4); ctx.lineTo(mx + cs * 0.45, dk - bowUp - cs * 1.25); ctx.lineTo(mx, dk - bowUp - cs * 1.1); ctx.fill();
    }
    // superstructure (blocked cells)
    const blocked = lv.blocked || [];
    if (blocked.length) {
      for (const [x, y] of blocked) {
        const tl = cellLocal(x, y);
        ctx.fillStyle = '#fffaf0'; ctx.fillRect(tl.x, tl.y, cs + 0.6, cs + 0.6);
        ctx.fillStyle = '#2d5d7a';
        ctx.fillRect(tl.x + cs * 0.18, tl.y + cs * 0.3, cs * 0.26, cs * 0.26);
        ctx.fillRect(tl.x + cs * 0.56, tl.y + cs * 0.3, cs * 0.26, cs * 0.26);
      }
      const set = new Set(blocked.map(([x, y]) => x + ',' + y));
      ctx.strokeStyle = '#13293a'; ctx.lineWidth = Math.max(1.5, cs * 0.06); ctx.beginPath();
      for (const [x, y] of blocked) {
        const tl = cellLocal(x, y);
        if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(tl.x, tl.y); ctx.lineTo(tl.x + cs, tl.y); }
        if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(tl.x, tl.y); ctx.lineTo(tl.x, tl.y + cs); }
        if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(tl.x + cs, tl.y); ctx.lineTo(tl.x + cs, tl.y + cs); }
      }
      ctx.stroke();
      // funnel on the tallest column
      let top = blocked[0]; for (const b of blocked) if (b[1] > top[1]) top = b;
      if (lv.ship === 'freighter') {
        const tl = cellLocal(top[0], top[1]);
        ctx.fillStyle = '#13293a'; ctx.fillRect(tl.x + cs * 0.22, tl.y - cs * 0.7, cs * 0.56, cs * 0.7);
        ctx.fillStyle = '#e2552d'; ctx.fillRect(tl.x + cs * 0.22, tl.y - cs * 0.55, cs * 0.56, cs * 0.18);
        // smoke
        for (let k = 0; k < 3; k++) {
          const ph = (G.t * 0.5 + k / 3) % 1;
          ctx.fillStyle = 'rgba(240,240,240,' + (0.5 * (1 - ph)) + ')';
          ctx.beginPath(); ctx.arc(tl.x + cs * 0.5 - ph * cs * 1.2, tl.y - cs * 0.8 - ph * cs * 1.2, cs * (0.15 + ph * 0.3), 0, 7); ctx.fill();
        }
      }
    }
    // cargo
    if (!G.hideCargo) {
      for (const p2 of G.board.placed) {
        let mx = Infinity, my = Infinity; for (const [x, y] of p2.cells) { mx = Math.min(mx, x); my = Math.min(my, y); }
        const rel = p2.cells.map(([x, y]) => [x - mx, y - my]);
        const o = cellLocal(mx, my);
        drawCrate(rel, o.x, o.y + cs, cs, p2.w, p2.fragile);
      }
    }
    // ghost
    const d = G.drag;
    if (d && d.ghost && d.moved) {
      const gh = d.ghost, cells = cellsOf(d.c);
      const o = cellLocal(gh.col, gh.land.y);
      const lim = lv.limit, safe = lim - lv.swell, h = Math.abs(gh.ph.heel);
      const edge = !gh.land.ok ? '#c8462e' : h > lim ? '#c8462e' : h > safe ? '#e09a12' : '#1c8a4d';
      ctx.save();
      ctx.setLineDash([cs * 0.16, cs * 0.1]);
      drawCrate(cells, o.x, o.y + cs, cs, d.c.w, d.c.f, { alpha: 0.42, edge });
      ctx.restore();
      // drop line
      ctx.strokeStyle = edge + '88'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      const sz = C.size(cells);
      ctx.beginPath(); ctx.moveTo(o.x + sz.w * cs / 2, o.y + cs - sz.h * cs); ctx.lineTo(o.x + sz.w * cs / 2, topY - cs * 0.3); ctx.stroke();
      ctx.setLineDash([]);
    }
    // falling crate
    if (G.anim) {
      const a = G.anim, k = Math.min(1, a.t / a.dur), e = k * k;
      const x = a.from.x + (a.to.x - a.from.x) * e, y = a.from.y + (a.to.y - a.from.y) * e;
      drawCrate(cellsOf(a.c), x, y, cs, a.c.w, a.c.f);
    }
    ctx.restore();
  }

  function drawQuay() {
    const { w, h, quayTop } = L;
    ctx.fillStyle = '#7a5434'; ctx.fillRect(0, quayTop, w, h - quayTop);
    ctx.fillStyle = '#a77a4f'; ctx.fillRect(0, quayTop, w, 8);
    ctx.strokeStyle = '#5e3f26'; ctx.lineWidth = 1;
    for (let y = quayTop + 22; y < h; y += 22) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    for (let x = 30; x < w; x += 90) { ctx.beginPath(); ctx.moveTo(x, quayTop + 8); ctx.lineTo(x, h); ctx.stroke(); }
    // bollards
    ctx.fillStyle = '#2b2f33';
    for (const x of [18, w - 30]) { roundRect(x, quayTop - 10, 14, 14, 4); ctx.fill(); }
    // label
    ctx.fillStyle = '#f3dcb8aa'; ctx.font = '12px Nunito, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const left = remaining();
    if (G.screen === 'play' && G.level) ctx.fillText(left ? left + ' crate' + (left > 1 ? 's' : '') + ' on the quay · tap one to turn it' : 'All aboard', 12, quayTop + 12);
  }
  function drawTray(dt) {
    for (const c of G.crates) {
      if (c.placed || (G.drag && G.drag.c === c)) continue;
      const k = 1 - Math.pow(0.0005, dt);
      c.x += (c.hx - c.x) * k; c.y += (c.hy - c.y) * k; c.sc += (c.ts - c.sc) * k;
      c.spin = Math.max(0, c.spin - dt * 5);
      const cells = cellsOf(c), sz = C.size(cells);
      ctx.save();
      if (c.spin > 0) {
        const cx = c.x + sz.w * c.sc / 2, cy = c.y - sz.h * c.sc / 2;
        ctx.translate(cx, cy); ctx.rotate(-c.spin * Math.PI / 2 * 0.5); ctx.scale(1 + c.spin * 0.1, 1 + c.spin * 0.1); ctx.translate(-cx, -cy);
      }
      ctx.fillStyle = '#00000033'; ctx.fillRect(c.x + 3, c.y - 2, sz.w * c.sc, 5);
      drawCrate(cells, c.x, c.y, c.sc, c.w, c.f);
      ctx.restore();
    }
    const d = G.drag;
    if (d) {
      const b = dragBox(d), c = d.c;
      const k = 1 - Math.pow(0.0005, dt);
      c.sc += (L.cs - c.sc) * k;
      ctx.save();
      ctx.shadowColor = '#0006'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
      drawCrate(cellsOf(c), b.x, b.y, c.sc, c.w, c.f);
      ctx.restore();
    }
  }

  function drawGauge() {
    const lv = G.level; if (!lv || G.screen === 'title') return;
    const r = Math.min(50, L.w * 0.14), cx = L.w / 2, cy = 14 + r;
    const lim = lv.limit, safe = lim - lv.swell, range = lim * 1.4;
    const ang = v => (-90 + Math.max(-1, Math.min(1, v / range)) * 80) * Math.PI / 180;
    ctx.save();
    ctx.fillStyle = '#13293ad9';
    roundRect(cx - r - 22, 4, (r + 22) * 2, r + 58, 18); ctx.fill();
    const band = (a, b, col) => { ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, r, ang(a), ang(b)); ctx.stroke(); };
    band(-range, -lim, '#d6452f'); band(lim, range, '#d6452f');
    band(-lim, -safe, '#f0a830'); band(safe, lim, '#f0a830');
    band(-safe, safe, '#47b36b');
    // stripes on the swell band
    if (lv.swell) {
      ctx.strokeStyle = '#13293a55'; ctx.lineWidth = 2;
      for (const sgn of [-1, 1]) for (let v = safe; v < lim; v += 0.8) { const a = ang(sgn * v); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); ctx.lineTo(cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4)); ctx.stroke(); }
    }
    // preview needle
    const d = G.drag;
    if (d && d.ghost && d.moved) {
      const a = ang(d.ghost.ph.heel);
      ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 3; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2)); ctx.stroke(); ctx.setLineDash([]);
    }
    const a = ang(G.heel);
    ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)); ctx.stroke();
    ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
    // numbers
    const shown = d && d.ghost && d.moved ? d.ghost.ph.heel : G.sail ? G.heel : G.target;
    const hv = Math.abs(shown);
    ctx.fillStyle = hv > lim ? '#ff8a73' : hv > safe ? '#ffd27a' : '#fffaf0';
    ctx.font = '22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(hv.toFixed(1) + '°', cx, cy + 27);
    ctx.font = '800 11px Nunito, sans-serif'; ctx.fillStyle = '#9fd8ea';
    const lab = d && d.ghost && d.moved ? (hv > lim ? 'would capsize' : 'if dropped here') : G.sail ? 'at sea' : hv < 0.05 ? 'level' : (shown > 0 ? 'leaning right' : 'leaning left');
    ctx.fillText(lab, cx, cy + 42);
    ctx.restore();
    // warning glow
    if (!G.sail && Math.abs(G.target) > lim * 0.8 && !G.capsize && G.screen === 'play') {
      ctx.fillStyle = 'rgba(214,69,47,' + (0.08 + 0.06 * Math.sin(G.t * 6)) + ')';
      ctx.fillRect(0, 0, L.w, L.h);
    }
  }

  function drawHand() {
    if (!G.handHint || G.busy || G.drag) return;
    const c = G.crates.find(q => !q.placed); if (!c) return;
    const ph = (G.t % 2.4) / 2.4;
    const sx = c.x + C.size(cellsOf(c)).w * c.sc / 2, sy = c.y - c.sc / 2;
    const tx = pivot().x, ty = pivot().y + deckY() - L.cs * 1.2;
    const k = ph < 0.15 ? 0 : ph > 0.75 ? 1 : (ph - 0.15) / 0.6, e = k * k * (3 - 2 * k);
    const x = sx + (tx - sx) * e, y = sy + (ty - sy) * e;
    ctx.save();
    ctx.globalAlpha = ph > 0.85 ? (1 - ph) / 0.15 : 1;
    ctx.fillStyle = '#ffffffcc'; ctx.strokeStyle = '#13293a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(G.t * 6) * 2, 0, 7); ctx.strokeStyle = '#ffffff99'; ctx.stroke();
    ctx.restore();
  }

  function drawParts(dt, back) {
    if (back) { // update once per frame
      for (const p of G.parts) {
        p.life -= dt; p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.sea && p.y > L.seaY + 10 && !p.splashed) { p.splashed = true; splash(p.x, 5); p.vy *= 0.2; p.vx *= 0.3; p.g = 60; }
        if (p.rot !== undefined) p.rot += p.vr * dt;
      }
      G.parts = G.parts.filter(p => p.life > 0);
    }
    for (const p of G.parts) {
      if (!!p.back !== back) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.5));
      ctx.fillStyle = p.col;
      if (p.sq) { ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.sq / 2, -p.sq / 2, p.sq, p.sq); if (p.sea) { ctx.strokeStyle = '#13293a'; ctx.lineWidth = 1.5; ctx.strokeRect(-p.sq / 2, -p.sq / 2, p.sq, p.sq); } }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }

  // ---------- Main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    G.t += dt;
    update(dt);
    ctx.save();
    if (G.shake > 0.1 && !reduceMotion) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    drawSky();
    drawSeaBack();
    drawShip();
    drawSeaFront();
    drawParts(dt, true);
    drawQuay();
    drawTray(dt);
    drawParts(dt, false);
    drawHand();
    ctx.restore();
    drawGauge();
    requestAnimationFrame(frame);
  }
  function update(dt) {
    G.shake *= Math.pow(0.002, dt);
    if (G.anim) { G.anim.t += dt; if (G.anim.t >= G.anim.dur) commitDrop(); }
    if (G.sailAt && G.t >= G.sailAt) { G.sailAt = 0; startSail(); }
    let target = G.target;
    if (G.sail && !G.capsize) {
      const s = G.sail; s.t += dt;
      const ramp = Math.min(1, s.t / 1.5);
      target = s.heel + Math.sin(s.t * 2.6) * s.amp * ramp;
      if (Math.abs(target) > G.level.limit && !s.tipped) { s.tipped = true; G.target = target; startCapsize('sea'); }
      if (s.t > 2.2 && !G.capsize) G.shipX += (s.t - 2.2) * 120 * dt * 3;
      if (s.t > 2 && s.t - dt <= 2) for (let k = 0; k < 3; k++) splash(L.cx - L.W * L.cs / 2, 2);
      if (s.t > 4.2 && !s.done) finishSail();
    }
    if (G.capsize) {
      const c = G.capsize; c.t += dt;
      target = c.dir * Math.min(100, G.level.limit + c.t * c.t * 140);
      if (c.t > 0.35 && !c.debris) { c.debris = true; spawnDebris(); sfx.splash(); splash(L.cx + c.dir * L.W * L.cs * 0.4, 30); }
      G.sink = Math.max(0, c.t - 0.4) * L.cs * 1.2;
      if (c.t > 1.8 && G.screen === 'play') showCapsized();
      const k = 1 - Math.pow(0.02, dt);
      G.heel += (target - G.heel) * k;
      return;
    }
    // springy tilt
    const kS = 34, damp = 7.5;
    G.heelV += ((target - G.heel) * kS - G.heelV * damp) * dt;
    G.heel += G.heelV * dt;
    if (reduceMotion) { G.heel = target; G.heelV = 0; }
  }

  // ---------- Keep progress across a page reload ----------
  function snapshot() {
    if (G.screen !== 'play' && G.screen !== 'capsized') return { screen: 'title' };
    return { screen: 'play', idx: G.idx, daily: G.daily, moves: G.moves.slice(), lifts: G.lifts, bonusUsed: G.bonusUsed };
  }
  function save() { try { window.claude?.hot?.snapshot?.(snapshot); } catch (e) { } }
  function restore(d) {
    if (!d || d.screen !== 'play') {
      if (CFG.landInGame) { titleScene(); show(null); startLevel(Math.min(progress.unlocked, C.LEVELS.length) - 1); return; }
      goTitle(); return;
    }
    show(null);
    if (d.daily) { if (d.daily !== today()) { goTitle(); return; } startDailyQuiet(); } else startLevelQuiet(d.idx || 0);
    for (const m of d.moves || []) {
      const c = G.crates[m.i]; if (!c || c.placed) continue;
      c.ri = Math.min(m.ri || 0, C.rotations(c.s).length - 1);
      const land = C.landing(G.board, cellsOf(c), m.x); if (!land.ok) break;
      C.place(G.board, c.i + 1, land.cells, c.w, c.f); c.placed = true; G.moves.push(m);
      G.history.push(C.physics(G.board, G.level).heel);
    }
    const ph = C.physics(G.board, G.level);
    if (Math.abs(ph.heel) > G.level.limit || !remaining()) { startLevelQuiet(G.idx); if (d.daily) startDailyQuiet(); return; }
    G.target = G.heel = ph.heel; G.free = freeboardFor();
    if (typeof d.lifts === 'number') G.lifts = d.lifts; G.bonusUsed = !!d.bonusUsed;
    updateHud(); save();
  }

  new ResizeObserver(() => layout()).observe(cv);
  layout();
  const boot = () => {
    const hot = window.claude && window.claude.hot;
    if (hot && hot.ready) hot.ready(restore); else restore(hot && hot.data ? hot.data : null);
  };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { }).catch(() => { });
  boot();
  requestAnimationFrame(frame);
})();
