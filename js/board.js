// O tabuleiro: onde fica cada casa e como ela é pintada.
import * as T from './vendor/three.js';
import { TILES, ICONS, COLORS, EST_RENT } from './data.js';
import { groupOf, hasSet, rentAt } from './engine.js';

export const H = 6.1, DEEP = 1.6, SIZE = H * 2, LEN = DEEP + 9, INNER = SIZE - 2 * DEEP;
const Q = Math.PI / 2;

// Centro da casa i. "out" anda pra fora do tabuleiro, "along" anda no sentido do jogo.
export function spot(i, out = 0, along = 0) {
  const side = Math.floor(i / 10), k = i % 10;
  let x = -(H - DEEP / 2) - out, z = H - (k ? DEEP + k - 0.5 : DEEP / 2) - along;
  for (let s = 0; s < side; s++) [x, z] = [-z, x];
  return { x, z, side };
}
export const heading = (i) => Q - Math.floor(i / 10) * Q; // pra onde olha uma peça que anda pra frente
export const outward = (i) => -(Math.floor(i / 10) + 1) * Q; // giro de um objeto que olha pra fora do tabuleiro
export function tileAt(x, z) {
  const far = Math.max(Math.abs(x), Math.abs(z)); if (far > H || far < H - DEEP) return -1;
  for (let s = 0; s < 4; s++) {
    // desfaz os giros até a casa cair no lado esquerdo, onde a conta é direta
    let a = x, b = z; for (let n = 0; n < s; n++) [a, b] = [b, -a];
    if (a > -(H - DEEP)) continue;
    const u = H - b; if (u < 0 || u >= LEN) continue;
    return s * 10 + (u < DEEP ? 0 : Math.min(9, 1 + Math.floor(u - DEEP)));
  }
  return -1;
}
// como a casa i aparece pra quem olha do lado q: 0 perto, 1 esquerda, 2 longe, 3 direita
const turnOf = (i, q) => (Math.floor(i / 10) + 1 + q) % 4;

/* ---------- pintura ---------- */
export function paint(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = opt.aniso || 4; t.userData = { x, w, h };
  if (opt.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(opt.repeat, opt.repeat); }
  return t;
}
export const mix = (a, b, t) => `#${new T.Color(a).lerp(new T.Color(b), t).getHexString()}`;
export const SLAB = { w: 400, f: 'Slab, Georgia, serif' }, SANS = { w: 700, f: 'Barlow, "Arial Narrow", sans-serif' };
function fit(x, text, max, size, font) { let s = size; x.font = `${font.w} ${s}px ${font.f}`; const w = x.measureText(text).width; if (w > max) { s = (s * max) / w; x.font = `${font.w} ${s}px ${font.f}`; } return s; }

export async function loadArt() {
  const art = {};
  await Promise.all(Object.entries(ICONS).map(async ([k, s]) => {
    const im = new Image(); im.src = `data:image/svg+xml,${encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" '))}`;
    try { await im.decode(); art[k] = im; } catch { /* segue sem o desenho */ }
  }).concat(TILES.filter((t) => t.foto).map(async (t) => { const im = new Image(); im.src = t.foto; try { await im.decode(); art[t.foto] = im; } catch { console.warn('Não achei a imagem', t.foto); } })));
  return art;
}

const PALE = new Set(['janduis', 'parati', 'centro', 'alto', 'fruta']); // cores claras pedem letra escura
const INK = '#20120a';
const linesOf = (t) => { const w = (t.short || t.name).toUpperCase().replace('SÃO', 'S.').split(' '); return w.length > 2 ? [w.slice(0, 2).join(' '), w[2]] : w; };
// medidas do conteúdo da casa, já em pé pra quem olha. Tudo em unidades do tabuleiro.
function plan(i, q) {
  const turn = turnOf(i, q), wide = turn % 2 === 1, d = turn === 2 ? -1 : 1, side = turn === 1 ? 1 : -1;
  return { wide, w: wide ? DEEP : 1, h: wide ? 1 : DEEP, ix: wide ? side * 0.5 : 0, iy: wide ? 0 : -d * 0.46, tx: wide ? -side * 0.29 : 0, ny: wide ? -0.17 : d * 0.14, py: wide ? 0.27 : d * 0.585 };
}

function paintTile(x, u, t, i, q, art) {
  const corner = i % 10 === 0, icon = (cx, cy, z, im = art[t.icon]) => { if (im) x.drawImage(im, (cx - z / 2) * u, (cy - z / 2) * u, z * u, z * u); };
  const text = (s, cx, cy, max, size, font, fill, line) => { const z = fit(x, s, max * u, size * u, font); if (line) { x.strokeStyle = line; x.lineWidth = z * 0.2; x.strokeText(s, cx * u, cy * u); } x.fillStyle = fill; x.fillText(s, cx * u, cy * u); return z / u; };
  if (corner) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1.1 * u); g.addColorStop(0, '#fff6cf'); g.addColorStop(1, '#ffcb4d'); x.fillStyle = g; x.fillRect(-u, -u, 2 * u, 2 * u);
    icon(0, -0.16, 1.02); text(t.name === 'Rede na Sombra' ? 'REDE' : t.name.toUpperCase(), 0, 0.54, 1.4, 0.33, SLAB, INK); return;
  }
  const p = plan(i, q), base = t.color || (t.type === 'tax' ? '#39405a' : '#5a2a8c'), pale = PALE.has(t.group), ink = pale ? INK : '#ffffff', line = pale ? null : 'rgba(20,8,20,.45)';
  const g = x.createLinearGradient(0, (-p.h / 2) * u, 0, (p.h / 2) * u); g.addColorStop(0, mix(base, '#ffffff', 0.07)); g.addColorStop(1, mix(base, '#000000', 0.07));
  x.fillStyle = g; x.fillRect(-u, -u, 2 * u, 2 * u);
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(p.ix * u, p.iy * u, 0.29 * u, 0, 7); x.fill();
  const ph = art[t.foto];
  if (ph) { const m = Math.min(ph.width, ph.height); x.save(); x.beginPath(); x.arc(p.ix * u, p.iy * u, 0.275 * u, 0, 7); x.clip(); x.drawImage(ph, (ph.width - m) / 2, (ph.height - m) / 2, m, m, (p.ix - 0.275) * u, (p.iy - 0.275) * u, 0.55 * u, 0.55 * u); x.restore(); } else icon(p.ix, p.iy, 0.42);
  if (t.type === 'est') { x.fillStyle = INK; x.beginPath(); x.roundRect((p.ix - 0.24) * u, (p.iy + 0.16) * u, 0.48 * u, 0.17 * u, 0.085 * u); x.fill(); text(t.group.toUpperCase(), p.ix, p.iy + 0.25, 0.4, 0.15, SANS, '#ffe14d'); }
  const money = t.price || t.amount, lines = linesOf(t), one = lines.length < 2;
  const size = Math.min(...lines.map((l) => fit(x, l, 0.87 * u, (p.wide && one ? 0.35 : 0.27) * u, SANS) / u)), ny = money ? p.ny : p.wide ? 0 : p.ny + (p.ny > 0 ? 0.2 : -0.2);
  lines.forEach((l, n) => text(l, p.tx, ny + (n - (lines.length - 1) / 2) * size * 0.94, 2, size, SANS, ink, line));
}
// Os quatro lados num quadro só. Cada casa é girada pra ficar em pé pra quem olha do lado q.
export function paintRing(x, u, q, art) {
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, LEN * u, 4 * DEEP * u); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  TILES.forEach((t, i) => {
    const side = Math.floor(i / 10), k = i % 10, w = k ? 1 : DEEP, e = 0.026;
    x.save(); x.translate((LEN - (k ? DEEP + k - 0.5 : DEEP / 2)) * u, (side + 0.5) * DEEP * u);
    x.beginPath(); x.roundRect((-w / 2 + e) * u, (-DEEP / 2 + e) * u, (w - 2 * e) * u, (DEEP - 2 * e) * u, 0.05 * u); x.clip();
    x.rotate(-(q + side + 1) * Q); paintTile(x, u, t, i, q, art); x.restore();
  });
}
export function paintCenter(x, S, q) {
  const u = S / INNER, c = S / 2; x.setTransform(1, 0, 0, 1, 0, 0);
  const g = x.createRadialGradient(c, c, 0, c, c, S * 0.72); g.addColorStop(0, '#20cf8a'); g.addColorStop(1, '#078a57'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.save(); x.translate(c, c); for (let i = 0; i < 24; i++) { x.rotate((Math.PI * 2) / 24); x.fillStyle = 'rgba(255,255,190,.075)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(S, -S * 0.065); x.lineTo(S, S * 0.065); x.fill(); } x.restore();
  // canteiro das casinhas, em volta
  x.strokeStyle = 'rgba(0,60,38,.30)'; x.lineWidth = 0.42 * u; x.strokeRect(0.21 * u, 0.21 * u, S - 0.42 * u, S - 0.42 * u);
  x.strokeStyle = '#ffd34d'; x.lineWidth = 0.035 * u; x.strokeRect(0.46 * u, 0.46 * u, S - 0.92 * u, S - 0.92 * u);
  x.save(); x.translate(c, c); x.rotate(-q * Q); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const d of [-1, 1]) for (let i = 0; i < 12; i++) {
    const a = Q + d * (0.42 + i * 0.2); x.save(); x.translate(Math.cos(a) * u * 2.95, Math.sin(a) * u * 2.95); x.rotate(a + d * 1.05); x.fillStyle = i % 2 ? '#ffc928' : '#ffe98a';
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(u * 0.36, -u * 0.17, u * 0.78, 0); x.quadraticCurveTo(u * 0.36, u * 0.17, 0, 0); x.fill(); x.restore();
  }
  const word = (t, y, max, size, fill) => { const z = fit(x, t, max * u, size * u, SLAB); x.strokeStyle = '#06462f'; x.lineWidth = u * 0.17; x.strokeText(t, 0, y * u); x.fillStyle = fill; x.fillText(t, 0, y * u); return z; };
  word('IFRN', -0.72, 4.5, 1.9, '#ffffff'); word('BROTHERS', 0.66, 4.5, 1.08, '#ffd21f'); x.restore();
}

/* ---------- geometria ---------- */
function quads(list) {
  const p = new Float32Array(list.length * 12), t = new Float32Array(list.length * 8), ix = [];
  list.forEach((q, n) => { q.p.forEach(([x, y, z], k) => p.set([x, y, z], n * 12 + k * 3)); q.t.forEach((v, k) => t.set(v, n * 8 + k * 2)); const o = n * 4; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('uv', new T.BufferAttribute(t, 2)); g.setIndex(ix); return g;
}
export function ringGeometry() {
  const at = (s, u, out) => { let x = -(H - DEEP / 2) - out, z = H - u; for (let k = 0; k < s; k++) [x, z] = [-z, x]; return [x, 0, z]; };
  // ordem: cima-esquerda, cima-direita, baixo-esquerda, baixo-direita da pintura
  return quads([0, 1, 2, 3].map((s) => ({ p: [at(s, LEN, -DEEP / 2), at(s, 0, -DEEP / 2), at(s, LEN, DEEP / 2), at(s, 0, DEEP / 2)], t: [[0, 1 - s / 4], [1, 1 - s / 4], [0, 1 - (s + 1) / 4], [1, 1 - (s + 1) / 4]] })));
}

/* ---------- plaquinhas: preço enquanto está à venda, aluguel quando tem dono ---------- */
const COLS = 6, CW = 176, CH = 92, TW = 0.56, TH = TW * (CH / CW);
export class Tags {
  constructor(aniso) {
    this.ids = TILES.map((t, i) => i).filter((i) => TILES[i].price || TILES[i].amount); this.seen = [];
    this.tex = paint(COLS * CW, Math.ceil(this.ids.length / COLS) * CH, () => {}, { aniso }); this.mat = new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false });
    this.mesh = new T.Mesh(new T.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.face(0);
  }
  face(q) {
    const { w, h } = this.tex.userData, c = [1, 0, -1, 0][q % 4], s = [0, -1, 0, 1][q % 4];
    this.mesh.geometry.dispose();
    this.mesh.geometry = quads(this.ids.map((i, n) => {
      const o = spot(i), p = plan(i, q), a = (n % COLS) * CW, b = Math.floor(n / COLS) * CH, l = a / w, r = (a + CW) / w, t = 1 - b / h, m = 1 - (b + CH) / h;
      const at = (dx, dy) => { const X = p.tx + dx * TW / 2, Y = p.py + dy * TH / 2; return [o.x + X * c - Y * s, 0.004, o.z + X * s + Y * c]; };
      return { p: [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)], t: [[l, t], [r, t], [l, m], [r, m]] };
    }));
  }
  // devolve true se algo mudou
  update(own, tokOf) {
    const { x } = this.tex.userData; let dirty = false;
    this.ids.forEach((i, n) => {
      const t = TILES[i], o = own[i];
      const label = t.amount ? `−${t.amount}` : !o ? String(t.price) : o.pawn ? 'PENHOR' : t.type === 'est' ? `× ${EST_RENT[t.group][groupOf(i).filter((j) => own[j]?.o === o.o).length - 1]}` : String(rentAt(i, o.lv, hasSet({ own }, i)));
      const back = o ? (o.pawn ? '#2b2527' : COLORS[tokOf(o.o)]) : '#fff3c2', key = label + back; if (this.seen[n] === key) return; this.seen[n] = key; dirty = true;
      const a = (n % COLS) * CW, b = Math.floor(n / COLS) * CH; x.clearRect(a, b, CW, CH); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      const z = fit(x, label, CW - 34, o?.pawn ? 40 : 64, SLAB), tw = Math.max(92, x.measureText(label).width + 34);
      x.fillStyle = back; x.beginPath(); x.roundRect(a + (CW - tw) / 2, b + 8, tw, CH - 16, 18); x.fill();
      if (o && !o.pawn) { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5; x.stroke(); x.strokeStyle = 'rgba(15,6,10,.55)'; x.lineWidth = z * 0.2; x.strokeText(label, a + CW / 2, b + CH / 2 + 3); }
      x.fillStyle = o ? (o.pawn ? '#b8aca2' : '#fff') : INK; x.fillText(label, a + CW / 2, b + CH / 2 + 3);
    });
    if (dirty) this.tex.needsUpdate = true; return dirty;
  }
}
