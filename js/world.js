// A mesa em 3D. Não conhece as regras: só desenha e anima o que a interface manda.
//
// Como fica leve: o cenário parado (mesa, tabuleiro, sala) é desenhado uma vez e guardado numa foto. Enquanto a câmera
// não se mexe, cada quadro é só essa foto mais o que está vivo (peças, dados, bonecos, moedas). Sem luz nem sombra em tempo real.
import * as T from './vendor/three.js';
import { plainSkin } from './skin.js';
import { TILES, COLORS, MAX_LV } from './data.js';
import { H, DEEP, SIZE, LEN, INNER, spot, tileAt, heading, outward, paint, mix, SLAB, loadArt, paintRing, paintCenter, ringGeometry, Tags } from './board.js';
import { Kit, clay, tune, figureMaterial, figureOf, skinTexture, tokenGeometry, plinthGeometry, houseGeometry, manorGeometry, stripGeometry, dieGeometry, coinGeometry, stool, coffee, cactus, box, cyl, ring, NORMAL, DIE } from './models.js';
import { Shadows, TileGlow, Particles } from './fx.js';
import { createShows } from './shows.js';

const Q = Math.PI / 2, UP = new T.Vector3(0, 1, 0), N = TILES.length;
const rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const near0 = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // menor giro equivalente
export const ease = {
  line: (t) => t, inOut: (t) => t * t * (3 - 2 * t), out: (t) => 1 - (1 - t) ** 3, in: (t) => t * t,
  back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, spring: (t) => 1 - Math.exp(-6 * t) * Math.cos(t * 11),
};

function probe() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) throw new Error('sem WebGL 2');
  const d = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext(); if (new URLSearchParams(location.search).has('gpu')) return false; return /swiftshader|llvmpipe|basic render|software/i.test(name);
}

export async function createWorld(holder, on) {
  await Promise.all([document.fonts.load('400 40px Slab'), document.fonts.load('700 40px Barlow')]).catch(() => {});
  const art = await loadArt(), software = probe(), touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  tune.lite = software;
  const r = new T.WebGLRenderer({ antialias: !software, alpha: false, stencil: false, powerPreference: 'high-performance' }), cv = r.domElement;
  r.autoClear = false; r.toneMapping = T.NoToneMapping; r.setPixelRatio(1); r.setClearColor('#d9764a'); r.info.autoReset = false; holder.append(cv);
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Tabuleiro em 3D');

  /* ================= relógio e animações ================= */
  const clock = { t: 0, rate: 1 }, tweens = [];
  const tween = (ms, f, e = ease.line) => {
    if (document.hidden || ms <= 0) { f(1); return Promise.resolve(); }
    return new Promise((done) => { tweens.push({ t0: clock.t, ms, f, e, done }); });
  };
  const wait = (ms) => tween(ms, () => {});
  function runTweens() {
    for (let i = 0; i < tweens.length; i++) { const t = tweens[i], k = clamp((clock.t - t.t0) / t.ms, 0, 1); t.f(t.e(k)); if (k === 1) { tweens.splice(i--, 1); t.done(); } }
  }
  // Aba escondida não desenha: termina tudo na hora pra partida não ficar presa.
  document.addEventListener('visibilitychange', () => { if (document.hidden) while (tweens.length) { const t = tweens.shift(); t.f(t.e(1)); t.done(); } else wake(4); });
  let forced = 4; const wake = (n = 2) => { forced = Math.max(forced, n); };

  /* ================= cenário parado ================= */
  const stage = new T.Scene(), live = new T.Scene(), aniso = Math.min(software ? 2 : 8, r.capabilities.getMaxAnisotropy());
  const basic = (o) => new T.MeshBasicMaterial(o), put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = -stage.children.length; stage.add(m); return m; }; // o que entra por último (o tabuleiro) é desenhado primeiro: o que fica atrás dele nem é pintado
  const print = (map) => new T.ShaderMaterial({ uniforms: { map: { value: map } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 v; void main(){ gl_FragColor = texture2D(map, v, -.45);\n#include <colorspace_fragment>\n}' });
  const lay = (w, h, s = 1) => new T.PlaneGeometry(w, h, s, s).rotateX(-Q);

  // chão: cerâmica clara com a luz caindo na mesa e escurecendo pros cantos
  {
    const tex = paint(512, 512, (x) => { x.fillStyle = '#e08a5c'; x.fillRect(0, 0, 512, 512); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = mix('#ee9a68', '#f4a673', Math.random()); x.beginPath(); x.roundRect(a * 128 + 2, b * 128 + 2, 124, 124, 6); x.fill(); } }, { repeat: 6, aniso });
    const g = lay(72, 72, 36), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), under = 1 - 0.62 * Math.exp(-((Math.hypot(x - 1.5, z + 1.5) / 10.5) ** 4)), f = clamp(1.12 - (d / 40) ** 1.5 * 0.75, 0.3, 1.12) * under; c.set([f, f * 0.965, f * 0.95], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); put(g, basic({ map: tex, vertexColors: true }), 0, -8, 0);
  }
  // alpendre
  {
    const k = new Kit(), flags = ['#f5302c', '#ffc400', '#1583f5', '#12b85e', '#ff5ca8', '#ff7a0f'], tri = new T.ConeGeometry(0.62, 1.15, 3, 1);
    for (let i = 0; i < 4; i++) k.at([0, -8, 0], [0, i * Q, 0], () => {
      k.add(box(64, 4.6, 1), '#fffaf0', [0, 2.3, -32]).add(box(64.4, 1.2, 1.15), '#00a5d8', [0, 0.6, -32]).add(box(65, 0.4, 1.6), '#c26a2c', [0, 4.8, -32]);
      for (const x of [-31.4, -10.5, 10.5]) k.add(cyl(0.55, 0.65, 24, 10), '#c26a2c', [x, 12, -31.6]);
      for (let n = 0; n < 36; n++) { const f = ((n % 12) + 0.5) / 12; k.add(tri, flags[n % 6], [-31.4 + Math.floor(n / 12) * 20.95 + f * 20.95, 16 - Math.sin(f * Math.PI) * 3, -30.4], [Math.PI, 0, 0], [1, 1, 0.12]); }
    });
    for (const [x, z] of [[-27, -27], [27, -26], [-26, 27], [27, 27]]) k.at([x, -8, z], [0, 0, 0], () => { k.add(cyl(2, 1.4, 2.8, 18), '#ff6f3c', [0, 1.4, 0]); cactus(k, 9, 2.8); });
    put(k.baked(), basic({ vertexColors: true }));
    const g = new T.SphereGeometry(130, 16, 10), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new T.Color('#1687ee'), b = new T.Color('#d4f3ff'), m = new T.Color();
    for (let i = 0; i < p.count; i++) { m.copy(b).lerp(a, clamp(p.getY(i) / 70, 0, 1)); c.set([m.r, m.g, m.b], i * 3); }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); put(g, basic({ vertexColors: true, side: T.BackSide }), 0, -8, 0);
  }
  // mesa preta, com a sombra do tabuleiro e um reflexo de luz já pintados
  {
    const S = 1024, u = S / 18.8, tex = paint(S, S, (x) => {
      const n = 9, h = S / n;
      for (let p = 0; p < n; p++) { x.fillStyle = mix('#2a2a30', '#121215', Math.random() * 0.7); x.fillRect(0, p * h, S, h); for (let i = 0; i < 34; i++) { const y = p * h + rnd(3, h - 3), o = rnd(0, 9); x.strokeStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.035)'; x.lineWidth = rnd(0.7, 2.2); x.beginPath(); for (let v = 0; v <= S; v += 64) x.lineTo(v, y + Math.sin(v * 0.006 + o) * 2.5); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(0, p * h, S, 2.5); }
      const g = x.createRadialGradient(S * 0.3, S * 0.24, 0, S * 0.3, S * 0.24, S * 0.75); g.addColorStop(0, 'rgba(190,205,255,.20)'); g.addColorStop(1, 'rgba(190,205,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
      x.shadowColor = 'rgba(0,0,0,.95)'; x.shadowBlur = u * 1.1; x.shadowOffsetX = u * 0.28; x.shadowOffsetY = u * 0.2; x.fillStyle = '#000'; for (let i = 0; i < 2; i++) x.fillRect(S / 2 - 6.35 * u, S / 2 - 6.35 * u, 12.7 * u, 12.7 * u);
    }, { aniso });
    put(new T.CircleGeometry(9.4, 64).rotateX(-Q), basic({ map: tex }), 0, -0.33, 0);
    const k = new Kit().add(ring(9.4, 0.25, 72, 8), '#26262b', [0, -0.58, 0], [Q, 0, 0]).add(cyl(1.2, 2.2, 7, 20), '#1b1b1f', [0, -4.4, 0]).add(box(SIZE + 0.4, 0.3, SIZE + 0.4), '#131316', [0, -0.18, 0]);
    for (let i = 0; i < 4; i++) k.at([0, 0, 0], [0, i * Q, 0], () => k.add(box(SIZE + 0.4, 0.05, 0.19), '#1d1d21', [0, 0, H + 0.105]));
    coffee(k, 7.6, 2.2); put(k.baked(), basic({ vertexColors: true }));
  }
  // tabuleiro
  const res = Math.min(touch ? 288 : 384, Math.floor(r.capabilities.maxTextureSize / LEN)), cres = touch ? 1024 : 1536; let facing = 0;
  const ringTex = paint(Math.round(LEN * res), Math.round(4 * DEEP * res), (x) => paintRing(x, res, 0, art), { aniso }), midTex = paint(cres, cres, (x) => paintCenter(x, cres, 0), { aniso });
  put(ringGeometry(), print(ringTex)); put(lay(INNER, INNER), print(midTex));
  const tags = new Tags(aniso); stage.add(tags.mesh);
  function face(q) {
    q = ((q % 4) + 4) % 4; if (q === facing) return; facing = q;
    paintRing(ringTex.userData.x, res, q, art); ringTex.needsUpdate = true; paintCenter(midTex.userData.x, cres, q); midTex.needsUpdate = true; tags.face(q); stale();
  }
  // terreno penhorado fica apagado
  const veil = new T.InstancedMesh(lay(0.95, 1.55), basic({ color: '#0d0a10', transparent: true, opacity: 0.6, depthWrite: false }), 28); veil.count = 0; veil.frustumCulled = false; veil.position.y = 0.002; veil.renderOrder = 2; stage.add(veil);
  const stools = new T.InstancedMesh((() => { const k = new Kit(); stool(k, 0, 0); return k.baked(); })(), basic({ vertexColors: true }), 6); stools.frustumCulled = false; stools.count = 0; stools.renderOrder = -99; stage.add(stools);
  // baralho da Matutage
  const deckAt = new T.Vector3(2.85, 0, -2.85), deckTurn = -0.55;
  const backTex = paint(256, 360, (x) => { x.fillStyle = '#5a2a8c'; x.fillRect(0, 0, 256, 360); x.strokeStyle = '#ffd34d'; x.lineWidth = 7; x.strokeRect(15, 15, 226, 330); x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(128, 152, 76, 0, 7); x.fill(); if (art.fofoca) x.drawImage(art.fofoca, 74, 98, 108, 108); x.textAlign = 'center'; x.font = `400 33px ${SLAB.f}`; x.fillText('MATUTAGE', 128, 292); }, { aniso });
  {
    const k = new Kit(); k.at([deckAt.x, 0, deckAt.z], [0, deckTurn, 0], () => { for (let i = 0; i < 7; i++) k.add(box(1.1, 0.03, 1.55), i % 2 ? '#fff6e0' : '#e6d9c0', [rnd(-0.02, 0.02), 0.016 + i * 0.033, rnd(-0.02, 0.02)], [0, rnd(-0.03, 0.03), 0]); });
    put(k.baked(), basic({ vertexColors: true })); const m = put(lay(1.08, 1.53), basic({ map: backTex }), deckAt.x, 0.236, deckAt.z); m.rotation.y = deckTurn; m.updateMatrix();
  }
  stage.updateMatrixWorld(true); stage.matrixWorldAutoUpdate = false;

  /* ================= parte viva ================= */
  // foto do cenário, no fundo de tudo
  const shotMat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(map, v).rgb, 1.); }' });
  const shot = new T.Mesh(new T.PlaneGeometry(2, 2), shotMat); shot.frustumCulled = false; shot.renderOrder = -10; live.add(shot);
  const shadows = new Shadows(48), glow = new TileGlow(), bits = new Particles(); live.add(shadows.mesh, glow.mesh, bits.mesh);
  const enamel = clay(0.55), matte = clay(0.12);

  /* ---- faixas dos donos, casinhas e sobrados ---- */
  const batch = (geo, max, mat) => { const m = new T.InstancedMesh(geo, mat, max); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.setColorAt(0, new T.Color('#fff')); live.add(m); return m; };
  const strips = batch(stripGeometry(), 28, clay(0.35)), houses = batch(houseGeometry(), 90, matte), manors = batch(manorGeometry(), 28, matte);
  const lots = new Map(); // casa -> { strip, homes[], manor }
  const M = new T.Matrix4(), QA = new T.Quaternion(), QB = new T.Quaternion(), VA = new T.Vector3(), VB = new T.Vector3(), COL = new T.Color(); let lotsLive = true;
  const homeSpot = (i, n, total) => spot(i, -DEEP / 2 - 0.2, (n - (total - 1) / 2) * 0.32);
  function sync(own, tokOf, instant = false) {
    if (tags.update(own, tokOf)) stale();
    let v = 0; for (const k in own) if (own[k].pawn) { const p = spot(+k); M.makeRotationY(outward(+k)).setPosition(p.x, 0, p.z); veil.setMatrixAt(v++, M); }
    if (veil.count !== v || v) { veil.count = v; veil.instanceMatrix.needsUpdate = true; stale(); }
    for (const [i, l] of lots) if (!own[i]) { l.gone = true; lotsLive = true; if (instant) lots.delete(i); }
    for (const k in own) {
      const i = +k, o = own[k], color = COLORS[tokOf(o.o)]; let l = lots.get(i);
      if (!l || l.gone) { l = { i, color, lv: 0, rise: instant ? 1 : 0, vel: 0, homes: [], manor: null, gone: false }; lots.set(i, l); lotsLive = true; }
      if (l.color !== color) { l.color = color; if (!instant) { l.rise = 0.2; l.vel = 0; } lotsLive = true; }
      if (l.lv !== o.lv) raise(l, o.lv, instant);
    }
  }
  function raise(l, lv, instant) {
    const from = l.lv; l.lv = lv; lotsLive = true; const total = lv === MAX_LV ? 0 : lv;
    while (l.homes.filter((h) => !h.dead).length > total) l.homes.filter((h) => !h.dead).pop().dead = true;
    for (let n = l.homes.filter((h) => !h.dead).length; n < total; n++) { const p = homeSpot(l.i, n, total); l.homes.push({ x: p.x, z: p.z, y: instant || from > lv ? 0 : 2.6 + n * 0.5, vy: 0, s: instant ? 1 : 0.01, hit: instant || from > lv, dead: false }); }
    if (lv === MAX_LV) l.manor = { y: instant ? 0 : 3.2, vy: 0, s: instant ? 1 : 0.01, hit: instant, dead: false }; else if (l.manor) l.manor.dead = true;
  }
  const fall = (o, dt, l, big) => {
    o.s = o.dead ? o.s - dt * 5 : Math.min(1, o.s + dt * 6);
    if (o.y > 0 || o.vy) { o.vy -= 34 * dt; o.y += o.vy * dt; if (o.y <= 0) { o.y = 0; if (!o.hit) { o.hit = true; const p = o.x === undefined ? homeSpot(l.i, 0, 1) : o; bits.dust(p.x, p.z, big ? 9 : 5, big ? 1.3 : 0.8); bits.hoop(p.x, p.z, big ? 1.7 : 0.9, '#fff6d0', 0.4); on.thud?.(big); } o.vy = Math.abs(o.vy) > 3 ? -o.vy * 0.28 : 0; } }
    return !o.dead && (o.s < 1 || o.y > 0 || o.vy !== 0);
  };
  function drawLots(dt) {
    if (!lotsLive) return false; let busy = false, a = 0, b = 0, c = 0;
    for (const [i, l] of lots) {
      const p = spot(i, 1.0), ry = outward(i); l.vel += ((l.gone ? -0.4 : 1) - l.rise) * 190 * dt - l.vel * 15 * dt; l.rise += l.vel * dt; if (Math.abs(l.vel) > 0.01 || (l.gone && l.rise > 0)) busy = true;
      if (l.gone && l.rise <= 0.02) { lots.delete(i); continue; }
      const k = Math.max(0.02, l.rise); QA.setFromAxisAngle(UP, ry); M.compose(VA.set(p.x, -0.1 + 0.17 * k, p.z), QA, VB.set(Math.min(1, 0.4 + 0.6 * k), k, 1)); strips.setMatrixAt(a, M); strips.setColorAt(a++, COL.set(l.color));
      const alive = l.homes.filter((h) => !h.dead).length; let n = 0; COL.set(TILES[i].color);
      for (const h of l.homes) {
        if (!h.dead) { const t = homeSpot(i, n++, alive); h.x = lerp(h.x, t.x, 1 - Math.exp(-dt * 10)); h.z = lerp(h.z, t.z, 1 - Math.exp(-dt * 10)); if (Math.abs(h.x - t.x) + Math.abs(h.z - t.z) > 0.004) busy = true; }
        if (fall(h, dt, l) || h.dead) busy = true; if (h.s <= 0) continue;
        const q = h.hit && h.vy ? 1 : 1 + Math.min(0.25, Math.abs(h.vy) * 0.012); M.compose(VA.set(h.x, h.y, h.z), QA, VB.set(h.s / Math.sqrt(q), h.s * q, h.s / Math.sqrt(q))); houses.setMatrixAt(b, M); houses.setColorAt(b++, COL);
      }
      l.homes = l.homes.filter((h) => h.s > 0);
      if (l.manor) { const m = l.manor; if (fall(m, dt, l, true) || m.dead) busy = true; if (m.s <= 0) l.manor = null; else { const t = homeSpot(i, 0, 1); M.compose(VA.set(t.x, m.y, t.z), QA, VB.setScalar(m.s)); manors.setMatrixAt(c, M); manors.setColorAt(c++, COL); } }
      if (l.gone) for (const h of [...l.homes, l.manor].filter(Boolean)) h.dead = true;
    }
    for (const [m, n] of [[strips, a], [houses, b], [manors, c]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    lotsLive = busy; return true;
  }

  // cobrou aluguel: a faixa e as casinhas pulam
  const nudge = (i) => { const l = lots.get(i); if (!l) return; l.vel += 9; for (const h of [...l.homes, l.manor]) if (h && !h.dead) { h.vy = 4.6; h.y = Math.max(h.y, 0.001); h.hit = true; } lotsLive = true; };

  /* ---- peças do tabuleiro ---- */
  const pieces = new Map(), SOLO = 0.86, SLOTS = [[-0.52, -0.24], [-0.52, 0.24], [-0.08, -0.24], [-0.08, 0.24], [0.36, -0.24], [0.36, 0.24]];
  const restAt = (i) => spot(i, i % 10 ? -0.44 : -0.25); let turnId = null;
  const STAND = [[0, 0, 0], [0, 0, 0], [0.12, 0, 0.09], [-0.12, 0, -0.09], [0, 0, 0], [0, 0, 0]];
  const setPose = (mat, rows) => rows.forEach((v, i) => mat.uniforms.rot.value[i].set(v[0], v[1], v[2]));
  const mesh = (g, m) => new T.Mesh(g, m), tokenGeo = [], plinthGeo = [];
  function makePiece(p) {
    const g = new T.Group(); g.rotation.order = 'YXZ'; let fig = null;
    if (p.skin) { g.add(mesh(plinthGeo[p.tok] ||= plinthGeometry(p.tok), enamel)); fig = mesh(figureOf(p.skin), figureMaterial(skinTexture(p.skin))); fig.scale.setScalar(0.034); fig.position.y = 0.08; fig.rotation.y = Q; setPose(fig.material, STAND); g.add(fig); } else g.add(mesh(tokenGeo[p.tok] ||= tokenGeometry(p.tok), enamel));
    live.add(g); return { id: p.id, tok: p.tok, skin: p.skin || null, g, fig, x: 0, z: 0, y: 0, ry: 0, s: SOLO, sx: 1, sy: 1, tilt: 0, sink: 0, busy: false, pos: -1, swing: 0 };
  }
  const freeFigure = (fig) => { if (!fig) return; fig.material.uniforms.map.value.dispose(); fig.material.dispose(); };
  function place(P) { P.g.position.set(P.x, P.y - P.sink, P.z); P.g.rotation.set(0, P.ry, P.tilt); P.g.scale.set(P.s * P.sx, P.s * P.sy, P.s * P.sx); if (P.fig) { const u = P.fig.material.uniforms.rot.value, w = P.swing; u[2].x = 0.12 - w * 0.9; u[3].x = -0.12 + w * 0.9; u[4].x = w * 0.75; u[5].x = -w * 0.75; } }
  // lista: [{ id, tok, skin, pos, out, stuck }]
  function layout(list, nowId, instant = false) {
    turnId = nowId; const at = {};
    for (const [id, P] of pieces) if (!list.some((p) => p.id === id && !p.out && p.tok === P.tok && (p.skin || null) === P.skin)) { live.remove(P.g); freeFigure(P.fig); pieces.delete(id); }
    for (const p of list) if (!p.out) (at[p.pos] ||= []).push(p);
    for (const pos in at) at[pos].forEach((p, n) => {
      let P = pieces.get(p.id), fresh = false; if (!P) { P = makePiece(p); pieces.set(p.id, P); fresh = true; } if (P.busy) return;
      const solo = at[pos].length === 1, i = +pos, q = solo ? restAt(i) : spot(i, SLOTS[n][0] + (i % 10 ? 0 : 0.12), SLOTS[n][1] * (i % 10 ? 1 : 1.5)), to = { x: q.x, z: q.z, s: solo ? SOLO : 0.6, ry: heading(i), sink: p.stuck ? 0.13 : 0, tilt: p.stuck ? 0.2 : 0 };
      const goal = `${i}|${to.x.toFixed(2)}|${to.z.toFixed(2)}|${to.s}|${to.sink}`; P.pos = i; if (!instant && !fresh && P.goal === goal) return; P.goal = goal; if (fresh || instant) { Object.assign(P, to, { y: 0, sx: 1, sy: 1 }); return; }
      if (Math.abs(P.x - to.x) + Math.abs(P.z - to.z) + Math.abs(P.s - to.s) + Math.abs(P.sink - to.sink) + Math.abs(near0(P.ry - to.ry)) < 0.01) return;
      const a = { ...P }, dr = near0(to.ry - P.ry); tween(260, (t) => { if (P.busy) return; for (const k of ['x', 'z', 's', 'sink', 'tilt']) P[k] = lerp(a[k], to[k], t); P.ry = a.ry + dr * t; }, ease.inOut);
    });
    wake();
  }
  function settle(P, power = 0.26) { tween(340, (t) => { const k = Math.exp(-5 * t) * Math.cos(t * 13) * power * (1 - t); P.sy = 1 - k; P.sx = 1 + k * 0.55; }); }
  // jeito de andar de cada peça: altura do pulo e balanço. Jumento trota, moto quase não sai do chão, jangada gingando...
  const GAIT = [[0.6, 0.05], [0.24, 0.1], [0.34, 0.16], [0.52, 0.12], [0.62, 0.06], [0.7, 0.03]];
  // anda casa por casa. onStep(k, casa) é chamado a cada pisada.
  function walk(id, from, n, ms, onStep) {
    const P = pieces.get(id); if (!P) return Promise.resolve();
    P.busy = true; P.goal = ''; P.sink = P.tilt = 0; const dir = Math.sign(n), count = Math.abs(n), pts = [{ x: P.x, z: P.z, ry: P.ry, s: P.s }], [hop, swing] = P.fig ? [0.56, 0] : GAIT[P.tok]; let at = -1;
    for (let k = 1; k <= count; k++) { const i = (from + dir * k + 80) % N, q = restAt(i); pts.push({ i, x: q.x, z: q.z, s: SOLO, ry: heading(i) + (dir < 0 ? Math.PI : 0) }); }
    const step = (k) => { const p = pts[k]; bits.dust(p.x, p.z, 2, 0.6); onStep?.(k, p.i); };
    return tween(count * ms, (t) => {
      const s = Math.min(t * count, count - 1e-6), k = Math.floor(s), f = s - k, a = pts[k], b = pts[k + 1]; while (at < k) { if (at >= 0) step(at + 1); at++; }
      const e = ease.inOut(f), low = Math.max(0, 1 - f / 0.17) * 0.17 + Math.max(0, (f - 0.87) / 0.13) * 0.1, up = Math.sin(f * Math.PI);
      P.x = lerp(a.x, b.x, e); P.z = lerp(a.z, b.z, e); P.s = lerp(a.s, b.s, e); P.y = up * hop; P.tilt = up * swing * (k % 2 ? 1 : -1); P.sy = 1 - low + up * 0.09; P.sx = 1 + low * 0.55 - up * 0.04; P.ry = a.ry + near0(b.ry - a.ry) * Math.min(1, f * 2); P.swing = up * (k % 2 ? 1 : -1);
    }).then(() => { const p = pts[count]; Object.assign(P, { x: p.x, z: p.z, y: 0, s: SOLO, swing: 0, sx: 1, sy: 1, tilt: 0, pos: p.i, busy: false }); if (dir < 0) { const a = P.ry; tween(260, (t) => { P.ry = a - Math.PI * t; }, ease.inOut); } step(count); settle(P); });
  }
  // trajeto comprido: desliza de uma vez, inclinado na curva
  function glide(id, from, n) {
    const P = pieces.get(id); if (!P) return Promise.resolve();
    P.busy = true; P.goal = ''; P.sink = P.tilt = 0; const dir = Math.sign(n), count = Math.abs(n), pts = [{ x: P.x, z: P.z, ry: P.ry }]; let puff = 0;
    for (let k = 1; k <= count; k++) { const i = (from + dir * k + 80) % N, q = restAt(i); pts.push({ i, x: q.x, z: q.z, ry: heading(i) + (dir < 0 ? Math.PI : 0) }); }
    return tween(520 + count * 36, (t) => {
      const s = Math.min(t * count, count - 1e-6), k = Math.floor(s), f = s - k, a = pts[k], b = pts[k + 1], turn = near0(b.ry - a.ry), hop = Math.min(1, t * 9, (1 - t) * 9);
      P.x = lerp(a.x, b.x, f); P.z = lerp(a.z, b.z, f); P.ry = a.ry + turn * f; P.y = hop * (0.3 + Math.sin(clock.t / 55) * 0.03); P.s = lerp(P.s, SOLO, 0.2); P.sx = 1 + hop * 0.05; P.sy = 1 - hop * 0.04; P.swing = hop * 0.55;
      if (s - puff > 0.7) { puff = s; bits.dust(P.x, P.z, 1, 0.75); }
    }, ease.inOut).then(() => { const p = pts[count]; Object.assign(P, { x: p.x, z: p.z, y: 0, s: SOLO, swing: 0, sx: 1, sy: 1, ry: heading(p.i), pos: p.i, busy: false }); bits.dust(P.x, P.z, 6); settle(P); });
  }
  // salto direto, em arco (atoleiro)
  function leap(id, to) {
    const P = pieces.get(id); if (!P) return Promise.resolve(); P.busy = true; P.goal = ''; const a = { x: P.x, z: P.z, ry: P.ry, s: P.s }, q = restAt(to), dr = near0(heading(to) - P.ry) + Math.PI * 2;
    return tween(820, (t) => { P.x = lerp(a.x, q.x, t); P.z = lerp(a.z, q.z, t); P.y = Math.sin(t * Math.PI) * 3.1; P.ry = a.ry + dr * ease.inOut(t); P.s = lerp(a.s, SOLO, t); P.swing = Math.sin(t * 22) * 0.8; }).then(() => { Object.assign(P, { x: q.x, z: q.z, y: 0, ry: heading(to), s: SOLO, swing: 0, pos: to, busy: false }); settle(P, 0.4); });
  }
  const mud = (id) => { const P = pieces.get(id); if (!P) return; bits.splash(P.x, P.z, 16, '#7a4a26'); const a = P.sink; tween(380, (t) => { P.sink = lerp(a, 0.13, t); P.tilt = 0.2 * t; }, ease.out); };
  // sai da lama com um pulo
  const unmud = (id) => { const P = pieces.get(id); if (!P) return Promise.resolve(); P.busy = true; P.goal = ''; bits.splash(P.x, P.z, 12, '#7a4a26'); const a = P.sink; return tween(460, (t) => { P.sink = lerp(a, 0, Math.min(1, t * 3)); P.tilt = 0.2 * (1 - t); P.y = Math.sin(t * Math.PI) * 0.95; P.ry += 0.02; }).then(() => { P.busy = false; P.y = 0; P.tilt = 0; settle(P); }); };
  const topple = (id) => { const P = pieces.get(id); if (!P) return Promise.resolve(); P.busy = true; return tween(900, (t) => { P.tilt = ease.in(Math.min(1, t * 1.9)) * Q; P.sink = Math.max(0, t - 0.55) * 1.6; P.s = SOLO * (1 - Math.max(0, t - 0.6) * 2.4); }).then(() => { bits.dust(P.x, P.z, 10, 1.2); }); };

  // começo da partida: a peça cai de cima
  const drop = (id) => { const P = pieces.get(id); if (!P) return Promise.resolve(); P.g.visible = true; P.busy = true; return tween(420, (t) => { P.y = (1 - t * t) * 5.5; }).then(() => { P.y = 0; P.busy = false; bits.dust(P.x, P.z, 6); settle(P, 0.36); }); };
  const hidePieces = () => { for (const P of pieces.values()) P.g.visible = false; };

  // aro no chão mostrando de quem é a vez
  const auraMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new T.Color('#fff200') }, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float t, k; uniform vec3 c; varying vec2 v; void main(){ float r = length(v), p = fract(t * .55), a = smoothstep(.56, .60, r) * smoothstep(.76, .71, r) + smoothstep(.09, .0, abs(r - .62 - p * .36)) * (1. - p) * .8; gl_FragColor = vec4(c, a * k);\n#include <colorspace_fragment>\n}' });
  const aura = mesh(lay(1.9, 1.9), auraMat); aura.renderOrder = 4; live.add(aura); const auraNow = { x: 0, z: 0, s: 1, k: 0 };
  function drawPieces(dt, t) {
    const at = pieces.get(turnId), P = at?.g.visible ? at : null, k = 1 - Math.exp(-dt * 9);
    if (P) { if (auraNow.k < 0.02) { auraNow.x = P.x; auraNow.z = P.z; } const f = P.busy ? 1 : k; auraNow.x = lerp(auraNow.x, P.x, f); auraNow.z = lerp(auraNow.z, P.z, f); auraNow.s = lerp(auraNow.s, P.s, k); }
    auraNow.k = lerp(auraNow.k, P ? (P.busy ? 0.35 : 1) : 0, k); aura.visible = auraNow.k > 0.02; aura.position.set(auraNow.x, 0.013, auraNow.z); aura.scale.setScalar(auraNow.s); auraMat.uniforms.t.value = t; auraMat.uniforms.k.value = auraNow.k;
    for (const o of pieces.values()) {
      if (!o.g.visible) continue;
      const idle = o === P && !o.busy && !calm && !o.sink; if (idle) o.y = Math.abs(Math.sin(t * 2.5)) * 0.11; else if (!o.busy && o.y > 0) o.y = Math.max(0, o.y - dt * 1.2);
      place(o); if (!o.sink) shadows.put(o.x, o.z, 1.05 * o.s, o.y);
    }
  }

  /* ---- jogadores sentados ---- */
  // Lugares sempre dos dois lados da tela (em cima e embaixo, no celular em pé), na ordem da rodada, em sentido horário.
  // Quando a mesa gira, o pessoal gira junto com a câmera e ninguém tampa o tabuleiro.
  const seats = new Map(); let crowd = 0, crowdOf = 6, duck = 0, nextFidget = 4000;
  function bench(n, count) {
    const left = Math.ceil(count / 2), L = n < left, m = L ? left : count - left, k = L ? n : n - left, z = (k - (m - 1) / 2) * (m > 2 ? 4.5 : 6) * (L ? -1 : 1), x = (L ? -1 : 1) * (11 - (Math.abs(z) / 4.5) ** 2 * 0.45);
    return portraitNow() ? [-z, x] : [x, z];
  }
  let benchKey = '';
  function placeCrowd() {
    let n = 0, key = ''; const c = Math.cos(crowd), q = Math.sin(crowd);
    for (const s of seats.values()) { const e = 1 + s.off * 0.4; s.x = (s.bx * c + s.bz * q) * e; s.z = (-s.bx * q + s.bz * c) * e; s.yaw = Math.atan2(-s.x, -s.z); s.g.rotation.y = s.yaw; s.g.position.x = s.x; s.g.position.z = s.z; if (!s.off) { key += `${s.x.toFixed(2)},${s.z.toFixed(2)};`; stools.setMatrixAt(n++, M.makeRotationY(s.yaw).setPosition(s.x, -duck * 8, s.z)); } }
    key += duck.toFixed(2); if (key === benchKey) return; benchKey = key; stools.count = duck > 0.98 ? 0 : n; stools.instanceMatrix.needsUpdate = true; stale();
  }
  const POSE = {
    idle: { body: 0.05, head: 0.12, a: [-1.42, -1.42], z: 0.04 }, turn: { body: 0.17, head: -0.02, a: [-1.56, -1.56], z: 0.02 },
    think: { body: 0.12, head: 0.2, a: [-2.35, -1.42], z: 0.3 }, lean: { body: -0.16, head: -0.05, a: [-0.9, -0.9], z: 0.12 }, peek: { body: 0.34, head: -0.1, a: [-1.62, -1.62], z: 0.08 }, wave: { body: 0, head: -0.12, a: [-2.95, -1.42], z: -0.2 },
    happy: { body: -0.1, head: -0.3, a: [-2.85, -2.85], z: -0.34 }, laugh: { body: 0.1, head: -0.25, a: [-1.1, -1.1], z: -0.25 }, sad: { body: 0.36, head: 0.5, a: [-1.7, -1.7], z: -0.1 }, load: { body: -0.04, head: 0, a: [-2.3, -1.42], z: 0.05 }, toss: { body: 0.34, head: 0.05, a: [-1.15, -1.42], z: 0 }, clap: { body: 0, head: -0.1, a: [-1.7, -1.7], z: -0.42 },
  };
  function sit(list) {
    for (const [id, s] of seats) { const p = list.find((q) => q.id === id); if (!p || p.out || s.url !== (p.skin || plainSkin(p.tok, COLORS[p.tok])).url) { s.g.removeFromParent(); freeFigure(s.fig); seats.delete(id); stale(); } }
    crowdOf = list.length;
    list.forEach((p, n) => {
      if (p.out) return; const old = seats.get(p.id), [bx, bz] = bench(n, crowdOf);
      if (old) { if (old.n !== n || old.of !== crowdOf) { const a = [old.bx, old.bz]; old.n = n; old.of = crowdOf; tween(420, (t) => { old.bx = lerp(a[0], bx, t); old.bz = lerp(a[1], bz, t); placeCrowd(); }, ease.inOut); } return; }
      const skin = p.skin || plainSkin(p.tok, COLORS[p.tok]), g = new T.Group(), fig = mesh(figureOf(skin, true), figureMaterial(skinTexture(skin), !skin.wear, !software));
      fig.scale.setScalar(0.215); fig.position.y = -2.15; g.add(fig); g.position.y = -2.12; live.add(g);
      seats.set(p.id, { url: skin.url, n, of: crowdOf, bx, bz, off: 0, g, fig, x: 0, z: 0, yaw: 0, mood: 'idle', until: 0, v: { body: 0, head: 0, a0: -1.4, a1: -1.4, z: 0, turn: 0, y: 0 }, vy: 0, phase: n * 1.7 });
    });
    placeCrowd(); wake();
  }
  // quebrou: levanta da mesa e vai embora
  const leave = (id) => { const s = seats.get(id); if (!s) return Promise.resolve(); s.mood = 'sad'; s.until = 1e15; return tween(1100, (t) => { s.off = Math.max(0, t - 0.25) / 0.75; placeCrowd(); s.sinkY = -ease.in(s.off) * 7; }, ease.inOut); };
  const mood = (id, name, ms = 900) => { const s = seats.get(id); if (!s) return; s.mood = name; s.until = clock.t + ms; if (name === 'happy' || name === 'hop') s.vy = 5.2; };
  // Sem placa de vídeo: boneco que ficou quieto entra na foto do cenário e não custa mais nada. Mexeu, volta a ser vivo.
  function doze(s, v) {
    const k = `${v.body.toFixed(3)}${v.head.toFixed(3)}${v.turn.toFixed(3)}${v.a0.toFixed(3)}${v.a1.toFixed(3)}${v.z.toFixed(3)}${v.y.toFixed(3)}${s.off}${s.x.toFixed(2)}${s.z.toFixed(2)}${duck.toFixed(2)}`, same = k === s.poseKey; s.poseKey = k; s.calm = same ? s.calm + 1 : 0;
    if (s.asleep && !same) { s.asleep = false; live.add(s.g); stale(); } else if (!s.asleep && s.calm > 14 && duck < 0.01) { s.asleep = true; stage.add(s.g); s.g.updateMatrixWorld(true); stale(); } else if (!same || !s.asleep) wake(1);
  }
  function drawSeats(dt, t) {
    const P = shows.on ? { x: 0, z: 0 } : pieces.get(turnId), k = 1 - Math.exp(-dt * 10);
    // de perto, o pessoal se abaixa pra não tampar a vista
    const low = rig.close ? 1 : 0; if (Math.abs(duck - low) > 0.002) { duck += (low - duck) * (1 - Math.exp(-dt * 13)); if (Math.abs(duck - low) <= 0.002) duck = low; placeCrowd(); wake(); }
    if (alive && clock.t > nextFidget && !rig.show && !rig.home) { nextFidget = clock.t + rnd(2600, 5200); const l = [...seats].filter(([id, s]) => s.mood === 'idle' && !s.off); if (l.length) { const [id, s] = l[Math.floor(Math.random() * l.length)]; s.mood = id === turnId ? 'think' : ['think', 'lean', 'peek', 'lean'][Math.floor(Math.random() * 4)]; s.until = clock.t + rnd(1300, 2400); } }
    for (const [id, s] of seats) {
      if (s.mood !== 'idle' && clock.t > s.until) s.mood = 'idle';
      const q = POSE[s.mood === 'idle' && id === turnId ? 'turn' : s.mood] || POSE.idle, v = s.v, br = alive ? Math.sin(t * 1.7 + s.phase) : 0;
      v.body = lerp(v.body, q.body + br * 0.018 + (s.mood === 'laugh' ? Math.sin(t * 19) * 0.09 : 0), k); v.head = lerp(v.head, q.head - br * 0.02, k); v.a0 = lerp(v.a0, q.a[0], k); v.a1 = lerp(v.a1, q.a[1], k); v.z = lerp(v.z, q.z + (s.mood === 'clap' ? Math.sin(t * 22) * 0.22 : s.mood === 'wave' ? Math.sin(t * 13) * 0.25 : 0), k);
      // todo mundo olha pra peça que está jogando (sem placa de vídeo, só o dono dela)
      const look = P && (!software || id === turnId) ? clamp(near0(Math.atan2(P.x - s.x, P.z - s.z) - s.yaw), -0.95, 0.95) * 0.85 : 0; v.turn = lerp(v.turn, look, 1 - Math.exp(-dt * 5));
      if (s.vy || v.y > 0) { s.vy -= 26 * dt; v.y += s.vy * dt; if (v.y <= 0) { v.y = 0; s.vy = 0; } }
      const u = s.fig.material.uniforms.rot.value; u[0].set(v.body, 0, 0); u[1].set(v.head, v.turn, 0); u[2].set(v.a0, 0, -v.z); u[3].set(v.a1, 0, v.z); u[4].set(-Q, 0.05, 0); u[5].set(-Q, -0.05, 0); s.g.position.y = -2.12 + v.y + (s.sinkY || 0);
      if (software) doze(s, v);
      if (duck > 0.001) s.g.position.y -= duck * 8; s.g.visible = duck < 0.98 && (!rig.show || cam.position.distanceTo(VA.set(s.x, 2, s.z)) > 11.5);
    }
  }

  /* ---- dados ---- */
  const dieGeo = dieGeometry(); let diceSize = 1; const dice = [0, 1].map((i) => { const m = mesh(dieGeo, enamel); m.position.set(i ? 1.1 : -1.1, DIE / 2, 2.7); live.add(m); return m; });
  let shaking = null;
  const hand = (id) => { const s = seats.get(id); return s ? VA.set(s.x, 0, s.z).multiplyScalar(0.72).setY(1.9).clone() : new T.Vector3(3, 1.9, 6); };
  const faceUp = (n, yaw) => new T.Quaternion().setFromAxisAngle(UP, yaw).multiply(new T.Quaternion().setFromUnitVectors(VB.set(...NORMAL[n]), UP));
  // pega os dados e fica chacoalhando até o resultado chegar
  function shake(id) { if (shaking) return; const to = hand(id); mood(id, 'load', 9000); shaking = { to, from: dice.map((d) => d.position.clone()), t0: clock.t }; }
  function drawShake(t) {
    if (!shaking) return false; const k = ease.out(clamp((clock.t - shaking.t0) / 240, 0, 1));
    dice.forEach((d, i) => { const w = t * 26 + i * 2.6; d.position.lerpVectors(shaking.from[i], shaking.to, k); d.position.x += Math.sin(w) * 0.42 * k + (i ? 0.45 : -0.45) * k; d.position.y += Math.cos(w * 1.3) * 0.34 * k + Math.sin(k * Math.PI) * 1.2; d.position.z += Math.cos(w * 0.9) * 0.3 * k; d.rotation.x += 0.23; d.rotation.z += 0.19; });
    return true;
  }
  // onBounce(força) toca o som a cada quique
  async function throwDice(id, vals, onBounce) {
    if (!shaking) { shake(id); await wait(260); }
    shaking = null; mood(id, 'toss', 700); if (rig.close) look(...view(0, 2.4), 1.12);
    await Promise.all(dice.map((d, i) => {
      const start = d.position.clone(), [ex, ez] = view((i ? 1 : -1) * rnd(0.85, 1.45), rnd(2.2, 2.95)), end = new T.Vector3(ex, DIE / 2, ez), qf = faceUp(vals[i], rig.want.a + rnd(-0.7, 0.7)), axis = new T.Vector3(end.z - start.z, rnd(-1.5, 1.5), start.x - end.x).normalize(), sp = new T.Quaternion(); let beat = 0;
      return tween(2100 + i * 180, (t) => {
        const e = 1 - (1 - t) ** 3, w = t * 3.5, u = Math.min(1, w * 2); d.position.lerpVectors(start, end, e); d.position.y = w < 0.5 ? lerp(start.y, DIE / 2, u * u) + u * (1 - u) * 2.6 : DIE / 2 + Math.abs(Math.cos(w * Math.PI)) * (1 - t) ** 2.2 * 3.2;
        d.quaternion.copy(sp.setFromAxisAngle(axis, -((1 - t) ** 2) * 17)).multiply(qf); const b = Math.floor(w + 0.5); if (b > beat) { beat = b; const p = (1 - t) ** 1.3; onBounce?.(p); if (p > 0.15) bits.dust(d.position.x, d.position.z, 3, 0.8 * p + 0.3); }
      });
    }));
  }
  const letGo = (vals) => { if (!shaking) return; shaking = null; restDice(vals); };
  const restDice = (vals) => { if (!shaking) dice.forEach((d, i) => { const [x, z] = view(i ? 1.1 : -1.1, 2.7); d.position.set(x, DIE / 2, z); d.quaternion.copy(faceUp(vals[i], rig.want.a + (i ? 0.3 : -0.25))); }); wake(); };
  const diceSpot = () => VA.addVectors(dice[0].position, dice[1].position).multiplyScalar(0.5);

  /* ---- moedas voando ---- */
  const coinMesh = batch(coinGeometry(), 28, clay(0.9)), coins = [];
  // de onde sai ou chega o dinheiro: um jogador, uma casa ou o meio do tabuleiro (banco)
  const purse = (w) => { if (w && w.id && seats.has(w.id)) { const s = seats.get(w.id); return new T.Vector3(s.x * 0.86, 1.1, s.z * 0.86); } if (w && w.tile !== undefined) { const p = spot(w.tile); return new T.Vector3(p.x, 0.25, p.z); } return new T.Vector3(0, 0.2, 0); };
  function pay(from, to, value, onCoin) {
    const a = purse(from), b = purse(to), n = clamp(Math.round(Math.sqrt(value) / 1.6), 3, 10), far = a.distanceTo(b); if (document.hidden) return Promise.resolve();
    for (let i = 0; i < n; i++) coins.push({ a, b, t0: clock.t + i * 48, ms: 520 + far * 16, h: 1.7 + far * 0.13 + rnd(-0.2, 0.5), ox: rnd(-0.4, 0.4), oz: rnd(-0.4, 0.4), spin: rnd(9, 16), last: i === n - 1, onCoin });
    return wait(520 + far * 16 + n * 48);
  }
  function drawCoins() {
    let c = 0;
    for (let i = 0; i < coins.length; i++) {
      const o = coins[i], t = (clock.t - o.t0) / o.ms; if (t < 0) continue;
      if (t >= 1) { coins.splice(i--, 1); o.onCoin?.(); bits.spark(o.b.x + o.ox * 0.4, o.b.y + 0.2, o.b.z + o.oz * 0.4, 2, '#fff3b0', 0.7); continue; }
      if (c >= 28) continue; const e = ease.inOut(t); VA.lerpVectors(o.a, o.b, e); VA.x += o.ox; VA.z += o.oz; VA.y += Math.sin(t * Math.PI) * o.h; QA.setFromAxisAngle(VB.set(o.oz, 0.2, -o.ox).normalize(), t * o.spin); const s = Math.min(1, t * 7, (1 - t) * 9); M.compose(VA, QA, VB.setScalar(s * 1.1)); coinMesh.setMatrixAt(c++, M);
    }
    if (coinMesh.count || c) { coinMesh.count = c; coinMesh.instanceMatrix.needsUpdate = true; } return coins.length > 0;
  }

  /* ---- carta da Matutage: sai do baralho, vira e mostra o efeito ---- */
  const frontTex = paint(256, 360, () => {}, { aniso }), card = new T.Group(), cg = new T.PlaneGeometry(1.1, 1.55); card.add(mesh(cg, basic({ map: backTex })), mesh(cg.clone().rotateY(Math.PI), basic({ map: frontTex }))); card.visible = false; card.children.forEach((m) => { m.renderOrder = 8; }); live.add(card);
  async function drawCard(big, small, tone, hold = 1500) {
    const x = frontTex.userData.x, c = { good: '#0b8a3d', bad: '#cf2a14', info: '#0a6fb8' }[tone]; x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 256, 360); x.fillStyle = c; x.fillRect(0, 0, 256, 88); x.fillRect(0, 344, 256, 16); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `400 32px ${SLAB.f}`; x.fillText('MATUTAGE', 128, 47);
    if (art.fofoca) x.drawImage(art.fofoca, 76, 104, 104, 104); x.fillStyle = c; let z = 78; do { x.font = `400 ${z}px ${SLAB.f}`; z -= 3; } while (x.measureText(big).width > 226 && z > 20); x.fillText(big, 128, 254); x.fillStyle = '#3a2a1e'; z = 27; do { x.font = `700 ${z}px Barlow, sans-serif`; z -= 1; } while (x.measureText(small).width > 232 && z > 12); x.fillText(small, 128, 314); frontTex.needsUpdate = true;
    const a = deckAt.clone().setY(0.3), qa = new T.Quaternion().setFromEuler(new T.Euler(-Q, deckTurn, 0, 'YXZ')), near = rig.close, f = rig.now;
    const b = near ? new T.Vector3(f.x, 0, f.z).lerp(cam.position, 0.34) : new T.Vector3(deckAt.x * 0.72, 1.9, deckAt.z * 0.62); if (near) { const [dx, dz] = view(portrait ? 0 : 1.7, -0.5); b.x += dx; b.z += dz; }
    const sb = near ? (portrait ? 0.95 : 1.15) : portrait ? 2.1 : 1.75, qb = cam.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(UP, Math.PI)); card.visible = true;
    await tween(560, (t) => { const e = ease.inOut(t); card.position.lerpVectors(a, b, e); card.position.y += Math.sin(t * Math.PI) * 0.8; card.quaternion.slerpQuaternions(qa, qb, ease.back(clamp(t * 1.05, 0, 1))); card.scale.setScalar(lerp(1, sb, ease.out(t))); });
    await tween(hold, (t) => { card.position.copy(b); card.position.y += Math.sin(t * 5) * 0.05; });
    tween(380, (t) => { const e = ease.in(t); card.position.lerpVectors(b, a, e); card.quaternion.slerpQuaternions(qb, qa, e); card.scale.setScalar(lerp(sb, 0.9, e)); }).then(() => { card.visible = false; });
  }
  // escritura voando da casa pra mão de quem comprou
  const deedMat = clay(0.3), deeds = [0, 1, 2].map(() => { const m = new T.InstancedMesh(new Kit().add(box(0.62, 0.04, 0.9), '#ffffff', undefined, undefined, undefined, 1).add(box(0.5, 0.05, 0.5), '#fff8e6', [0, 0, 0.12]).done(), deedMat, 1); m.setColorAt(0, new T.Color('#fff')); m.setMatrixAt(0, new T.Matrix4()); m.visible = false; m.frustumCulled = false; live.add(m); return m; });
  function deed(i, id) {
    const m = deeds.find((d) => !d.visible); if (!m || !seats.has(id)) return Promise.resolve(); const p = spot(i), a = new T.Vector3(p.x, 0.2, p.z), b = purse({ id }), y = outward(i); m.setColorAt(0, new T.Color(TILES[i].color || '#fff')); m.instanceColor.needsUpdate = true; m.visible = true;
    return tween(720, (t) => { m.position.lerpVectors(a, b, ease.inOut(t)); m.position.y += Math.sin(t * Math.PI) * 2.4; m.rotation.set(t * 6.283, y + t * 2, 0); m.scale.setScalar(Math.min(1.25, t * 6, (1 - t) * 5 + 0.1)); }).then(() => { m.visible = false; });
  }

  /* ================= câmera ================= */
  const cam = new T.PerspectiveCamera(28, 1, 1, 320); let W = 1, HH = 1, portrait = false;
  function portraitNow() { return innerWidth / innerHeight < 0.9; }
  const KEYS = ['x', 'z', 'd', 'p', 'a', 'ox', 'oy'];
  const rig = { now: { x: 0, z: 0, d: 60, p: 0.9, a: 0, ox: 0, oy: 0 }, want: { x: 0, z: 0, d: 40, p: 0.56, a: 0, ox: 0, oy: 0 }, vel: { x: 0, z: 0, d: 0, p: 0, a: 0, ox: 0, oy: 0 }, time: 0.34, close: false, flat: false, home: true, track: null, hold: false, jolt: false, show: false, spin: false, q: 0 };
  let margins = { t: 90, r: 30, b: 110, l: 30, people: true };
  // mola sem balanço: chega macio, e se o destino mudar no caminho ela só acompanha
  function moveCam(dt) {
    let moving = rig.jolt; rig.jolt = false; const w = 2 / rig.time, x = w * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    for (const k of KEYS) { const c = rig.now[k] - rig.want[k], v = rig.vel[k], eps = k === 'ox' || k === 'oy' ? 0.05 : 0.0006; if (Math.abs(c) < eps && Math.abs(v) < eps * 8) { if (c) { rig.now[k] = rig.want[k]; moving = true; } rig.vel[k] = 0; continue; } const m = (v + w * c) * dt; rig.vel[k] = (v - w * m) * ex; rig.now[k] = rig.want[k] + (c + m) * ex; moving = true; }
    if (moving) aim(cam, rig.now); return moving;
  }
  function aim(c, v) {
    const s = Math.sin(v.p); c.position.set(v.x + v.d * s * Math.sin(v.a), v.d * Math.cos(v.p), v.z + v.d * s * Math.cos(v.a)); c.up.set(0, 1, 0); if (v.p < 0.02) c.up.set(-Math.sin(v.a), 0, -Math.cos(v.a)); c.lookAt(v.x, 0, v.z);
    c.setViewOffset(W, HH, -v.ox, -v.oy, W, HH); c.updateMatrixWorld();
  }
  // acha a distância e o deslocamento pra encaixar os pontos dentro da área livre da tela
  const probeCam = new T.PerspectiveCamera(28, 1, 1, 320);
  // pts manda na largura e na altura; sides (quem está sentado) só na largura
  function frameUp(pts, sides, area, p, a) {
    const lim = (d) => { aim(probeCam, { x: 0, z: 0, d, p, a, ox: 0, oy: 0 }); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const see = (q, tall) => { VA.copy(q).project(probeCam); const X = (VA.x * W) / 2, Y = (-VA.y * HH) / 2; x0 = Math.min(x0, X); x1 = Math.max(x1, X); if (tall) { y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } }; for (const q of pts) see(q, true); for (const q of sides) see(q, false); return [x0, x1, y0, y1]; };
    const w = W - area.l - area.r, h = HH - area.t - area.b; let lo = 12, hi = 200; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2, e = lim(m); if (e[1] - e[0] <= w && e[3] - e[2] <= h) hi = m; else lo = m; }
    const e = lim(hi); return { d: hi, ox: area.l + w / 2 - W / 2 - (e[0] + e[1]) / 2, oy: area.t + h / 2 - HH / 2 - (e[2] + e[3]) / 2 };
  }
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new T.Vector3(x * 6.45, 0, z * 6.45));
  function overview(time = 0.34) {
    const p = rig.flat ? 0.001 : rig.home ? 0.74 : portrait ? 0.3 : 0.52, a = rig.want.a, sides = []; if (!portrait && !rig.home && margins.people) for (const s of seats.values()) sides.push(new T.Vector3(s.bx * Math.cos(crowd) + s.bz * Math.sin(crowd), 2.2, -s.bx * Math.sin(crowd) + s.bz * Math.cos(crowd)));
    Object.assign(rig.want, { x: 0, z: 0, p }, frameUp(corners, sides, margins, p, a)); rig.time = time; rig.close = false; rig.track = null; wake();
  }
  const view = (x, z) => { const a = rig.want.a; return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]; }; // do ponto de vista da câmera pro mundo
  const closeDist = () => { const th = Math.tan((cam.fov * Math.PI) / 360); return portrait ? 2.7 / (th * cam.aspect) : 3.9 / th; };
  function look(x, z, k = 1, time = 0.34) { const l = Math.hypot(x, z), m = l > 5.6 ? 5.6 / l : 1, free = { x: (margins.l - margins.r) / 2, y: (margins.t - margins.b) / 2 }; Object.assign(rig.want, { x: x * m, z: z * m, d: closeDist() * k, p: 0.8, ox: free.x, oy: free.y }); rig.time = time; wake(); }
  function zoomAt(x, z) { rig.close = true; rig.flat = false; rig.hold = true; look(x, z); }
  const away = () => { rig.close = false; rig.flat = false; overview(); };
  // de perto (ou no celular em pé) a câmera vai junto com a peça
  const follow = (id) => { rig.track = id; rig.hold = false; };
  function track() { const P = rig.track && pieces.get(rig.track); if (P && !rig.hold && rig.close && !rig.show) look(P.x, P.z, 1, 0.42); }

  /* ---- as seis cenas, no meio do tabuleiro ---- */
  const shows = createShows({ live, tween, bits, view: (x, z) => view(x, z) });
  let tall = 3; // altura da cena da vez, pra câmera chegar o mais perto possível
  function stageShot() {
    const w = portrait ? 2.7 : 3.15, pts = [[-w, 0, 1.5], [w, 0, 1.5], [-w, 1, -1.5], [w, 1, -1.5], [-1.2, tall, -1.2], [1.2, tall, -1.2]].map(([x, y, z]) => { const [X, Z] = view(x, z); return new T.Vector3(X, y, Z); });
    Object.assign(rig.want, { x: 0, z: 0, p: 1.0 }, frameUp(pts, [], { l: margins.l, r: margins.r, t: margins.t, b: rig.podium ? margins.b : Math.min(margins.b, 34) }, 1.0, rig.want.a)); rig.time = 0.42; wake();
  }
  async function show(key, id, sound) {
    const P = pieces.get(id); if (!P || document.hidden || !shows.keys.includes(key)) return; const close = rig.close, a = rig.want.a, c = Math.cos(a), s = Math.sin(a);
    rig.show = true; rig.flat = false; tall = shows.tall(key); stageShot(); P.busy = true; P.goal = ''; P.g.visible = false; if (!P.skin) bits.dust(P.x, P.z, 8, 1.1); tween(200, (t) => { diceSize = 1 - t; });
    const back = () => { rig.show = false; if (close) { rig.close = true; look(P.x, P.z, 1, 0.42); } else overview(0.42); tween(420, (t) => { diceSize = t; }, ease.back); };
    await shows.play(key, P.skin || plainSkin(P.tok, COLORS[P.tok]), [P.x * c - P.z * s, P.x * s + P.z * c], P.skin ? 0.47 : 0.3, a, sound, back);
    P.g.visible = true; P.busy = false; bits.dust(P.x, P.z, 6); settle(P, 0.34);
  }

  // fim de jogo: os três primeiros no pódio (null desmonta)
  function podium(list) {
    if (!list) { if (rig.podium) { shows.podium(null); rig.podium = rig.show = false; diceSize = 1; } return; }
    rig.podium = rig.show = true; rig.flat = rig.close = false; tall = 3.3; diceSize = 0; stageShot(); shows.podium(list.map((p) => p.skin || plainSkin(p.tok, COLORS[p.tok])), rig.want.a);
  }

  /* ---- toque, arrasto, roda e pinça ---- */
  const ptr = new Map(); let press = null, pinch = 0, hoverAt = -2, hoverEvt = null;
  const ground = (cx, cy) => { const b = cv.getBoundingClientRect(); VA.set(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1, 0.5).unproject(cam).sub(cam.position); const t = -cam.position.y / VA.y; return t > 0 ? [cam.position.x + VA.x * t, cam.position.z + VA.z * t] : [99, 99]; };
  const orbit = (dx, dy) => { rig.want.a = clamp(rig.want.a - dx * 0.0042, rig.q * Q - 0.75, rig.q * Q + 0.75); rig.want.p = clamp(rig.want.p - dy * 0.003, 0.001, 1.05); rig.time = 0.13; wake(); };
  const slide = (dx, dy) => { const k = (rig.now.d * Math.tan((cam.fov * Math.PI) / 360) * 2) / HH, [x, z] = view(-dx * k, (-dy * k) / Math.max(0.45, Math.cos(rig.now.p))); for (const o of [rig.want, rig.now]) { o.x = clamp(o.x + x, -6.2, 6.2); o.z = clamp(o.z + z, -6.2, 6.2); } rig.hold = true; rig.time = 0.16; rig.jolt = true; wake(); };
  const zoomBy = (f, cx, cy) => { if (rig.home || rig.show) return; if (!rig.close) { if (f < 1) { const [x, z] = ground(cx, cy); if (Math.max(Math.abs(x), Math.abs(z)) < 7.5) { zoomAt(x, z); on.zoom?.(); } } return; } const d = rig.want.d * f, n = closeDist(); if (d > n * 1.65) { away(); on.zoom?.(); return; } rig.want.d = clamp(d, n * 0.55, n * 1.65); rig.hold = true; rig.time = 0.2; wake(); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) press = { x: e.clientX, y: e.clientY, moved: false }; else { press = null; const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  cv.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') hoverEvt = e; return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && Math.abs(d - pinch) > 6) { zoomBy(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; } return; }
    if (!press || rig.home || rig.show) return; if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7) { press.moved = true; cv.classList.add('grab'); } if (press.moved) (rig.close ? slide : orbit)(dx, dy);
  });
  const lift = (e) => {
    ptr.delete(e.pointerId); cv.classList.remove('grab'); if (!press) { if (!ptr.size) pinch = 0; return; } const tap = !press.moved && e.type === 'pointerup'; press = null;
    if (tap) { const [x, z] = ground(e.clientX, e.clientY); on.tap?.(tileAt(x, z), x, z, Math.max(Math.abs(x), Math.abs(z)) <= H); } else if (!rig.close && !rig.home && !rig.show) { rig.want.a = rig.q * Q; overview(0.5); }
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('pointerleave', () => { hoverEvt = null; if (hoverAt !== -1) { hoverAt = -1; on.hover?.(-1); } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY); }, { passive: false });
  function checkHover() { if (!hoverEvt || ptr.size) return; const e = hoverEvt; hoverEvt = null; const [x, z] = ground(e.clientX, e.clientY), i = tileAt(x, z); if (i !== hoverAt || i >= 0) { hoverAt = i; on.hover?.(i, e.clientX, e.clientY); } }

  /* ================= desenho ================= */
  const BUDGET = software ? [1.3e6, 1.3e6, 1.3e6] : touch ? [1.9e6, 1.3e6, 0.8e6] : [3.3e6, 2.2e6, 1.3e6]; let level = 0, pw = 1, ph = 1, bg = null, small = null, scale = 1, cache = 0, still = 0, fine = null;
  const stale = () => { cache = 0; wake(3); };
  function resize() {
    W = holder.clientWidth || innerWidth; HH = holder.clientHeight || innerHeight; const px = Math.min(devicePixelRatio || 1, software ? 1 : 2, Math.sqrt(BUDGET[level] / (W * HH))); pw = Math.max(2, Math.round((W * px) / 2) * 2); ph = Math.max(2, Math.round((HH * px) / 2) * 2); r.setSize(pw, ph, false);
    bg?.dispose(); small?.dispose(); fine?.dispose(); small = fine = null; bg = new T.FramebufferTexture(pw, ph); bg.minFilter = bg.magFilter = T.LinearFilter;
    portrait = W / HH < 0.9; for (const c of [cam, probeCam]) { c.fov = portrait ? 36 : 28; c.aspect = W / HH; c.updateProjectionMatrix(); } aim(cam, rig.now); cache = 0; if (rig.show) stageShot(); else if (rig.close) look(rig.want.x, rig.want.z); else overview(); draw(true);
  }
  function draw(moved) {
    r.info.reset(); shot.visible = false;
    if (moved && scale < 1) { // aparelho apertado: enquanto a câmera anda, desenha menor e amplia
      const w = Math.round(pw * scale), h = Math.round(ph * scale); if (!small || small.image.width !== w) { small?.dispose(); small = new T.FramebufferTexture(w, h); small.minFilter = small.magFilter = T.LinearFilter; }
      r.setViewport(0, 0, w, h); r.clear(); r.render(stage, cam); r.copyFramebufferToTexture(small); r.setViewport(0, 0, pw, ph); if (software) { r.clear(false, true, false); paste(small, w, h); } else { r.clear(); shotMat.uniforms.map.value = small; shot.visible = true; } r.render(live, cam); cache = 0; return;
    }
    if (moved || !cache) { r.clear(); r.render(stage, cam); if (!moved) { r.copyFramebufferToTexture(bg); cache = 1; still = 0; } else cache = 0; r.render(live, cam); return; }
    if (software) { r.clear(false, true, false); paste(bg, pw, ph); r.render(live, cam); return; }
    r.clear(false, true, false); shotMat.uniforms.map.value = bg; shot.visible = true; r.render(live, cam);
  }
  const gl = r.getContext(), pasteFrom = software ? gl.createFramebuffer() : null; let pasteTex = null;
  function paste(from, w, h) {
    const t = r.properties.get(from).__webglTexture; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, pasteFrom); if (t !== pasteTex) { pasteTex = t; gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); }
    gl.blitFramebuffer(0, 0, w, h, 0, 0, pw, ph, gl.COLOR_BUFFER_BIT, w === pw ? gl.NEAREST : gl.LINEAR); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  // Câmera parada há um instante e tela de baixa densidade: refaz a foto com o dobro da resolução e reduz. Letra bem nítida.
  function refine() {
    cache = 2; if (software || pw / W > 1.6) return false; fine ||= new T.WebGLRenderTarget(pw, ph, { colorSpace: T.SRGBColorSpace, depthBuffer: true, generateMipmaps: false }); const v = rig.now; shot.visible = true; shotMat.uniforms.map.value = fine.texture;
    for (let i = 0; i < 4; i++) { const qx = i % 2, qy = i >> 1; cam.setViewOffset(W, HH, -v.ox + (qx * W) / 2, -v.oy + (qy * HH) / 2, W / 2, HH / 2); r.setRenderTarget(fine); r.clear(); r.render(stage, cam); r.setRenderTarget(null); r.setViewport((qx * pw) / 2, ((1 - qy) * ph) / 2, pw / 2, ph / 2); r.render(shrink, flat); }
    r.setViewport(0, 0, pw, ph); aim(cam, rig.now); r.copyFramebufferToTexture(bg); return true;
  }
  const flat = new T.PerspectiveCamera(), shrink = new T.Scene(), shrinkMat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: shotMat.uniforms, vertexShader: shotMat.vertexShader, fragmentShader: 'uniform sampler2D map; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(map, v).rgb, 1.);\n#include <colorspace_fragment>\n}' }), sq = new T.Mesh(new T.PlaneGeometry(2, 2), shrinkMat); sq.frustumCulled = false; shrink.add(sq);

  // Mede os quadros de verdade e só mexe na qualidade se o aparelho não acompanhar.
  const meter = { fps: 0, cpu: 0, n: 0, sum: 0, cam: 0, camN: 0, seen: 0, t0: 0 };
  function measure(raw, moved) {
    if (raw > 250) return; if (moved) { meter.cam += raw; if (++meter.camN >= 24) { const a = meter.cam / meter.camN; meter.cam = meter.camN = 0; if (a > 21 && scale > 0.5) scale = Math.max(0.5, scale - 0.25); } return; }
    meter.sum += raw; if (++meter.n < 50) return; const a = meter.sum / meter.n; meter.n = meter.sum = 0; if (a > 21 && level < 2) { level++; resize(); }
  }
  let last = 0, beat = 0, wasLive = false;
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; meter.seen++; if (now - meter.t0 > 500) { meter.fps = Math.round((meter.seen * 1000) / (now - meter.t0)); meter.seen = 0; meter.t0 = now; }
    const c0 = performance.now(), dt = Math.min(0.1, raw / 1000), sdt = dt * clock.rate; clock.t += sdt * 1000; const t = clock.t / 1000;
    if (tweens.length) { runTweens(); wake(1); } checkHover(); if (rig.track) track();
    const moved = moveCam(dt); if (rig.spin) { crowd = rig.now.a; if (Math.abs(rig.now.a - rig.want.a) < 0.001) { crowd = rig.want.a; rig.spin = false; } placeCrowd(); }
    let busy = moved || forced > 0; if (forced > 0) forced--;
    if (drawLots(sdt)) busy = true; if (glow.update(dt, t)) busy = true; if (bits.update(sdt)) busy = true; if (drawCoins()) busy = true; if (drawShake(t)) busy = true; if (shows.party(clock.t)) busy = true;
    if (!busy) { if (cache === 1 && (still += raw) > 160) busy = refine(); if (!busy && (!alive || (touch && (++beat & 1)))) { wasLive = false; return; } }
    shadows.begin(); drawPieces(sdt, t); drawSeats(sdt, t); for (const d of dice) { d.visible = diceSize > 0.02; d.scale.setScalar(Math.max(0.01, diceSize)); if (d.visible) shadows.put(d.position.x, d.position.z, 1.45 * diceSize, d.position.y - DIE / 2, 0.6); } shows.shade((x, z, size, y) => shadows.put(x, z, size, y)); shadows.end();
    draw(moved); if (moved) on.camera?.(); if (busy && wasLive) measure(raw, moved); wasLive = busy; meter.cpu = meter.cpu * 0.9 + (performance.now() - c0) * 0.1;
  }
  const alive = !software && !calm; // enfeite de fundo: respiração, peça da vez balançando

  cv.addEventListener('webglcontextrestored', () => { resize(); stale(); });
  addEventListener('resize', () => { for (const s of seats.values()) [s.bx, s.bz] = bench(s.n, s.of); placeCrowd(); on.resize?.(); resize(); on.camera?.(); });
  resize(); aim(cam, rig.now); drawPieces(0, 0); r.compile(stage, cam); r.compile(live, cam); requestAnimationFrame((t) => { last = t; frame(t); });

  /* ---- retratos das peças pra interface, feitos no mesmo contexto ---- */
  function thumbs() {
    const S = 160, rt = new T.WebGLRenderTarget(S, S, { samples: software ? 0 : 4 }), sc = new T.Scene(), c = new T.PerspectiveCamera(26, 1, 0.1, 20), buf = new Uint8Array(S * S * 4), k = document.createElement('canvas'); k.width = k.height = S; const x = k.getContext('2d'); c.position.set(1.7, 1.45, 2.35); c.lookAt(0, 0.48, 0); r.setClearColor('#000', 0);
    const out = COLORS.map((_, i) => {
      const m = mesh(tokenGeo[i] ||= tokenGeometry(i), enamel); sc.add(m); r.setRenderTarget(rt); r.clear(); r.render(sc, c); r.readRenderTargetPixels(rt, 0, 0, S, S, buf); sc.remove(m); const im = x.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let q = 0; q < S; q++) { const a = ((S - 1 - y) * S + q) * 4, b = (y * S + q) * 4, al = buf[a + 3] / 255; for (let n = 0; n < 3; n++) { const v = al ? Math.min(1, buf[a + n] / 255 / al) : 0; im.data[b + n] = (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255; } im.data[b + 3] = buf[a + 3]; }
      x.putImageData(im, 0, 0); return k.toDataURL('image/png');
    });
    r.setRenderTarget(null); rt.dispose(); r.setClearColor('#d9764a', 1); stale(); return out;
  }
  const project = (x, y, z) => { VA.set(x, y, z).project(cam); return [((VA.x + 1) * W) / 2, ((1 - VA.y) * HH) / 2]; };

  return {
    software, clock, tween, wait, wake, ease, meter, glow, bits, thumbs, sync, layout, nudge, walk, glide, leap, drop, hidePieces, mud, unmud, topple, sit, leave, mood, show, podium, shake, throwDice, restDice, letGo, diceSpot, pay, drawCard, deed, project, follow, zoomAt, away, info: r.info,
    get close() { return rig.close; }, get portrait() { return portrait; }, get quality() { return `${pw}×${ph}${scale < 1 ? ` (câmera ${Math.round(scale * 100)}%)` : ''}`; }, get dice() { return shaking ? 'shake' : 'rest'; },
    zoomTile(i) { const p = spot(i, -0.3); zoomAt(p.x, p.z); }, zoomPiece(id) { const P = pieces.get(id); rig.close = true; rig.flat = false; if (P) look(P.x, P.z); follow(id); },
    seatAt(id, y = 3.6) { const s = seats.get(id); return s ? project(s.x * 1.02, y, s.z * 1.02) : null; }, pieceAt(id, y = 1.2) { const P = pieces.get(id); return P ? project(P.x, P.y + y, P.z) : null; }, tileAtScreen(i, y = 0) { const p = spot(i); return project(p.x, y, p.z); },
    area(m) { margins = m; if (rig.show) { if (rig.podium) stageShot(); return; } if (!rig.close) overview(); else if (!rig.track) look(rig.want.x, rig.want.z); },
    turnTable() { rig.q++; face(rig.q); rig.want.a = rig.q * Q; rig.spin = true; if (!rig.close) overview(0.42); wake(); },
    fromTop() { rig.flat = !rig.flat || rig.close; rig.close = false; rig.want.a = rig.q * Q; overview(0.42); }, overview: () => { if (!rig.close) overview(0.42); },
    home(isHome) { podium(null); rig.home = isHome; rig.close = rig.flat = false; rig.q = 0; crowd = 0; rig.want.a = isHome ? -0.32 : 0; rig.now.a = near0(rig.now.a); face(0); placeCrowd(); overview(0.55); }, get flat() { return rig.flat; }, get playing() { return rig.show; },
    // deixa as cenas prontas aos poucos, sem travar nada na hora em que elas aparecem
    warm() { const todo = shows.keys.slice(), idle = window.requestIdleCallback || ((f) => setTimeout(f, 300)), next = () => { const k = todo.shift(); if (!k) return; const { g } = shows.build(k); r.compile(g, cam, live); g.traverse((o) => { const m = o.material?.map || o.material?.uniforms?.map?.value; if (m?.image) r.initTexture(m); }); idle(next); }; idle(next); },
    burst(i, n = 14, color) { const p = spot(i, -0.4); bits.spark(p.x, 0.4, p.z, n, color || '#fff3a0', 1.1); }, ripple(i, color) { glow.ripple(i, color); }, party(id) { const s = seats.get(id); for (const [x, z] of s ? [[s.x * 0.8, s.z * 0.8], [0, 0], [-4, 3], [4, 3]] : [[0, 0]]) bits.paper(x, 0.6, z, 34, COLORS); },
  };
}
