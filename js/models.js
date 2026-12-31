// Peças 3D montadas com formas simples: personagens, casinhas, dados e os objetos do alpendre.
import * as THREE from './vendor/three.js';
import { RoundedBoxGeometry } from './vendor/three.js';
import { mergeGeometries } from './vendor/three.js';
import { COLORS } from './data.js';

export const mat = (color, rough = 0.55, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const BRASS = mat('#ffc53d', 0.28, 0.9), DARK = mat('#2e2320', 0.6), CREAM = mat('#fff8e6', 0.6), WOOD = mat('#a8642f', 0.65), LEATHER = mat('#b86a2a', 0.7), STEEL = mat('#c4c9cf', 0.25, 0.9);

export function add(g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p); o.rotation.set(...r); o.scale.set(...s);
  o.castShadow = o.receiveShadow = true; g.add(o); return o;
}
const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
const ball = (r) => new THREE.SphereGeometry(r, 18, 12);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 24);
const Q = Math.PI / 2;

// Junta dezenas de pecinhas em uma ou duas malhas só, com a cor gravada nos vértices.
// É isso que deixa o jogo leve: a placa de vídeo recebe um pedido por objeto em vez de quarenta.
const GLOSS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }), METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.75 });
const MATTE = new THREE.MeshLambertMaterial({ vertexColors: true });
export function bake(g, cheap = false) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), parts = new Map(), keep = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (Array.isArray(m) || m.map) { keep.push(o); return; }
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), n = geo.attributes.position.count, c = m.emissiveIntensity > 0.5 && m.emissive.getHex() ? m.color.clone().lerp(m.emissive, 0.3) : m.color;
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(inv.clone().multiply(o.matrixWorld)); geo.morphAttributes = {};
    const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const to = cheap ? MATTE : m.metalness > 0.5 ? METAL : GLOSS;
    if (!parts.has(to)) parts.set(to, []); parts.get(to).push(geo);
  });
  const out = new THREE.Group();
  for (const o of keep) { const m = inv.clone().multiply(o.matrixWorld); m.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  for (const [m, l] of parts) { const mesh = new THREE.Mesh(mergeGeometries(l), m); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); }
  return out;
}

/* Os modelos olham pra +x */
const TOKEN = [
  function jumento(g, c) {
    const fur = mat('#b3a196', 0.8), pale = mat('#d9cfc4', 0.8);
    add(g, cap(0.15, 0.3), fur, [0, 0.42, 0], [0, 0, Q]);
    for (const [x, z] of [[0.17, 0.08], [0.17, -0.08], [-0.17, 0.08], [-0.17, -0.08]]) { add(g, cyl(0.042, 0.036, 0.3), fur, [x, 0.22, z]); add(g, cyl(0.045, 0.05, 0.06), DARK, [x, 0.09, z]); }
    add(g, cap(0.085, 0.22), fur, [0.27, 0.58, 0], [0, 0, -0.65]);
    add(g, cap(0.085, 0.15), fur, [0.41, 0.7, 0], [0, 0, 1.15]);
    add(g, ball(0.082), pale, [0.51, 0.655, 0]);
    for (const z of [-1, 1]) { add(g, cap(0.028, 0.17), fur, [0.31, 0.87, z * 0.065], [z * 0.28, 0, 0.18]); add(g, ball(0.018), DARK, [0.42, 0.75, z * 0.075]); }
    add(g, cap(0.03, 0.2), DARK, [0.2, 0.68, 0], [0, 0, -0.65]);
    add(g, cap(0.018, 0.2), DARK, [-0.35, 0.38, 0], [0, 0, -0.3]);
    add(g, box(0.27, 0.05, 0.36), c, [-0.02, 0.57, 0]);
    for (const z of [-1, 1]) add(g, cyl(0.12, 0.09, 0.22), c, [-0.02, 0.45, z * 0.23]);
    for (const z of [-1, 1]) add(g, ring(0.12, 0.016), BRASS, [-0.02, 0.56, z * 0.23], [Q, 0, 0]);
  },
  function moto(g, c) {
    for (const x of [-0.3, 0.32]) { add(g, ring(0.155, 0.05), DARK, [x, 0.25, 0]); add(g, cyl(0.075, 0.075, 0.05), STEEL, [x, 0.25, 0], [Q, 0, 0]); add(g, ring(0.11, 0.012), STEEL, [x, 0.25, 0]); }
    add(g, box(0.26, 0.18, 0.15, 0.04), STEEL, [0, 0.3, 0]);
    add(g, ball(0.13), c, [0.1, 0.53, 0], [0, 0, -0.2], [1.35, 0.8, 0.8]);
    add(g, box(0.4, 0.075, 0.17, 0.035), DARK, [-0.19, 0.53, 0], [0, 0, 0.08]);
    add(g, box(0.2, 0.09, 0.14, 0.04), c, [-0.34, 0.44, 0], [0, 0, 0.3]);
    for (const z of [-0.06, 0.06]) add(g, cyl(0.018, 0.018, 0.48), STEEL, [0.27, 0.45, z], [0, 0, 0.3]);
    add(g, cap(0.02, 0.3), DARK, [0.18, 0.72, 0], [Q, 0, 0]);
    add(g, ball(0.075), CREAM, [0.28, 0.6, 0]);
    add(g, box(0.18, 0.05, 0.1), c, [0.33, 0.43, 0], [0, 0, -0.1]);
    add(g, cap(0.032, 0.3), STEEL, [-0.2, 0.2, 0.11], [0, 0, Q + 0.1]);
    add(g, box(0.16, 0.15, 0.16, 0.03), CREAM, [-0.4, 0.62, 0]);
  },
  function jangada(g, c) {
    for (let i = -2; i <= 2; i++) add(g, cap(0.052, 0.72 - Math.abs(i) * 0.08), WOOD, [0, 0.13, i * 0.1], [0, 0, Q]);
    for (const x of [-0.22, 0.2]) add(g, box(0.05, 0.04, 0.52), LEATHER, [x, 0.19, 0]);
    add(g, box(0.1, 0.12, 0.3), WOOD, [-0.3, 0.25, 0]);
    add(g, cyl(0.02, 0.028, 1), WOOD, [0.16, 0.66, 0], [0, 0, 0.06]);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(-0.32, -0.02, -0.56, 0.1); sh.quadraticCurveTo(-0.22, 0.42, 0, 0.86); sh.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: false, curveSegments: 20 }), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin(-pos.getX(i) * 5) * 0.1);
    geo.computeVertexNormals();
    add(g, geo, c, [0.17, 0.3, 0]);
    add(g, box(0.1, 0.03, 0.01, 0.004), BRASS, [0.09, 1.13, 0]);
  },
  function sanfona(g, c) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 0.75;
      add(g, box(0.055, i % 2 ? 0.46 : 0.52, i % 2 ? 0.24 : 0.29, 0.012), i % 2 ? DARK : CREAM, [Math.sin(a) * 0.52, 0.42 + Math.cos(a) * 0.14 - 0.12, 0], [0, 0, -a]);
    }
    for (const d of [-1, 1]) {
      const h = new THREE.Group(); h.position.set(d * 0.275, 0.4, 0); h.rotation.z = -d * 0.42; g.add(h);
      add(h, box(0.15, 0.58, 0.32, 0.04), c); add(h, box(0.155, 0.46, 0.02, 0.008), BRASS, [0, 0, 0.16]);
      if (d > 0) for (let k = 0; k < 8; k++) add(h, box(0.09, 0.044, 0.03, 0.006), CREAM, [0.09, -0.21 + k * 0.06, 0.15]);
      else for (let k = 0; k < 10; k++) add(h, ball(0.017), CREAM, [-0.08, -0.18 + Math.floor(k / 2) * 0.09, k % 2 ? 0.05 : -0.05]);
    }
  },
  function chapeu(g, c) {
    add(g, ball(0.29), LEATHER, [0, 0.26, 0], [0, 0, 0], [1, 0.95, 1]);
    add(g, cyl(0.42, 0.4, 0.035, 40), LEATHER, [0, 0.19, 0]);
    add(g, cyl(0.297, 0.3, 0.075, 40), c, [0, 0.25, 0]);
    // aba levantada na frente
    const sh = new THREE.Shape(); sh.absarc(0, 0, 0.46, 0.12, Math.PI - 0.12);
    add(g, new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 32 }), LEATHER, [0.3, 0.16, 0], [0, Q, 0]);
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.045 : 0.1, a = (i / 10) * Math.PI * 2 + Q; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const star = new THREE.ExtrudeGeometry(st, { depth: 0.02, bevelEnabled: false });
    add(g, star, BRASS, [0.35, 0.42, 0], [0, Q, 0]);
    for (const z of [-0.23, 0.23]) add(g, star, c, [0.35, 0.32, z], [0, Q, 0], [0.65, 0.65, 1]);
    for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 6) * (Math.PI - 0.7); add(g, ball(0.017), BRASS, [0.352, 0.16 + Math.sin(a) * 0.4, Math.cos(a) * 0.4]); }
  },
  function mandacaru(g, c) {
    add(g, cyl(0.25, 0.18, 0.26), c, [0, 0.2, 0]); add(g, ring(0.25, 0.03), c, [0, 0.33, 0], [Q, 0, 0]);
    add(g, cyl(0.23, 0.23, 0.02), mat('#4a2f20', 0.95), [0, 0.335, 0]);
    cactus(g, 1, 0.33);
  },
];
export function cactus(g, k, y) {
  const m = mat('#35b357', 0.7), rib = mat('#218a40', 0.8);
  const col = (r, l, p, rot) => { add(g, cap(r * k, l * k), m, p, rot); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, cap(0.012 * k, l * k), rib, [p[0] + Math.cos(a) * r * k, p[1], p[2] + Math.sin(a) * r * k]); } };
  col(0.095, 0.5, [0, y + 0.3 * k, 0]);
  for (const d of [-1, 1]) { const h = d > 0 ? 0.26 : 0.36; add(g, cap(0.055 * k, 0.12 * k), m, [d * 0.15 * k, y + h * k, 0], [0, 0, Q]); col(0.06, 0.17, [d * 0.24 * k, y + (h + 0.11) * k, 0]); }
  add(g, ball(0.055 * k), mat('#ff5c9d', 0.6), [0, y + 0.67 * k, 0]);
}
// Boneco de blocos com a skin do jogador: duas malhas (corpo e camada de fora) e uma textura.
function skinBox(geos, u, v, w, h, d, x, y, z, grow, rot = 0) {
  const g = new THREE.BoxGeometry(w + grow * 2, h + grow * 2, d + grow * 2), uv = g.attributes.uv;
  const faces = [[u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d], [u + d + w, v, w, d], [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h]];
  faces.forEach(([a, b, fw, fh], f) => { const e = 0.02, l = (a + e) / 64, q = (a + fw - e) / 64, t = 1 - (b + e) / 64, m = 1 - (b + fh - e) / 64; [[l, t], [q, t], [l, m], [q, m]].forEach(([p, o], n) => uv.setXY(f * 4 + n, p, o)); });
  if (rot) { g.translate(0, -h / 2, 0); g.rotateX(rot); g.translate(0, h / 2, 0); }
  g.translate(x, y, z); geos.push(g);
}
// Boneco de blocos com a skin. pose 'sit' senta na mesa (assento na altura 0); 'stand' é a peça do tabuleiro.
function figure(skin, k, pose) {
  const out = new THREE.Group(), tex = new THREE.CanvasTexture(skin.canvas), aw = skin.slim ? 3 : 4, ax = 4 + aw / 2;
  const [hr, a1, a2, l1, l2, down] = pose === 'sit' ? [0.16, -1.42, -1.42, -Q, -Q, 10] : [0, 0.35, -0.35, -0.22, 0.22, 0];
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const layer = (grow, head, p, m) => {
    const l = [];
    skinBox(l, ...p[0], 8, 8, 8, 0, 28, 0, head, hr); skinBox(l, ...p[1], 8, 12, 4, 0, 18, 0, grow);
    skinBox(l, ...p[2], aw, 12, 4, -ax, 18, 0, grow, a1); skinBox(l, ...p[3], aw, 12, 4, ax, 18, 0, grow, a2);
    skinBox(l, ...p[4], 4, 12, 4, -2.05, 6, 0, grow, l1); skinBox(l, ...p[5], 4, 12, 4, 2.05, 6, 0, grow, l2);
    const mesh = new THREE.Mesh(mergeGeometries(l), m); mesh.scale.setScalar(k); mesh.position.y = -down * k; out.add(mesh);
  };
  layer(0, 0, [[0, 0], [16, 16], [40, 16], [32, 48], [0, 16], [16, 48]], new THREE.MeshLambertMaterial({ map: tex }));
  layer(0.25, 0.5, [[32, 0], [16, 32], [40, 32], [48, 48], [0, 32], [0, 48]], new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  out.userData.free = () => { tex.dispose(); out.children.forEach((o) => { o.geometry.dispose(); o.material.dispose(); }); };
  return out;
}
export const makeSeated = (skin, k) => figure(skin, k, 'sit');
export function makeSkinToken(i, skin) {
  const g = new THREE.Group(), c = mat(COLORS[i], 0.32, 0.1);
  add(g, cyl(0.42, 0.45, 0.08, 40), c, [0, 0.04, 0]); add(g, ring(0.425, 0.02), BRASS, [0, 0.08, 0], [Q, 0, 0]);
  const out = bake(g), man = figure(skin, 0.034, 'stand'); man.position.y = 0.08; man.rotation.y = Q;
  man.children.forEach((m) => { m.castShadow = true; }); out.add(man); out.userData.free = man.userData.free; return out;
}
export function makeToken(i) {
  const g = new THREE.Group(), c = mat(COLORS[i], 0.32, 0.1);
  add(g, cyl(0.42, 0.45, 0.06, 48), c, [0, 0.03, 0]); add(g, ring(0.425, 0.018), BRASS, [0, 0.06, 0], [Q, 0, 0]);
  TOKEN[i](g, c);
  return bake(g);
}

/* ---------- construções: casinhas de platibanda ---------- */
const TILE_ROOF = mat('#e2602f', 0.8), DOOR = mat('#3a2417', 0.7), GLASS = mat('#ffe6a0', 0.4, 0, { emissive: '#ffc860', emissiveIntensity: 0.7 });
export function makeHouse(color) {
  const g = new THREE.Group(), wall = mat(color, 0.6), trim = mat('#fbf4e4', 0.6);
  add(g, box(0.22, 0.17, 0.2, 0.008), wall, [0, 0.085, -0.02]);
  add(g, box(0.25, 0.2, 0.03, 0.006), wall, [0, 0.1, 0.085]); add(g, box(0.13, 0.05, 0.03, 0.006), wall, [0, 0.22, 0.085]);
  add(g, box(0.26, 0.018, 0.04, 0.004), trim, [0, 0.2, 0.085]); add(g, box(0.14, 0.016, 0.04, 0.004), trim, [0, 0.25, 0.085]);
  add(g, cyl(0.155, 0.155, 0.2, 3), TILE_ROOF, [0, 0.185, -0.03], [Q, 0, Math.PI], [0.85, 1, 0.42]);
  add(g, box(0.055, 0.11, 0.01, 0.003), DOOR, [-0.05, 0.06, 0.102]); add(g, box(0.055, 0.055, 0.01, 0.003), GLASS, [0.055, 0.1, 0.102]);
  return bake(g, true);
}
export function makeSobrado(color) {
  const g = new THREE.Group(), wall = mat(color, 0.55), trim = mat('#fbf4e4', 0.6);
  add(g, box(0.66, 0.44, 0.24, 0.01), wall, [0, 0.22, -0.01]);
  for (const y of [0.23, 0.45]) add(g, box(0.71, 0.028, 0.3, 0.006), trim, [0, y, 0]);
  add(g, box(0.34, 0.1, 0.05, 0.01), wall, [0, 0.51, 0.1]); add(g, box(0.36, 0.02, 0.06, 0.005), trim, [0, 0.565, 0.1]); add(g, ball(0.03), BRASS, [0, 0.6, 0.1]);
  for (const x of [-0.24, -0.08, 0.08, 0.24]) { add(g, box(0.075, 0.12, 0.012, 0.004), GLASS, [x, 0.345, 0.115]); add(g, box(0.075, x < 0 ? 0.15 : 0.1, 0.012, 0.004), x < 0 ? DOOR : GLASS, [x, x < 0 ? 0.08 : 0.12, 0.115]); }
  for (let x = -0.32; x <= 0.33; x += 0.064) add(g, cyl(0.007, 0.007, 0.08, 6), trim, [x, 0.285, 0.142]);
  add(g, box(0.66, 0.014, 0.014, 0.003), trim, [0, 0.325, 0.142]);
  return bake(g, true);
}

/* ---------- dados ---------- */
// Faces: +y 1, -y 6, +x 2, -x 5, +z 3, -z 4
export const NORMAL = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 0, 1], 4: [0, 0, -1] };
const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
export function makeDie() {
  const g = new THREE.Group(), s = 0.82, up = new THREE.Vector3(0, 1, 0);
  add(g, new RoundedBoxGeometry(s, s, s, 5, 0.12), mat('#f0321e', 0.22, 0.05));
  const pip = cyl(0.075, 0.075, 0.012, 20);
  for (const n in PIP) {
    const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...NORMAL[n]));
    for (const [a, b] of PIP[n]) { const m = add(g, pip, CREAM); m.position.set(a * 0.21, s / 2, b * 0.21).applyQuaternion(q); m.quaternion.copy(q); m.castShadow = false; }
  }
  return bake(g);
}

/* ---------- alpendre ---------- */
export function makeStool() {
  const g = new THREE.Group();
  add(g, cyl(2, 1.9, 0.4, 40), LEATHER, [0, 5, 0]); add(g, ring(1.95, 0.12), WOOD, [0, 4.85, 0], [Q, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; add(g, cyl(0.17, 0.14, 5), WOOD, [Math.cos(a) * 1.55, 2.4, Math.sin(a) * 1.55], [Math.sin(a) * 0.09, 0, -Math.cos(a) * 0.09]); }
  add(g, ring(1.6, 0.07), WOOD, [0, 1.6, 0], [Q, 0, 0]);
  return bake(g, true);
}
export function makeLamp() {
  const g = new THREE.Group(), iron = mat('#2c2f33', 0.45, 0.7);
  add(g, cyl(0.55, 0.65, 0.35), iron, [0, 0.17, 0]); add(g, cyl(0.3, 0.45, 0.25), BRASS, [0, 0.45, 0]);
  add(g, ball(0.42), new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffb347', emissiveIntensity: 1.7, transparent: true, opacity: 0.8, roughness: 0.1 }), [0, 0.98, 0], [0, 0, 0], [1, 1.25, 1]).castShadow = false;
  add(g, cyl(0.22, 0.42, 0.3), iron, [0, 1.58, 0]); add(g, ring(0.68, 0.028), iron, [0, 1.1, 0], [0, 0.6, 0], [0.9, 1.25, 1]);
  return bake(g);
}
export function makeCoffee() {
  const g = new THREE.Group(), enamel = mat('#e9eef0', 0.25), blue = mat('#2a5d9c', 0.3);
  add(g, cyl(0.72, 0.5, 0.08, 36), enamel, [0, 0.04, 0]); add(g, new THREE.CylinderGeometry(0.42, 0.34, 0.6, 32, 1, true), mat('#e9eef0', 0.25, 0, { side: THREE.DoubleSide }), [0, 0.38, 0]);
  add(g, ring(0.42, 0.025), blue, [0, 0.68, 0], [Q, 0, 0]); add(g, cyl(0.4, 0.4, 0.02), mat('#2a140a', 0.15), [0, 0.58, 0]); add(g, ring(0.17, 0.04), enamel, [0.48, 0.38, 0]);
  return bake(g, true);
}
