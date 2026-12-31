// A mesa em 3D: tabuleiro, luz, câmera e animações. Não conhece as regras, só desenha o que a interface manda.
import * as THREE from './vendor/three.js';
import { OrbitControls, RoomEnvironment } from './vendor/three.js';
import { plainSkin } from './skin.js';
import { TILES, ICONS, COLORS, MAX_LV } from './data.js';
import { mat, add, bake, makeToken, makeSeated, makeSkinToken, makeHouse, makeSobrado, makeDie, NORMAL, makeStool, makeLamp, makeCoffee, cactus } from './models.js';

const H = 6.1, DEEP = 1.6, SIZE = H * 2, Q = Math.PI / 2;
const small = Math.min(innerWidth, innerHeight) < 600;

// Centro da casa i. "out" anda pra fora do tabuleiro, "along" anda no sentido do jogo.
function spot(i, out = 0, along = 0) {
  const side = Math.floor(i / 10), k = i % 10;
  let x = -(H - DEEP / 2) - out, z = H - (k ? DEEP + k - 0.5 : DEEP / 2) - along;
  for (let s = 0; s < side; s++) [x, z] = [-z, x];
  return { x, z, side };
}
function tileAt(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > H || Math.max(Math.abs(x), Math.abs(z)) < H - DEEP) return -1;
  let best = -1, d = 9;
  TILES.forEach((_, i) => { const p = spot(i), w = i % 10 ? 0.5 : 0.8, flat = p.side % 2; const dx = Math.abs(x - p.x) / (i % 10 && flat ? w : 0.8), dz = Math.abs(z - p.z) / (i % 10 && !flat ? w : 0.8), m = Math.max(dx, dz); if (m < d) { d = m; best = i; } });
  return best;
}

/* ---------- texturas pintadas em canvas ---------- */
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
const wood = (base, dark, planks) => canvas(1024, 1024, (x, w, h) => {
  const ph = h / planks;
  for (let p = 0; p < planks; p++) {
    x.fillStyle = mix(base, dark, rnd(0, 0.35)); x.fillRect(0, p * ph, w, ph);
    for (let i = 0; i < 70; i++) {
      const y = p * ph + rnd(2, ph - 2), a = rnd(1, 6), f = rnd(0.003, 0.012), o = rnd(0, 9);
      x.strokeStyle = dark; x.globalAlpha = rnd(0.05, 0.28); x.lineWidth = rnd(0.6, 2.4); x.beginPath();
      for (let u = 0; u <= w; u += 32) x.lineTo(u, Math.min((p + 1) * ph, Math.max(p * ph, y + Math.sin(u * f + o) * a)));
      x.stroke();
    }
    x.globalAlpha = 0.75; x.fillStyle = '#1a0d07'; x.fillRect(0, p * ph, w, 3); x.globalAlpha = 1;
  }
});
const floorTex = () => canvas(512, 512, (x) => {
  x.fillStyle = '#f3c79a'; x.fillRect(0, 0, 512, 512);
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = mix('#ec8450', '#f7a56c', Math.random()); x.beginPath(); x.roundRect(a * 128 + 4, b * 128 + 4, 120, 120, 8); x.fill(); }
}, 7);
const skyTex = () => canvas(2048, 1024, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h * 0.55); g.addColorStop(0, '#1687ee'); g.addColorStop(0.7, '#5cc4ff'); g.addColorStop(1, '#d4f3ff');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { const cx = rnd(0, w), cy = h * rnd(0.26, 0.46), s = rnd(14, 34); x.fillStyle = 'rgba(255,255,255,.93)'; for (let k = -3; k < 4; k++) { x.beginPath(); x.arc(cx + k * s * 0.8, cy - (3 - Math.abs(k)) * s * 0.18, s * (1 - Math.abs(k) * 0.18), 0, 7); x.fill(); } }
  for (const [y, c] of [[0.525, '#7fd08a'], [0.55, '#2fb457']]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let u = 0; u <= w; u += 8) x.lineTo(u, h * y - Math.sin((u / w) * Math.PI * 6 + y * 90) * 13 - Math.sin((u / w) * Math.PI * 22) * 5); x.lineTo(w, h); x.fill(); }
  for (let i = 0; i < 40; i++) {
    const px = rnd(0, w), s = rnd(34, 78), by = h * 0.57; x.strokeStyle = '#a8703a'; x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(px, by); x.lineTo(px + s * 0.04, by - s); x.stroke(); x.fillStyle = i % 2 ? '#0f9a48' : '#19ad55';
    for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; x.beginPath(); x.moveTo(px, by - s); x.lineTo(px + Math.cos(a - 0.14) * s * 0.36, by - s + Math.sin(a - 0.14) * s * 0.36); x.lineTo(px + Math.cos(a + 0.14) * s * 0.36, by - s + Math.sin(a + 0.14) * s * 0.36); x.fill(); }
  }
});

const loadIcons = async () => Object.fromEntries(await Promise.all(Object.entries(ICONS).map(async ([k, s]) => {
  const im = new Image(); im.src = `data:image/svg+xml,${encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" '))}`;
  try { await im.decode(); } catch { /* segue sem o ícone */ } return [k, im];
})));
const loadPhotos = (icons) => Promise.all(TILES.filter((t) => t.foto).map(async (t) => { const im = new Image(); im.src = t.foto; try { await im.decode(); icons[t.foto] = im; } catch { console.warn('Não achei a foto', t.foto); } }));
function fit(x, text, max, size, font) { do { x.font = `${font.w} ${size}px ${font.f}`; size -= 1; } while (x.measureText(text).width > max && size > 6); return size; }
const SLAB = { w: 400, f: 'Slab, Georgia, serif' }, SANS = { w: 700, f: 'Barlow, "Arial Narrow", sans-serif' };

// q = de que lado a câmera está (0 a 3). Os textos são pintados sempre em pé pra quem olha.
function paintBoard(x, S, icons, q) {
  const u = S / SIZE; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#000000'; x.fillRect(0, 0, S, S);
  // miolo
  const m = DEEP * u, n = S - 2 * m, c = S / 2, g = x.createRadialGradient(c, c, 0, c, c, n * 0.72);
  g.addColorStop(0, '#1fd18a'); g.addColorStop(1, '#07935c'); x.fillStyle = g; x.fillRect(m, m, n, n);
  x.save(); x.beginPath(); x.rect(m, m, n, n); x.clip(); x.translate(c, c);
  for (let i = 0; i < 48; i++) { x.rotate((Math.PI * 2) / 48); x.fillStyle = i % 2 ? 'rgba(255,240,150,.13)' : 'rgba(0,90,60,.10)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(n, -n * 0.065); x.lineTo(n, n * 0.065); x.fill(); }
  x.restore();
  x.strokeStyle = '#ffd34d'; x.lineWidth = u * 0.045; x.strokeRect(m + u * 0.22, m + u * 0.22, n - u * 0.44, n - u * 0.44); x.lineWidth = u * 0.015; x.strokeRect(m + u * 0.32, m + u * 0.32, n - u * 0.64, n - u * 0.64);
  // brasão: palmas de carnaúba
  x.save(); x.translate(c, c); x.rotate(-q * Q);
  for (const d of [-1, 1]) for (let i = 0; i < 13; i++) {
    const a = Math.PI / 2 + d * (0.35 + i * 0.19); x.save(); x.translate(Math.cos(a) * u * 3.05, Math.sin(a) * u * 3.05); x.rotate(a + d * 1.05);
    x.fillStyle = i % 2 ? '#ffc928' : '#fff0a8'; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(u * 0.36, -u * 0.17, u * 0.8, 0); x.quadraticCurveTo(u * 0.36, u * 0.17, 0, 0); x.fill(); x.restore();
  }
  x.fillStyle = '#ffffff'; x.strokeStyle = '#064a32'; x.lineJoin = 'round';
  const word = (t, y, max, size) => { fit(x, t, max * u, size * u, SLAB); x.lineWidth = u * 0.2; x.strokeText(t, 0, y * u); x.fillText(t, 0, y * u); };
  word('IFRN', -0.75, 4.6, 1.95); x.fillStyle = '#ffd21f'; word('BROTHERS', 0.65, 4.6, 1.1);
  x.restore();
  // casas: desenho do lado de dentro (onde ficam as casinhas e o peão), texto do lado de fora
  TILES.forEach((t, i) => {
    const p = spot(i), corner = i % 10 === 0, e = u * 0.028, turn = (p.side + 1 + q) % 4; // 0: perto, 1: esquerda, 2: longe, 3: direita
    const wide = !corner && turn % 2 === 1, w = (corner || wide ? DEEP : 1) * u, h = (corner || !wide ? DEEP : 1) * u;
    x.save(); x.translate((p.x + H) * u, (p.z + H) * u); x.rotate(-q * Q);
    const icon = (cx, cy, z) => { const im = icons[t.icon]; if (im.width) x.drawImage(im, (cx - z / 2) * u, (cy - z / 2) * u, z * u, z * u); };
    const text = (str, cx, cy, max, size, font, fill, line) => { fit(x, str, max * u, size * u, font); if (line) { x.strokeStyle = line; x.lineWidth = u * 0.045; x.strokeText(str, cx * u, cy * u); } x.fillStyle = fill; x.fillText(str, cx * u, cy * u); };
    const box = () => x.fillRect(-w / 2 + e, -h / 2 + e, w - 2 * e, h - 2 * e);
    if (corner) {
      const cg = x.createRadialGradient(0, 0, 0, 0, 0, w * 0.75); cg.addColorStop(0, '#fff2b8'); cg.addColorStop(1, '#ffc02e'); x.fillStyle = cg; box();
      x.strokeStyle = '#e0601c'; x.lineWidth = u * 0.03; x.strokeRect(-w / 2 + u * 0.07, -h / 2 + u * 0.07, w - u * 0.14, h - u * 0.14);
      icon(0, -0.17, 0.98); text(t.name === 'Rede na Sombra' ? 'REDE' : t.name.toUpperCase(), 0, 0.51, 1.36, 0.34, SLAB, '#23130a');
    } else {
      const base = t.color || (t.type === 'tax' ? '#3c4257' : '#5a2a8c');
      const light = ['janduis', 'parati', 'centro', 'alto', 'fruta'].includes(t.group), ink = light ? '#1d0f07' : '#ffffff', line = light ? null : 'rgba(20,8,20,.55)';
      const bg = x.createLinearGradient(0, -h / 2, 0, h / 2); bg.addColorStop(0, mix(base, '#ffffff', 0.1)); bg.addColorStop(1, mix(base, '#000000', 0.08)); x.fillStyle = bg; box();
      const words = (t.short || t.name).toUpperCase().replace('SÃO', 'S.').split(' '), lines = words.length > 2 ? [words.slice(0, 2).join(' '), words[2]] : words;
      const d = turn === 2 ? -1 : 1, side = turn === 1 ? 1 : -1, ix = wide ? side * 0.5 : 0, iy = wide ? 0 : -d * 0.45, tx = wide ? -side * 0.29 : 0;
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(ix * u, iy * u, 0.285 * u, 0, 7); x.fill(); x.strokeStyle = '#ffd34d'; x.lineWidth = u * 0.03; x.stroke();
      const ph = icons[t.foto];
      if (ph) { const m = Math.min(ph.width, ph.height); x.save(); x.beginPath(); x.arc(ix * u, iy * u, 0.27 * u, 0, 7); x.clip(); x.drawImage(ph, (ph.width - m) / 2, (ph.height - m) / 2, m, m, (ix - 0.27) * u, (iy - 0.27) * u, 0.54 * u, 0.54 * u); x.restore(); } else icon(ix, iy, 0.41);
      if (t.type === 'est') { // etiqueta do monopólio
        x.fillStyle = '#23130a'; x.beginPath(); x.roundRect((ix - 0.25) * u, (iy + 0.15) * u, 0.5 * u, 0.17 * u, 0.05 * u); x.fill(); text(t.group.toUpperCase(), ix, iy + 0.24, 0.44, 0.16, SANS, '#ffe14d');
      }
      const value = t.price || t.amount, ny = wide ? (value ? -0.17 : 0) : d * (value ? 0.13 : 0.3), py = wide ? 0.28 : d * 0.58;
      // as duas linhas usam o mesmo tamanho de letra
      const size = Math.min(...lines.map((l) => (fit(x, l, (wide ? 0.86 : 0.86) * u, (wide && lines.length < 2 ? 0.36 : 0.27) * u, SANS) + 1) / u));
      lines.forEach((l, n) => text(l, tx, ny + (n - (lines.length - 1) / 2) * size * 0.92, 2, size, SANS, ink, line));
      if (value) {
        const v = String(t.price || `-${t.amount}`); x.font = `400 ${u * 0.27}px ${SLAB.f}`; const tw = x.measureText(v).width + u * 0.16;
        x.fillStyle = '#fff1a8'; x.beginPath(); x.roundRect(tx * u - tw / 2, (py - 0.155) * u, tw, u * 0.31, u * 0.06); x.fill(); text(v, tx, py + 0.012, 2, 0.27, SLAB, '#23130a');
      }
    }
    x.restore();
  });
}

/* ---------- miniaturas dos personagens pra interface ---------- */
export function tokenThumbs() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(192, 192, false);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20); cam.position.set(1.7, 1.45, 2.35); cam.lookAt(0, 0.48, 0);
  const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment()).texture;
  const out = COLORS.map((_, i) => {
    const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.7; s.add(makeToken(i));
    const l = new THREE.DirectionalLight('#fff1d6', 2.4); l.position.set(2, 4, 3); s.add(l);
    r.render(s, cam); return r.domElement.toDataURL('image/png');
  });
  pm.dispose(); r.dispose(); r.forceContextLoss(); return out;
}

/* ---------- cena ---------- */
export async function createScene(box, onTile) {
  await Promise.all([document.fonts.load('400 40px Slab'), document.fonts.load('700 40px Barlow')]).catch(() => {});
  const icons = await loadIcons(); await loadPhotos(icons);
  const r = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' }); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; box.append(r.domElement);
  r.domElement.setAttribute('aria-label', 'Tabuleiro em 3D'); r.domElement.setAttribute('role', 'img');
  const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|basic render|software/i.test(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '');
  const LEVELS = [{ px: small ? 1.6 : 1.5, sh: true }, { px: 1.1, sh: true }, { px: 0.9, sh: false }, { px: 0.65, sh: false }];
  r.setClearColor('#ef9a63');
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.5, 260);
  const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment()).texture; scene.environmentIntensity = 0.32;

  // luz
  const key = new THREE.DirectionalLight('#fff3da', 2.1); key.position.set(-9, 20, 9); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 5, far: 45 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
  scene.add(key, key.target, new THREE.HemisphereLight('#ffffff', '#ffe2c4', 1.05));

  // mesa e tabuleiro
  const table = new THREE.Group(); scene.add(table);
  const top = new THREE.MeshLambertMaterial({ map: wood('#2b2b30', '#08080a', 9) }), edge = new THREE.MeshLambertMaterial({ color: '#17171a' });
  add(table, new THREE.CylinderGeometry(9.4, 9.4, 0.5, 64), [edge, top, edge], [0, -0.58, 0]); add(table, new THREE.TorusGeometry(9.4, 0.25, 8, 64), edge, [0, -0.58, 0], [Q, 0, 0]);
  add(table, new THREE.CylinderGeometry(1.2, 2.2, 7, 24), edge, [0, -4.4, 0]);
  add(table, new THREE.BoxGeometry(SIZE + 0.36, 0.3, SIZE + 0.36), new THREE.MeshLambertMaterial({ color: '#0b0b0d' }), [0, -0.17, 0]);
  const res = Math.min(small ? 3072 : 4096, r.capabilities.maxTextureSize); let facing = 0, pen;
  const bt = canvas(res, res, (x) => { pen = x; paintBoard(x, res, icons, 0); }); bt.anisotropy = r.capabilities.getMaxAnisotropy();
  const face4 = (q) => { q = ((q % 4) + 4) % 4; if (q === facing) return; facing = q; paintBoard(pen, res, icons, q); bt.needsUpdate = true; wake(); };
  const face = add(table, new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshLambertMaterial({ map: bt }), [0, 0, 0], [-Q, 0, 0]); face.castShadow = false;
  const brass = new THREE.MeshLambertMaterial({ color: '#101013' });
  for (let i = 0; i < 4; i++) { const a = i * Q; add(table, new THREE.BoxGeometry(SIZE + 0.36, 0.05, 0.14), brass, [Math.sin(a) * (H + 0.09), 0, Math.cos(a) * (H + 0.09)], [0, a, 0]); }
  // baralho da fofoca
  const back = canvas(256, 360, (x) => { x.fillStyle = '#5a2a8c'; x.fillRect(0, 0, 256, 360); x.strokeStyle = '#e6c27a'; x.lineWidth = 6; x.strokeRect(16, 16, 224, 328); x.fillStyle = '#f6ead0'; x.beginPath(); x.arc(128, 150, 78, 0, 7); x.fill(); if (icons.fofoca.width) x.drawImage(icons.fofoca, 73, 95, 110, 110); x.textAlign = 'center'; x.font = '400 40px Slab, serif'; x.font = '400 34px Slab, serif'; x.fillText('MATUTAGE', 128, 290); });
  const cardM = new THREE.MeshLambertMaterial({ color: '#fff6e0' }), deck = new THREE.Group(); deck.position.set(2.95, 0, -2.95); deck.rotation.y = -0.6; table.add(deck);
  for (let i = 0; i < 7; i++) add(deck, new THREE.BoxGeometry(1.1, 0.035, 1.55), i === 6 ? [cardM, cardM, new THREE.MeshLambertMaterial({ map: back }), cardM, cardM, cardM] : cardM, [rnd(-0.02, 0.02), 0.02 + i * 0.037, rnd(-0.02, 0.02)], [0, rnd(-0.03, 0.03), 0]);
  const lamp = makeLamp(); lamp.position.set(-7.7, -0.33, 3.9); table.add(lamp);
  const cup = makeCoffee(); cup.position.set(7.5, -0.33, 3.6); cup.rotation.y = 0.7; table.add(cup);

  // alpendre: cenário parado, tudo fundido em poucas malhas e sem sombra
  const room = new THREE.Group(); room.position.y = -8;
  add(room, new THREE.PlaneGeometry(56, 56), new THREE.MeshLambertMaterial({ map: floorTex() }), [0, 0, 0], [-Q, 0, 0]);
  const blob = canvas(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 30, 128, 128, 128); g.addColorStop(0, 'rgba(90,30,10,.55)'); g.addColorStop(0.65, 'rgba(90,30,10,.32)'); g.addColorStop(1, 'rgba(90,30,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
  add(room, new THREE.PlaneGeometry(31, 31), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }), [2, 0.04, -2], [-Q, 0, 0]);
  const still = new THREE.Group(), lime = mat('#fffaf0'), stripe = mat('#00a5d8'), post = mat('#c26a2c'), flags = ['#f5302c', '#ffc400', '#1583f5', '#12b85e', '#ff5ca8', '#ff7a0f'].map((c) => mat(c)), tri = new THREE.ConeGeometry(0.62, 1.15, 3, 1);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Group(); s.rotation.y = i * Q; still.add(s);
    add(s, new THREE.BoxGeometry(56, 4.6, 1), lime, [0, 2.3, -28]); add(s, new THREE.BoxGeometry(56.4, 1.2, 1.15), stripe, [0, 0.6, -28]); add(s, new THREE.BoxGeometry(57, 0.4, 1.6), post, [0, 4.8, -28]);
    for (const x of [-27.5, -9.2, 9.2]) add(s, new THREE.CylinderGeometry(0.55, 0.65, 24, 12), post, [x, 12, -27.6]);
    for (let k = 0; k < 36; k++) { const f = ((k % 12) + 0.5) / 12, x0 = -27.5 + Math.floor(k / 12) * 18.35; add(s, tri, flags[k % 6], [x0 + f * 18.35, 16 - Math.sin(f * Math.PI) * 3, -26.6], [Math.PI, 0, 0], [1, 1, 0.12]); }
  }
  for (const [x, z] of [[-23, -23], [23, -22], [-22, 23]]) { const g = new THREE.Group(); g.position.set(x, 0, z); still.add(g); add(g, new THREE.CylinderGeometry(2, 1.4, 2.8, 20), mat('#ff6f3c'), [0, 1.4, 0]); cactus(g, 9, 2.8); }
  room.add(bake(still, true));
  const net = new THREE.PlaneGeometry(16, 6, 24, 8), np = net.attributes.position;
  for (let i = 0; i < np.count; i++) { const a = np.getX(i) / 8, b = np.getY(i) / 3, w = 1 - a * a; np.setXYZ(i, a * 8.9, 13 - w * 7 + b * b * w * 2.4, b * (0.3 + w * 2.6)); }
  net.computeVertexNormals();
  const netTex = canvas(512, 64, (x) => { ['#f5302c', '#ffc400', '#ffffff', '#00b894', '#ffffff', '#ffc400', '#f5302c', '#1583f5'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, i * 8, 512, 8); }); });
  add(room, net, new THREE.MeshLambertMaterial({ map: netTex, side: THREE.DoubleSide }), [0, 0, -23.5]);
  room.traverse((o) => { o.castShadow = o.receiveShadow = false; }); scene.add(room);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, toneMapped: false })); sky.position.y = -6; scene.add(sky);

  /* ---- controle de câmera ---- */
  const ctl = new OrbitControls(cam, r.domElement);
  Object.assign(ctl, { enablePan: false, enableDamping: true, dampingFactor: 0.08, minDistance: 7, maxPolarAngle: 1.36 });
  let portrait = false, far = 20, az = 0, flat = false;
  const tweens = new Set();
  const tween = (ms, f, ease = (t) => t) => new Promise((res) => { const t = { f, ms, ease, res, t0: performance.now() }; tweens.add(t); });
  // A tela tem sempre o mesmo tamanho. Em aparelho fraco, o movimento é desenhado menor num quadro à parte e ampliado:
  // trocar o tamanho da tela durante o jogo fazia piscar o fundo.
  const FULL = Math.min(2, Math.max(1.5, devicePixelRatio)); let rt = null;
  const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), blit = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false })), blitScene = new THREE.Scene(); blit.frustumCulled = false; blitScene.add(blit);
  function draw(full) {
    clearView();
    if (full || !rt) { r.setRenderTarget(null); r.render(scene, cam); return; }
    r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); r.render(blitScene, flatCam);
  }
  function buffer() {
    rt?.dispose(); rt = null; const px = Math.min(devicePixelRatio, LEVELS[level].px); if (px >= FULL) return;
    rt = new THREE.WebGLRenderTarget(Math.round(box.clientWidth * px), Math.round(box.clientHeight * px), { type: THREE.HalfFloatType, samples: level < 2 ? 4 : 0 });
    blit.material.map = rt.texture; blit.material.needsUpdate = true;
  }
  let level = 0, dirty = 2, sharp = false, last = 0; const wake = (n = 2) => { dirty = Math.max(dirty, n); };
  const inOut = (t) => t * t * (3 - 2 * t);
  let camTween = 0;
  // girou com o dedo ou o mouse: os textos acompanham o lado novo
  ctl.addEventListener('end', () => { const q = Math.round(ctl.getAzimuthalAngle() / Q); az = q * Q; face4(q); });
  function fly(target, dist, polar, azimuth, ms = 900) {
    const id = ++camTween, s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)), t0 = ctl.target.clone();
    let da = azimuth - s.theta; da = Math.atan2(Math.sin(da), Math.cos(da)); const from = [s.radius, s.phi, s.theta];
    return tween(ms, (k) => {
      if (id !== camTween) return;
      ctl.target.lerpVectors(t0, target, k); s.set(from[0] + (dist - from[0]) * k, from[1] + (polar - from[1]) * k, from[2] + da * k);
      cam.position.setFromSpherical(s).add(ctl.target);
    }, inOut);
  }
  ctl.addEventListener('start', () => { camTween++; }); ctl.addEventListener('change', () => wake());
  const overview = (ms = 900) => fly(new THREE.Vector3(0, 0, portrait ? 0.4 : 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), az), far, flat ? 0.02 : portrait ? 0.34 : 0.56, az, ms);
  /* ---- ver de perto: câmera inclinada e próxima, que segue a jogada. Arrastar desliza, não gira. ---- */
  let close = false; const focus = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const near = () => { const th = Math.tan((cam.fov * Math.PI) / 360); return portrait ? 2.5 / (th * cam.aspect) : 3.7 / th; };
  function look(x, z, ms = 700, k = 1) { focus.set(x, 0, z).clampLength(0, 7).multiplyScalar(0.9); return fly(focus.clone(), near() * k, 0.82, az, ms); }
  const lookAt = (i, ms) => { const q = spot(i, -0.3); return look(q.x, q.z, ms); };
  function setClose(on) {
    close = on; ctl.enableRotate = !on; ctl.enablePan = on; ctl.screenSpacePanning = false;
    ctl.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; ctl.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; ctl.touches.TWO = on ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE;
  }
  // não deixa deslizar pra fora do tabuleiro
  const fence = new THREE.Vector3();
  const keepIn = () => { const t = ctl.target; fence.set(Math.min(H, Math.max(-H, t.x)), 0, Math.min(H, Math.max(-H, t.z))).sub(t); if (fence.lengthSq() > 1e-6) { t.add(fence); cam.position.add(fence); wake(); } };
  function resize() {
    const w = box.clientWidth || innerWidth, h = box.clientHeight || innerHeight; r.setPixelRatio(FULL); r.setSize(w, h); buffer(); cam.aspect = w / h; portrait = w / h < 0.9;
    cam.fov = portrait ? 46 : 36; cam.updateProjectionMatrix(); wake();
    const th = Math.tan((cam.fov * Math.PI) / 360); const bar = portrait ? 0 : 172; far = Math.max(portrait ? 0 : (7.05 / th) * (h / Math.max(200, h - bar)), 6.45 / (th * (portrait || w < 761 ? cam.aspect : Math.max(0.45, (w - 600) / h))) + (portrait ? 3 : 0)); ctl.maxDistance = far * 1.35; if (close) look(focus.x / 0.9, focus.z / 0.9, 1); else overview(1);
  }
  addEventListener('resize', resize);
  let showing = false;
  const frameHome = () => { wake(); const w = box.clientWidth, h = box.clientHeight; if (!showing) { if (portrait) cam.setViewOffset(w, h, 0, -24, w, h); else cam.setViewOffset(w, h, -Math.min(125, w * 0.095), 4, w, h); } else if (portrait) cam.setViewOffset(w, h, 0, h * 0.24, w, h); else cam.setViewOffset(w, h, -Math.min(w * 0.16, 230), 0, w, h); };
  addEventListener('resize', frameHome);

  /* ---- toque numa casa ---- */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(); let down = null;
  r.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  r.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
    const b = r.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), cam);
    if (ray.ray.intersectPlane(plane, hit)) onTile(tileAt(hit.x, hit.z), hit.x, hit.z, Math.max(Math.abs(hit.x), Math.abs(hit.z)) <= H);
  });

  /* ---- peças ---- */
  const pieces = new Map(), dyn = new THREE.Group(); scene.add(dyn); let now = null, built = '';
  const SLOT = [[-0.55, -0.24], [-0.55, 0.24], [-0.1, -0.24], [-0.1, 0.24], [0.35, -0.24], [0.35, 0.24]];
  const heading = (i) => Q - Math.floor(i / 10) * Q;
  function layout(list, currentId) {
    now = currentId; const at = {};
    for (const [id, o] of pieces) if (!list.some((p) => p.id === id && !p.out && p.tok === o.userData.tok && (p.skin || null) === o.userData.skin)) { scene.remove(o); o.userData.free?.(); pieces.delete(id); }
    for (const p of list) if (!p.out) (at[p.pos] ||= []).push(p);
    for (const pos in at) at[pos].forEach((p, n) => {
      let o = pieces.get(p.id); if (!o) { o = p.skin ? makeSkinToken(p.tok, p.skin) : makeToken(p.tok); o.userData.tok = p.tok; o.userData.skin = p.skin || null; scene.add(o); pieces.set(p.id, o); }
      const solo = at[pos].length === 1, [a, b] = solo ? [+pos % 10 ? -0.42 : -0.25, 0] : SLOT[n], q = spot(+pos, a, b);
      o.position.set(q.x, 0, q.z); o.scale.setScalar(solo ? 0.86 : 0.58); o.rotation.y = heading(+pos);
    });
    halo(pieces.get(now)); shadow();
  }
  const shadow = () => { r.shadowMap.needsUpdate = true; wake(); };
  // aro no chão mostrando de quem é a vez
  const aura = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.6, 32), new THREE.MeshBasicMaterial({ color: '#fff200', depthWrite: false })); aura.rotation.x = -Q; aura.visible = false; scene.add(aura);
  const halo = (o) => { aura.visible = !!o; if (o) { aura.position.set(o.position.x, 0.02, o.position.z); aura.scale.setScalar(o.scale.x); } };
  function hop(id, to, ms = 430) {
    const o = pieces.get(id); if (!o) return Promise.resolve();
    const a = o.position.clone(), q = spot(to, to % 10 ? -0.42 : -0.25), r0 = o.rotation.y; let dr = heading(to) - r0; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    const s0 = o.scale.x;
    return tween(ms, (t) => { o.position.set(a.x + (q.x - a.x) * t, Math.sin(t * Math.PI) * 0.75, a.z + (q.z - a.z) * t); o.rotation.y = r0 + dr * t; o.scale.setScalar(s0 + (0.86 - s0) * t); halo(o); shadow(); });
  }
  const follow = (i) => { if (close) lookAt(i, 1500); else if (portrait) { const q = spot(i); fly(new THREE.Vector3(q.x * 0.7, 0, q.z * 0.7), far * 0.48, 0.42, az, 1400); } };

  const dice = [makeDie(), makeDie()]; dice.forEach((d, i) => { d.position.set(i ? 1.1 : -1.1, 0.41, 2.7); scene.add(d); });
  function roll(vals) {
    const X = UP;
    if (close) { const c = new THREE.Vector3(0, 0, 2.4).applyAxisAngle(UP, az); look(c.x, c.z, 550, 1.1); } else if (portrait) overview(500);
    return Promise.all(dice.map((d, i) => {
      const end = new THREE.Vector3((i ? 1 : -1) * rnd(0.8, 1.5), 0.41, rnd(2.3, 3.1)), start = new THREE.Vector3(end.x + rnd(3, 5), 0, end.z + rnd(4, 6)).applyAxisAngle(X, az); end.applyAxisAngle(X, az);
      const qf = new THREE.Quaternion().setFromAxisAngle(X, az + rnd(-0.7, 0.7)).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMAL[vals[i]]), X));
      const ax = new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize(), sp = new THREE.Quaternion();
      return tween(2100 + i * 180, (t) => {
        const e = 1 - (1 - t) ** 3; d.position.lerpVectors(start, end, e); d.position.y = 0.41 + Math.abs(Math.cos(t * Math.PI * 3.5)) * 3.2 * (1 - t) ** 2.2;
        d.quaternion.copy(sp.setFromAxisAngle(ax, (1 - t) ** 2 * 17)).multiply(qf); shadow();
      });
    }));
  }
  const restDice = (vals) => dice.forEach((d, i) => d.quaternion.setFromUnitVectors(new THREE.Vector3(...NORMAL[vals[i]]), new THREE.Vector3(0, 1, 0)));

  const pawnTex = canvas(256, 410, (x) => { x.fillStyle = 'rgba(20,10,6,.62)'; x.fillRect(0, 0, 256, 410); x.translate(128, 235); x.rotate(-0.5); x.strokeStyle = x.fillStyle = '#ffd9a0'; x.lineWidth = 6; x.strokeRect(-116, -36, 232, 72); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '400 42px Slab, serif'; x.fillText('PENHOR', 0, 2); });
  const models = {}, model = (lv, t) => (models[lv + t.group] ||= lv === MAX_LV ? makeSobrado(t.color) : makeHouse(t.color)).clone();
  const flagGeo = new THREE.BoxGeometry(0.95, 0.24, 0.4), tileGeo = new THREE.PlaneGeometry(0.97, 1.57), colorM = COLORS.map((c) => new THREE.MeshLambertMaterial({ color: c }));
  const pawnM = new THREE.MeshLambertMaterial({ map: pawnTex, transparent: true });
  function sync(own, tokOf) {
    const sig = JSON.stringify(own); if (sig === built) return; built = sig;
    dyn.clear();
    for (const k in own) {
      const i = +k, o = own[k], t = TILES[i], rot = -(Math.floor(i / 10) + 1) * Q, put = (g, out, along, y = 0) => { const q = spot(i, out, along); g.position.set(q.x, y, q.z); g.rotation.y = rot; dyn.add(g); return g; };
      const f = new THREE.Mesh(flagGeo, colorM[tokOf(o.o)]); f.castShadow = true; put(f, 1.01, 0, 0.07);
      if (o.pawn) { const w = new THREE.Group(); add(w, tileGeo, pawnM, [0, 0.008, 0], [-Q, 0, 0]).castShadow = false; put(w, 0, 0); }
      if (o.lv === MAX_LV) put(model(MAX_LV, t), -0.62, 0); else for (let n = 0; n < o.lv; n++) put(model(1, t), -0.62, (n - (o.lv - 1) / 2) * 0.3);
    }
    shadow();
  }
  const pop = (i) => { const q = spot(i), list = dyn.children.filter((g) => g.isGroup && Math.hypot(g.position.x - q.x, g.position.z - q.z) < 0.8); return tween(420, (t) => { const s = 1 + Math.sin(t * Math.PI) * 0.45; list.forEach((g) => g.scale.setScalar(s)); shadow(); }); };

  /* ---- jogadores sentados na mesa ---- */
  const seats = new Map(), stools = Array.from({ length: 6 }, () => { const o = makeStool(); o.position.y = -8; o.scale.y = 1.13; o.traverse((m) => { m.castShadow = m.receiveShadow = false; }); scene.add(o); return o; });
  // No PC eles ficam dos lados; no celular em pé, na frente e no fundo, onde sobra tela.
  const CHAIR = [200, -20, 228, -48, 172, 8], TALL = [270, 246, 294, 90, 114, 66], R = 10.3;
  function chair(n) { const a = ((portrait ? TALL : CHAIR)[n] * Math.PI) / 180; return [Math.cos(a) * R, Math.sin(a) * R]; }
  function tag(name, color) {
    const t = canvas(384, 96, (x) => { x.font = '700 58px Barlow, sans-serif'; const w = Math.min(372, x.measureText(name).width + 48); x.fillStyle = color; x.beginPath(); x.roundRect(192 - w / 2, 8, w, 80, 20); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.stroke(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = 'rgba(20,8,10,.7)'; x.strokeText(name, 192, 51, 330); x.fillStyle = '#fff'; x.fillText(name, 192, 51, 330); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(3.4, 0.85, 1); s.position.y = 6.2; s.renderOrder = 5; return s;
  }
  const drop = (o) => { scene.remove(o); o.userData.body.userData.free(); if (o.userData.tag) { o.userData.tag.material.map.dispose(); o.userData.tag.material.dispose(); } };
  function arrange() {
    stools.forEach((o, n) => { const [x, z] = chair(n); o.position.x = x; o.position.z = z; });
    for (const o of seats.values()) { const [x, z] = chair(o.userData.n); o.position.set(x, -2.12, z); o.rotation.y = Math.atan2(-x, -z); }
    wake();
  }
  function sit(list) {
    const want = new Map(list.map((p, n) => [p.id, { ...p, n, skin: p.skin || plainSkin(p.tok, COLORS[p.tok]) }]).filter(([, p]) => !p.out));
    let changed = false;
    for (const [id, o] of seats) { const p = want.get(id); if (!p || o.userData.key !== `${p.skin.url}|${p.name}|${p.tok}|${p.n}`) { drop(o); seats.delete(id); changed = true; } }
    for (const [id, p] of want) if (!seats.has(id)) {
      const o = new THREE.Group(), body = makeSeated(p.skin, 0.23); o.add(body); const t = p.name ? tag(p.name, COLORS[p.tok]) : null; if (t) o.add(t);
      o.userData = { key: `${p.skin.url}|${p.name}|${p.tok}|${p.n}`, n: p.n, body, tag: t }; scene.add(o); seats.set(id, o); changed = true;
    }
    if (changed) arrange();
  }
  // um pulinho no tamborete quando chega a vez
  const cheer = (id) => { const o = seats.get(id); if (o) tween(650, (t) => { o.userData.body.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * 0.9 * (1 - t); }); };
  // de perto, some quem ficaria entre a câmera e o tabuleiro
  const head = new THREE.Vector3();
  function clearView() { for (const o of seats.values()) { head.copy(o.position); head.y += 3.4; o.visible = cam.position.y > 16 || cam.position.distanceTo(head) > 11; } }

  // destaque de casas
  const glowM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }), marks = new THREE.Group(); scene.add(marks); let marked = '';
  function mark(list) {
    if (list.join() === marked) return; marked = list.join(); marks.clear(); wake();
    for (const i of list) { const q = spot(i), m = new THREE.Mesh(tileGeo, glowM); m.position.set(q.x, 0.015, q.z); m.rotation.set(-Q, 0, -(q.side + 1) * Q); if (i % 10 === 0) m.scale.set(1.62, 1, 1); marks.add(m); }
  }

  /* ---- laço: só desenha quando algo muda ---- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let prev = 0, run = 0, sum = 0, before = 0, locked = false;
  function quality(n) { level = n; sharp = false; key.castShadow = LEVELS[n].sh; resize(); shadow(); }
  // Mede os quadros durante as animações e baixa a resolução se o aparelho não acompanhar.
  function measure(dt) {
    if (locked || dt > 400) return;
    run++; sum += dt; if (run < 24) return;
    const avg = sum / run; run = sum = 0;
    if (before && avg > before * 0.92) { locked = true; quality(Math.max(0, level - 1)); return; } // baixar não ajudou: volta
    before = 0;
    if (avg > 24 && level < LEVELS.length - 1) { before = avg; quality(level + 1); }
  }
  let skip = false;
  function tick(time) {
    requestAnimationFrame(tick);
    for (const t of [...tweens]) { const k = reduce ? 1 : Math.min(1, Math.max(0, (time - t.t0) / t.ms)); t.f(t.ease(k)); wake(); if (k === 1) { tweens.delete(t); t.res(); } }
    ctl.update(); if (close && !tweens.size) keepIn();
    if (dirty <= 0) {
      prev = 0;
      // Parou de mexer: desenha um único quadro em resolução máxima. Nítido e sem custo contínuo.
      if (!sharp && time - last > 90) { sharp = true; draw(true); }
      return;
    }
    sharp = false;
    last = time;
    dirty--; if (prev) measure(time - prev); prev = time;
    if (level && r.shadowMap.needsUpdate && tweens.size && (skip = !skip)) r.shadowMap.needsUpdate = false;
    draw(false);
  }
  cam.position.set(0, 14, 15); addEventListener('resize', () => { arrange(); r.shadowMap.needsUpdate = true; draw(true); }); quality(software ? 2 : 0); arrange(); r.compile(scene, cam);
  shadow(); requestAnimationFrame(tick);
  return {
    software, sit, cheer, layout, hop, follow, roll, restDice, sync, pop, mark, overview,
    demo(on) { if (close) setClose(false); showing = on; frameHome(); ctl.enabled = !on; if (on) { layout([0, 5, 13, 21, 27, 35].map((pos, tok) => ({ id: `d${tok}`, tok, pos })), null); sync({ 1: { o: 0, lv: 2 }, 3: { o: 0, lv: 2 }, 13: { o: 2, lv: 3 }, 14: { o: 2, lv: 3 }, 15: { o: 2, lv: 4 }, 37: { o: 4, lv: 4 }, 39: { o: 4, lv: 3 }, 24: { o: 3, lv: 1 }, 25: { o: 3, lv: 1 }, 26: { o: 3, lv: 1 } }, (o) => o); mark([]); } else { az = 0; flat = false; face4(0); } },
    turn() { az += Q; flat = false; face4(Math.round(az / Q)); if (close) look(ctl.target.x / 0.9, ctl.target.z / 0.9); else overview(); },
    flat() { flat = close ? true : !flat; if (close) setClose(false); overview(); },
    get close() { return close; },
    zoomAt(x, z) { setClose(true); flat = false; look(x, z); },
    zoomTile(i) { setClose(true); flat = false; lookAt(i); },
    away() { if (close) setClose(false); overview(); },
    rest(i) { if (close) lookAt(i); else overview(); },
  };
}
