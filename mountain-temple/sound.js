// Mountain Temple sound: bamboo flute, koto, drums, wind and fight sounds, all made with Web Audio.
let ctx = null, master, music, sfx, wet, musicGain;
const S = { on: false };
function rnd(a, b) { return a + Math.random() * (b - a); }
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// iPhones only let sound start from a finished tap (touchend or click), not from a finger going down, so the audio is also
// unlocked on those; and the audio session is set to "playback", so iOS treats the game like a video, not a ringtone sound
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
function unlockAudio() {
  if (!ctx) initSound(); if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => { });
  try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { }
}
if (typeof document !== 'undefined' && document.addEventListener) ['touchend', 'click', 'pointerup', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
export function initSound() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  master = ctx.createDynamicsCompressor(); master.threshold.value = -16; master.ratio.value = 3; master.connect(ctx.destination);
  // hall reverb from decaying noise
  const len = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.55; wet.connect(conv); conv.connect(master);
  musicGain = ctx.createGain(); musicGain.gain.value = 0.8; musicGain.connect(master);
  music = ctx.createGain(); music.connect(musicGain); music.connect(wet);
  sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master); const sw = ctx.createGain(); sw.gain.value = 0.25; sfx.connect(sw); sw.connect(wet);
  const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(master); s.start(0);
  S.on = true; ambience();
}
let noiseBuf;
function noise() { if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n; }
function g(v) { const x = ctx.createGain(); x.gain.value = v; return x; }
function pan(node, p, dest) { if (ctx.createStereoPanner && p) { const sp = ctx.createStereoPanner(); sp.pan.value = p; node.connect(sp); sp.connect(dest); } else node.connect(dest); }

// ---------- instruments ----------
// Bamboo flute: sine with a breathy noise band, a slide into the note and late vibrato.
function flute(m, t, dur, vol = 0.09, bend = true) {
  const f = hz(m), o = ctx.createOscillator(), o2 = ctx.createOscillator(), e = g(0), e2 = g(0);
  o.type = 'sine'; o2.type = 'triangle';
  o.frequency.setValueAtTime(bend ? f * 0.94 : f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
  o2.frequency.setValueAtTime(f * 2, t);
  const lfo = ctx.createOscillator(), lg = g(0); lfo.frequency.value = 5.2; lfo.connect(lg); lg.connect(o.frequency);
  lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur * 0.6, 0.9));
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.09); e.gain.setValueAtTime(vol, t + dur * 0.7); e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
  e2.gain.setValueAtTime(0.0001, t); e2.gain.exponentialRampToValueAtTime(vol * 0.12, t + 0.08); e2.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
  o.connect(e); o2.connect(e2); e.connect(music); e2.connect(music);
  // breath
  const n = noise(), bp = ctx.createBiquadFilter(), ne = g(0); bp.type = 'bandpass'; bp.frequency.value = f * 2.1; bp.Q.value = 3;
  n.connect(bp); bp.connect(ne); ne.connect(music);
  ne.gain.setValueAtTime(0.0001, t); ne.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.05); ne.gain.exponentialRampToValueAtTime(vol * 0.12, t + 0.3); ne.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
  [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + dur + 0.4); }); n.start(t, Math.random()); n.stop(t + dur + 0.4);
}
function koto(m, t, vol = 0.07, p = 0) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), e = g(0); o.type = 'sawtooth'; o.frequency.value = hz(m);
  f.type = 'lowpass'; f.frequency.setValueAtTime(hz(m) * 6, t); f.frequency.exponentialRampToValueAtTime(hz(m) * 1.2, t + 0.6);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  o.connect(f); f.connect(e); pan(e, p, music); o.start(t); o.stop(t + 1.7);
}
function taiko(t, vol = 0.5, low = true) {
  const o = ctx.createOscillator(), e = g(0); o.frequency.setValueAtTime(low ? 120 : 260, t); o.frequency.exponentialRampToValueAtTime(low ? 50 : 140, t + 0.25);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 0.6 : 0.18));
  o.connect(e); e.connect(music); o.start(t); o.stop(t + 0.7);
  const n = noise(), f = ctx.createBiquadFilter(), ne = g(0); f.type = 'lowpass'; f.frequency.value = low ? 700 : 2500; n.connect(f); f.connect(ne); ne.connect(music);
  ne.gain.setValueAtTime(vol * 0.3, t); ne.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); n.start(t); n.stop(t + 0.1);
}
function pad(ms, t, dur, vol = 0.02) {
  ms.forEach(m => [-7, 7].forEach(dt => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), e = g(0); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt;
    f.type = 'lowpass'; f.frequency.value = 1100; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); e.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.1);
    o.connect(f); f.connect(e); e.connect(music); o.start(t); o.stop(t + dur * 1.2);
  }));
}

// a rising rush of air before a big moment
function swell(t, dur) {
  const n = noise(), f = ctx.createBiquadFilter(), e = g(0); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(300, t - dur); f.frequency.exponentialRampToValueAtTime(6000, t);
  e.gain.setValueAtTime(0.0001, t - dur); e.gain.exponentialRampToValueAtTime(0.25, t - 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  n.connect(f); f.connect(e); e.connect(music); n.start(Math.max(ctx.currentTime, t - dur)); n.stop(t + 0.1);
}
// a soft choir: detuned triangles through a vowel-like filter, with slow vibrato
function choir(ms, t, dur, vol = 0.012) {
  ms.forEach(m => [-6, 6].forEach(dt => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), e = g(0), lfo = ctx.createOscillator(), lg = g(4);
    o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = dt; lfo.frequency.value = 4.6 + Math.random(); lfo.connect(lg); lg.connect(o.detune);
    f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 0.9;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); e.gain.setValueAtTime(vol, t + dur * 0.8); e.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.15);
    o.connect(f); f.connect(e); e.connect(music); [o, lfo].forEach(x => { x.start(t); x.stop(t + dur * 1.2); });
  }));
}

// ---------- music ----------
// Yo scale (D E G A B) for the village, In scale (D Eb G A Bb) for danger, D major lift for the win.
const YO = [62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86];
const VILLAGE = [ // [scale index, beats]
  [5, 3], [4, 1], [3, 2], [4, 2], [5, 4], [7, 2], [6, 1], [5, 1], [4, 4],
  [3, 2], [2, 1], [3, 1], [4, 2], [2, 2], [1, 3], [0, 1], [1, 4], [-1, 4],
  [5, 2], [7, 2], [8, 3], [7, 1], [6, 2], [5, 2], [4, 4], [5, 2], [4, 1], [3, 1], [2, 4], [-1, 4],
];
const HERO = [[7, 1], [8, 1], [9, 2], [8, 1], [7, 1], [5, 2], [7, 1], [8, 1], [10, 3], [9, 1], [8, 4], [7, 1], [8, 1], [9, 2], [10, 1], [9, 1], [8, 2], [7, 1], [5, 1], [7, 4], [-1, 2]];
// The Golden Lotus theme: a heroic D major march, its own melody (MIDI note, beats)
const LOTUS = [[74, 2], [78, 1], [81, 1], [86, 4], [85, 2], [81, 2], [83, 4], [78, 2], [81, 1], [83, 1], [86, 3], [88, 1], [90, 4], [88, 2], [86, 2], [85, 2], [81, 2], [83, 4],
  [81, 2], [83, 1], [85, 1], [86, 3], [83, 1], [81, 2], [78, 2], [76, 4], [74, 2], [78, 2], [81, 2], [86, 2], [85, 6], [-1, 2]];
const THRONE = [[5, 2], [6, 1], [7, 1], [8, 3], [7, 1], [6, 2], [5, 2], [4, 4], [3, 2], [4, 1], [5, 1], [7, 3], [6, 1], [5, 4], [-1, 2], [5, 2], [7, 2], [8, 2], [9, 2], [10, 3], [9, 1], [8, 2], [7, 2], [5, 6], [-1, 2]];
let track = null, timer = null;
export function playMusic(name) {
  if (!ctx) return; if (track && track.name === name) return;
  if (track) track.stop = true;
  const tr = { name, stop: false, t: ctx.currentTime + 0.2, i: 0, beat: 0 }; track = tr;
  const bpm = name === 'hero' ? 104 : name === 'fight' ? 132 : name === 'awaken' ? 100 : name === 'throne' ? 58 : 66, spb = 60 / bpm;
  const step = () => {
    if (tr.stop || !ctx) return;
    while (tr.t < ctx.currentTime + 0.6) {
      if (name === 'village') {
        const [n, beats] = VILLAGE[tr.i % VILLAGE.length]; tr.i++;
        if (n >= 0) flute(YO[n], tr.t, beats * spb * 0.95, 0.075);
        if (tr.i % 9 === 1) pad([50, 57, 62], tr.t, 6, 0.008);
        for (let b = 0; b < beats; b++) if ((tr.beat + b) % 2 === 0) koto(YO[[0, 2, 1, 3][((tr.beat + b) / 2) % 4 | 0]] - 12, tr.t + b * spb, 0.045, rnd(-0.5, 0.5));
        tr.beat += beats; tr.t += beats * spb;
      } else if (name === 'fight') {
        const b = tr.beat % 8;
        taiko(tr.t, b === 0 ? 0.55 : 0.35); if (b === 3 || b === 6) taiko(tr.t + spb / 2, 0.25, false);
        if (b % 2 === 1) taiko(tr.t, 0.18, false);
        if (b === 0) pad([50, 51, 57], tr.t, spb * 8, 0.014);
        if (b === 0 && tr.beat % 16 === 8) flute(YO[7] + 1, tr.t, spb * 3, 0.07);
        if (b === 4 && tr.beat % 16 === 12) flute(YO[6], tr.t, spb * 2, 0.06);
        tr.beat++; tr.t += spb;
      } else if (name === 'throne') {
        // the throne theme: slow koto ripples, a long flute song and a warm chord
        const [n, beats] = THRONE[tr.i % THRONE.length]; tr.i++;
        if (n >= 0) flute(YO[n], tr.t, beats * spb * 0.97, 0.085);
        for (let b = 0; b < beats; b++) {
          const bb = tr.beat + b, ch = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]][(bb / 4 | 0) % 4];
          if (bb % 4 === 0) { pad(ch, tr.t + b * spb, spb * 4.2, 0.012); if (bb % 8 === 0) taiko(tr.t + b * spb, 0.18); }
          [0, 1, 2, 3].forEach(k => koto(ch[k] + 12, tr.t + b * spb + k * spb / 4, 0.03, (k - 1.5) * 0.4));
        }
        tr.beat += beats; tr.t += beats * spb;
      } else if (name === 'awaken') {
        // the Golden Lotus: a bright heroic march, separate from the battle drums
        const b = tr.beat;
        if (b === 0) { swell(tr.t, 1.4); taiko(tr.t, 0.9); taiko(tr.t + spb * 0.5, 0.7); tr.mt = tr.t + spb * 2; }
        const ch = [[50, 57, 62, 66], [45, 52, 57, 61], [47, 54, 59, 62], [43, 50, 55, 59]][(b / 4 | 0) % 4];
        if (b % 4 === 0) { pad(ch, tr.t, spb * 4.1, 0.02); choir(ch.map(m => m + 12), tr.t, spb * 4, 0.013); }
        const p = b % 8; if ([0, 3, 4, 6].includes(p)) taiko(tr.t, p === 0 ? 0.65 : 0.42); taiko(tr.t + spb / 2, 0.13, false); if (p === 7) { taiko(tr.t + spb / 4, 0.2, false); taiko(tr.t + spb * 3 / 4, 0.25, false); }
        koto(ch[0] - 12 + (b % 2 ? 7 : 0), tr.t, 0.05);
        if (b % 16 === 15) swell(tr.t + spb, spb);
        while (tr.mt !== undefined && tr.mt < tr.t + spb) { const [m, len] = LOTUS[tr.i++ % LOTUS.length]; if (m > 0) { flute(m, tr.mt, len * spb * 0.95, 0.13); flute(m - 12, tr.mt, len * spb * 0.95, 0.04, false); } tr.mt += len * spb; }
        tr.beat++; tr.t += spb;
      } else if (name === 'hero') {
        const [n, beats] = HERO[tr.i % HERO.length]; tr.i++;
        if (n >= 0) flute(YO[n], tr.t, beats * spb * 0.95, 0.11);
        for (let b = 0; b < beats; b++) { const bb = tr.beat + b; if (bb % 4 === 0) { taiko(tr.t + b * spb, 0.5); pad([[50, 57, 62, 66], [55, 59, 62, 67], [57, 61, 64, 69], [52, 59, 62, 67]][(bb / 4 | 0) % 4], tr.t + b * spb, spb * 4, 0.016); } if (bb % 2 === 1) taiko(tr.t + b * spb, 0.2, false); koto(YO[(bb * 3) % 6], tr.t + b * spb, 0.035, rnd(-0.6, 0.6)); }
        tr.beat += beats; tr.t += beats * spb;
      }
    }
    setTimeout(step, 150);
  };
  step();
}
export function musicVolume(v) { if (musicGain) musicGain.gain.setTargetAtTime(v, ctx.currentTime, 0.3); }

// ---------- ambience ----------
function ambience() {
  const n = noise(), f = ctx.createBiquadFilter(), e = g(0.035); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6;
  const l = ctx.createOscillator(), lg = g(250); l.frequency.value = 0.07; l.connect(lg); lg.connect(f.frequency); l.start();
  n.connect(f); f.connect(e); e.connect(master); n.start();
  const bird = () => { if (!ctx) return; const t = ctx.currentTime, base = rnd(2600, 4200);
    for (let k = 0; k < (Math.random() * 3 | 0) + 2; k++) { const o = ctx.createOscillator(), e2 = g(0), tt = t + k * 0.13; o.frequency.setValueAtTime(base, tt); o.frequency.exponentialRampToValueAtTime(base * rnd(1.2, 1.5), tt + 0.08); e2.gain.setValueAtTime(0.0001, tt); e2.gain.exponentialRampToValueAtTime(0.02, tt + 0.02); e2.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1); o.connect(e2); pan(e2, rnd(-0.8, 0.8), sfx); o.start(tt); o.stop(tt + 0.12); }
    setTimeout(bird, rnd(3000, 9000)); };
  setTimeout(bird, 2000);
}

// ---------- effects ----------
export function sfxPlay(name, vol = 1) { if (typeof window !== 'undefined' && window.__SFXLOG__) window.__SFXLOG__(name, arguments[1]);
  if (!ctx) return; const t = ctx.currentTime;
  const nz = (dur, type, freq, v, to) => { const n = noise(), f = ctx.createBiquadFilter(), e = g(0); f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); n.connect(f); f.connect(e); e.connect(sfx); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v * vol, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.start(t, Math.random()); n.stop(t + dur + 0.05); };
  const tone = (f0, f1, dur, v, type = 'sine') => { const o = ctx.createOscillator(), e = g(0); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v * vol, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e); e.connect(sfx); o.start(t); o.stop(t + dur + 0.05); };
  switch (name) {
    case 'step': nz(0.09, 'lowpass', 900, 0.08); break;
    case 'swoosh': nz(0.25, 'bandpass', 500, 0.25, 3000); break;
    case 'hit': nz(0.18, 'lowpass', 2500, 0.5, 300); tone(180, 60, 0.2, 0.5); break;
    case 'bighit': nz(0.4, 'lowpass', 3000, 0.7, 150); tone(140, 40, 0.45, 0.7); break;
    case 'hurt': tone(300, 120, 0.25, 0.25, 'square'); nz(0.2, 'lowpass', 1200, 0.3); break;
    case 'dash': nz(0.3, 'highpass', 1500, 0.2, 6000); break;
    case 'land': tone(90, 35, 0.6, 0.8); nz(0.5, 'lowpass', 600, 0.5, 80); break;
    case 'warn': tone(900, 1300, 0.15, 0.12, 'triangle'); break;
    case 'awaken': nz(1.4, 'bandpass', 300, 0.5, 4000); tone(80, 160, 1.2, 0.5, 'sawtooth'); [62, 69, 74, 78, 81].forEach((m, i) => setTimeout(() => sfxPlay('note' + m), 120 + i * 90)); break;
    case 'heart': tone(70, 40, 0.25, 0.8); setTimeout(() => sfxPlay('heart2'), 220); break;
    case 'heart2': tone(60, 38, 0.3, 0.6); break;
    case 'clang': tone(1400, 1350, 0.25, 0.25, 'square'); tone(2100, 2000, 0.2, 0.15); nz(0.1, 'highpass', 3000, 0.3); break;
    case 'gong': [1, 2.4, 3.9, 5.2].forEach((k, i) => tone(110 * k, 105 * k, 3 / (i + 1), 0.25 / (i + 1))); break;
    case 'chime': [88, 93, 95, 100].forEach((m, i) => setTimeout(() => sfxPlay('note' + m), i * 110)); break;
    default: if (name.startsWith('note')) tone(hz(+name.slice(4)), hz(+name.slice(4)) * 0.999, 1.2, 0.12);
  }
}
export function suspend(on) { if (ctx) on ? ctx.suspend() : ctx.resume().catch(() => { }); }

// ---------- recorded voices ----------
const clips = new Map();
export function loadClip(url) {
  if (!ctx) return Promise.resolve(null);
  if (clips.has(url)) return clips.get(url);
  const p = fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(b => b ? new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)) : null).catch(() => null);
  clips.set(url, p); return p;
}
let clipSrc = null;
export function stopClip() { if (clipSrc) { try { clipSrc.onended = null; clipSrc.stop(); } catch (e) { } clipSrc = null; if (musicGain) musicGain.gain.setTargetAtTime(0.8, ctx.currentTime, 0.4); } }
export function playClip(buf, onEnd, duck = 0.22) {
  stopClip(); if (!ctx || !buf) { onEnd && onEnd(); return; }
  if (ctx.state !== 'running') ctx.resume().catch(() => { });
  const s = ctx.createBufferSource(), g0 = ctx.createGain(); g0.gain.value = 1.2; s.buffer = buf; s.connect(g0); g0.connect(master);
  if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 512; levelBuf = new Float32Array(analyser.fftSize); }
  g0.connect(analyser);
  if (musicGain) musicGain.gain.setTargetAtTime(duck, ctx.currentTime, 0.12);
  s.onended = () => { if (clipSrc === s) { clipSrc = null; if (musicGain) musicGain.gain.setTargetAtTime(0.8, ctx.currentTime, 0.5); onEnd && onEnd(); } };
  clipSrc = s; s.start();
}
export const soundReady = () => !!ctx;
let analyser = null, levelBuf = null;
// how loud the voice is right now, 0..1, so the speaker's mouth can move with it
export function clipLevel() { if (!analyser || !clipSrc) return 0; analyser.getFloatTimeDomainData(levelBuf); let s = 0; for (let i = 0; i < levelBuf.length; i++) s += levelBuf[i] * levelBuf[i]; return Math.min(1, Math.sqrt(s / levelBuf.length) * 5); }
// short battle shouts that play over the fight without ducking the music
export function playShout(url, vol = 0.9) { loadClip(url).then(buf => { if (!buf || !ctx) return; const s = ctx.createBufferSource(), e = g(vol); s.buffer = buf; s.connect(e); e.connect(master); s.start(); }); }
