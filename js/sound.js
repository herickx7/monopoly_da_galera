// Todos os sons são feitos na hora pelo navegador. Não tem arquivo nenhum pra baixar.
import { store } from './state.js';

let ac = null, out = null, hiss = null, off = store.get('ib-mudo') === '1';
export const muted = () => off;
export const setMuted = (v) => { off = v; store.set('ib-mudo', v ? '1' : ''); if (v) ac?.suspend(); else wakeUp(); };
function wakeUp() {
  if (off) return null;
  try {
    if (!ac) {
      ac = new AudioContext(); const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = 1.8; out.connect(c).connect(ac.destination);
      hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume(); return ac;
  } catch { return null; }
}
// o navegador só libera som depois do primeiro toque
for (const e of ['pointerdown', 'keydown']) addEventListener(e, wakeUp, { once: true, capture: true });

const rnd = (a, b) => a + Math.random() * (b - a), note = (n) => 440 * 2 ** ((n - 69) / 12);
function fade(t, vol, len, attack = 0.004) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(out); return g; }
// nota simples; "to" faz a nota escorregar
function tone(f, len = 0.1, { type = 'triangle', vol = 0.1, at = 0, to = 0, attack } = {}) {
  if (!wakeUp()) return; const t = ac.currentTime + at, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(fade(t, vol, len, attack)); o.start(t); o.stop(t + len + 0.02);
}
// chiado filtrado: batidas, sopros e fritura
function noise(len, { f = 1000, to = 0, q = 0.8, vol = 0.1, at = 0, type = 'bandpass', attack } = {}) {
  if (!wakeUp()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = hiss; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len); s.connect(b).connect(fade(t, vol, len, attack)); s.start(t, rnd(0, 0.8)); s.stop(t + len + 0.02);
}
const tune = (list, step, len, o = {}) => list.forEach((n, i) => n && tone(note(n), len, { ...o, at: (o.at || 0) + i * step }));

let rattling = 0;
export const sfx = {
  tick: () => tone(1250, 0.03, { type: 'sine', vol: 0.09 }),
  // dado quicando: p é a força da batida, de 0 a 1
  tock: (p = 1) => { noise(0.045, { f: rnd(1300, 2300), q: 1.4, vol: 0.08 + p * 0.6 }); tone(rnd(170, 250), 0.07, { type: 'sine', to: 90, vol: 0.08 + p * 0.42 }); },
  rattle: (on) => { clearInterval(rattling); rattling = 0; if (on) rattling = setInterval(() => noise(0.03, { f: rnd(1800, 3400), q: 2, vol: rnd(0.12, 0.3) }), 62); },
  step: (k = 0) => { tone(note(57 + [0, 2, 4, 7, 9][k % 5] + 12 * Math.floor((k % 10) / 5)), 0.11, { vol: 0.15 }); noise(0.03, { f: 2600, vol: 0.12 }); },
  land: () => { tone(150, 0.14, { type: 'sine', to: 70, vol: 0.36 }); noise(0.06, { f: 700, vol: 0.2 }); },
  coin: (k = 0) => { const n = 88 + (k % 6); tone(note(n), 0.07, { type: 'square', vol: 0.034 }); tone(note(n + 5), 0.24, { vol: 0.075, at: 0.045 }); },
  flip: () => noise(0.26, { f: 900, to: 3800, q: 0.7, vol: 0.26, attack: 0.05 }),
  good: () => tune([72, 76, 79, 84], 0.06, 0.18, { vol: 0.09 }),
  bad: () => tune([64, 60, 55], 0.11, 0.2, { type: 'sawtooth', vol: 0.06 }),
  buy: () => { noise(0.05, { f: 320, q: 1, vol: 0.3 }); tone(120, 0.1, { type: 'sine', to: 60, vol: 0.26 }); tune([67, 72, 76, 79], 0.065, 0.24, { vol: 0.085, at: 0.09 }); },
  build: (big) => { noise(0.06, { f: big ? 420 : 900, vol: 0.5 }); tone(big ? 95 : 160, big ? 0.26 : 0.13, { type: 'sine', to: big ? 45 : 85, vol: big ? 0.6 : 0.42 }); },
  undo: () => tone(420, 0.18, { to: 210, vol: 0.18 }),
  set: () => { tune([60, 64, 67, 72, 76, 79, 84], 0.075, 0.34, { vol: 0.085 }); tune([48, 0, 55, 0, 60], 0.12, 0.42, { type: 'sine', vol: 0.12 }); },
  lap: () => tune([76, 79, 83, 88], 0.07, 0.2, { vol: 0.07 }),
  deal: () => { tune([67, 71, 74, 79], 0.08, 0.26, { vol: 0.08 }); noise(0.05, { f: 1600, vol: 0.12, at: 0.3 }); },
  mud: () => { noise(0.34, { f: 520, to: 130, q: 1.4, vol: 0.34 }); tone(190, 0.32, { type: 'sine', to: 60, vol: 0.2 }); },
  free: () => { noise(0.16, { f: 300, to: 1500, vol: 0.34 }); tone(220, 0.2, { to: 620, vol: 0.2 }); },
  leap: () => { noise(0.5, { f: 500, to: 2400, q: 0.6, vol: 0.08, attack: 0.14 }); tone(300, 0.7, { type: 'sine', to: 110, vol: 0.09 }); },
  motor: () => { for (let i = 0; i < 9; i++) tone(74 + i * 9, 0.1, { type: 'sawtooth', vol: 0.05, at: i * 0.075, to: 96 + i * 9 }); },
  turn: () => { tune([72, 79, 84], 0.095, 0.34, { vol: 0.12 }); tune([60, 67, 72], 0.095, 0.34, { type: 'sine', vol: 0.09 }); },
  pass: () => tone(520, 0.12, { type: 'sine', vol: 0.09 }),
  late: () => tone(980, 0.06, { type: 'square', vol: 0.06 }),
  debt: () => tune([58, 57, 56, 55], 0.13, 0.2, { type: 'sawtooth', vol: 0.045 }),
  bust: () => { tune([55, 54, 53, 48], 0.24, 0.38, { type: 'sawtooth', vol: 0.055 }); noise(0.5, { f: 260, to: 70, vol: 0.28, at: 0.72 }); },
  offer: () => tune([76, 72, 76], 0.1, 0.2, { type: 'sine', vol: 0.12 }),
  win: () => { tune([60, 64, 67, 72, 67, 72, 76, 79, 76, 79, 84], 0.12, 0.38, { vol: 0.11 }); tune([48, 0, 0, 55, 0, 0, 52, 0, 60], 0.13, 0.5, { type: 'sine', vol: 0.15 }); for (let i = 0; i < 5; i++) noise(0.3, { f: rnd(1400, 3400), vol: 0.05, at: 0.3 + i * 0.27 }); },
  // cenas
  bell: () => [659, 1318, 1975, 2637].forEach((f, i) => tone(f, 1.1 - i * 0.2, { type: 'sine', vol: 0.1 / (i + 1) })),
  whoosh: () => noise(0.36, { f: 400, to: 2600, q: 0.7, vol: 0.32, attack: 0.09 }),
  toss: () => { sfx.whoosh(); tone(260, 0.42, { to: 900, vol: 0.09 }); },
  thud: () => { tone(120, 0.24, { type: 'sine', to: 45, vol: 0.7 }); noise(0.1, { f: 300, vol: 0.5 }); },
  ring: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 1175 : 988, 0.065, { type: 'square', vol: 0.045, at: i * 0.07 }); },
  cheer: () => tune([67, 71, 74, 79, 83], 0.065, 0.24, { vol: 0.09 }),
  love: () => tune([72, 76, 79, 76, 81, 79], 0.15, 0.4, { type: 'sine', vol: 0.085 }),
  hop: () => tone(240, 0.14, { to: 520, vol: 0.22 }),
  squeeze: () => { tone(520, 0.13, { type: 'sine', to: 980, vol: 0.07 }); tone(980, 0.16, { type: 'sine', to: 560, vol: 0.06, at: 0.13 }); },
  sun: () => { tone(420, 0.6, { to: 1500, vol: 0.06, attack: 0.1 }); tune([79, 83, 86], 0.08, 0.36, { vol: 0.05, at: 0.42 }); },
  sizzle: () => noise(0.7, { f: 5200, q: 0.6, vol: 0.11, attack: 0.12 }),
  show: () => { for (let i = 0; i < 13; i++) { tone(130, 0.13, { type: 'sine', to: 42, vol: 0.26, at: i * 0.236 }); noise(0.03, { f: 8000, vol: 0.05, at: i * 0.236 + 0.118 }); tone(note([40, 40, 43, 45][i % 4]), 0.12, { type: 'sawtooth', vol: 0.035, at: i * 0.236 + 0.118 }); } },
  click: () => { noise(0.025, { f: 3600, vol: 0.42 }); noise(0.035, { f: 2100, vol: 0.3, at: 0.06 }); },
  boing: () => { tone(150, 0.12, { to: 420, vol: 0.13 }); for (let i = 0; i < 5; i++) tone(420 - i * 36, 0.09, { to: 250 - i * 20, vol: 0.1 - i * 0.016, at: 0.12 + i * 0.09 }); },
  laugh: () => tune([64, 63, 61, 59, 57], 0.115, 0.12, { type: 'square', vol: 0.06 }),
  stretch: () => { for (let i = 0; i < 9; i++) tone(170 + i * 24, 0.055, { type: 'sawtooth', vol: 0.06, at: i * 0.058 }); },
  twang: () => { tone(110, 0.34, { type: 'sawtooth', to: 760, vol: 0.16 }); sfx.whoosh(); },
};
