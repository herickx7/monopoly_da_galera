// As seis cenas do jogo. Elas acontecem no meio do tabuleiro, com o boneco de quem caiu na casa.
// Cada cena é uma linha do tempo: act(t) põe todo mundo no lugar certo no milissegundo t. A chave é o ícone da casa em data.js.
import * as T from './vendor/three.js';
import { ICONS, COLORS } from './data.js';
import { castSkin } from './skin.js';
import { paint, SLAB } from './board.js';
import { Kit, clay, clayMap, beam, figureMaterial, figureOf, skinTexture, coinGeometry, box, soft, cyl, ball, ring, cap, Q } from './models.js';

const U = 0.062, IN = 560, OUT = 620, TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
const soften = (t) => t * t * (3 - 2 * t), back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, out = (t) => 1 - (1 - t) ** 3;
const seg = (t, a, b, e = soften) => e(clamp((t - a) / (b - a))); // de 0 a 1 entre os instantes a e b
const boing = (t, a, size = 1, speed = 1) => (t < a ? 0 : size * Math.exp((a - t) / (260 / speed)) * Math.cos(((t - a) / 95) * speed)); // mola que vai parando
const mesh = (g, m) => new T.Mesh(g, m);

/* ---------- ator: um boneco inteiro, que corre, deita, roda e apanha ---------- */
export class Actor {
  constructor(skin, size = 1) {
    this.size = size; this.g = new T.Group(); this.g.rotation.order = 'YXZ'; this.spin = new T.Group(); this.spin.position.y = 14 * U; this.fig = mesh(figureOf(skin), figureMaterial(skinTexture(skin), !skin.wear)); this.fig.scale.setScalar(U); this.fig.position.y = -14 * U;
    this.spin.add(this.fig); this.g.add(this.spin); this.u = this.fig.material.uniforms; this.r = this.u.rot.value; this.shadow = 1.5; this.at(0, 0, 0); this.rest();
  }
  at(x, y, z, yaw = this.g.rotation.y, s = 1) { this.g.position.set(x, y, z); this.g.rotation.y = yaw; this.g.scale.setScalar(s * this.size); this.s = s; return this; }
  squash(k) { const s = this.s * this.size; this.g.scale.set(s * (1 - k * 0.5), s * (1 + k), s * (1 - k * 0.5)); return this; }
  roll(x = 0, y = 0, z = 0) { this.spin.rotation.set(x, y, z); return this; }
  // p: corpo, cabeça, giro da cabeça, braço direito e esquerdo (pra frente), abertura dos braços, pernas
  // braço levantado abre pro lado contrário do braço caído, senão ele cruza na frente do rosto
  pose(body, head, turn, aR, aL, open = 0.06, lR = 0, lL = 0) { const r = this.r, o = (a) => (a < -1.8 ? -Math.abs(open) : open); r[0].set(body, 0, 0); r[1].set(head, turn, 0); r[2].set(aR, 0, -o(aR)); r[3].set(aL, 0, o(aL)); r[4].set(lR, 0, 0); r[5].set(lL, 0, 0); return this; }
  rest(t = 0) { return this.pose(Math.sin(t / 380) * 0.02, 0, 0, 0.05, -0.05); }
  run(p, amp = 1) { const s = Math.sin(p); this.pose(0.12 * amp, -0.05, 0, -s * 1.1 * amp, s * 1.1 * amp, 0.1, s * 0.95 * amp, -s * 0.95 * amp); this.g.position.y += Math.abs(Math.cos(p)) * 0.13 * amp; return this; }
  panic(t) { return this.pose(-0.05, -0.15, Math.sin(t / 60) * 0.35, -2.7 + Math.sin(t / 45) * 0.35, -2.7 - Math.sin(t / 45) * 0.35, 0.35, Math.sin(t / 70) * 0.25, -Math.sin(t / 70) * 0.25); }
  kick(t) { const s = Math.sin(t / 62); return this.pose(0, -0.2, Math.sin(t / 130) * 0.6, -2.2 + s * 0.6, -2.2 - s * 0.6, 0.5, s * 0.8, -s * 0.8); }
  dispose() { this.u.map.value.dispose(); this.fig.material.dispose(); }
}
const extra = (name, size) => new Actor(castSkin(name), size);
const sign = (key) => { const t = paint(256, 256, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); const im = new Image(); im.onload = () => { x.drawImage(im, 34, 34, 188, 188); t.needsUpdate = true; }; im.src = `data:image/svg+xml,${encodeURIComponent(ICONS[key].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" '))}`; }); return new T.MeshBasicMaterial({ map: t, transparent: true }); };
let matte, shiny; // criados junto com a mesa, já sabendo se há placa de vídeo

const SHOWS = {
  /* ---------- Educandário: as freiras agarram, dão a volta na praça e jogam longe ---------- */
  escola: {
    ms: 3250, tall: 4.0,
    make() {
      const k = new Kit(), w = '#fff6e4', y = '#ffd34d';
      k.add(box(5, 1.7, 0.8), y, [0, 0.85, 0]).add(box(5.1, 0.16, 0.88), w, [0, 0.08, 0]).add(box(5.2, 0.12, 0.94), w, [0, 1.72, 0]).add(cyl(0.6, 0.6, 5.2, 3), '#f0483a', [0, 1.9, -0.06], [0, 0, Q], [0.62, 1, 0.8]);
      k.add(box(1.35, 2.7, 0.95), '#ffe08a', [0, 1.35, 0.06]).add(box(1.5, 0.12, 1.06), w, [0, 2.7, 0.06]).add(cyl(0.88, 0.88, 1.02, 3), '#f0483a', [0, 2.98, 0.06], [Q, 0, Math.PI], [0.95, 1, 0.5]).add(box(0.08, 0.5, 0.08), '#ffc53d', [0, 3.62, 0.06]).add(box(0.3, 0.08, 0.08), '#ffc53d', [0, 3.68, 0.06]);
      k.add(box(0.62, 1.1, 0.06), '#6b3a1c', [0, 0.55, 0.55]).add(cyl(0.31, 0.31, 0.06, 18), '#6b3a1c', [0, 1.1, 0.55], [Q, 0, 0]).add(box(1.1, 0.12, 0.5), '#e9dcc3', [0, 0.06, 0.75]).add(box(0.66, 0.62, 0.05), '#5a3b1a', [0, 2.12, 0.55]);
      for (const x of [-2.05, -1.2, 1.2, 2.05]) k.add(box(0.52, 0.72, 0.05), w, [x, 0.98, 0.41]).add(box(0.4, 0.6, 0.05), '#7fd0ee', [x, 0.98, 0.43]).add(box(0.05, 0.6, 0.06), w, [x, 0.98, 0.44]).add(box(0.4, 0.05, 0.06), w, [x, 0.98, 0.44]);
      const school = mesh(k.done(), matte), bell = mesh(new Kit().add(cyl(0.09, 0.2, 0.28, 14), '#ffc53d', [0, -0.18, 0]).add(ring(0.2, 0.03, 16, 5), '#ffdd66', [0, -0.32, 0], [Q, 0, 0]).add(ball(0.06, 8), '#8a5a20', [0, -0.36, 0]).done(), shiny);
      bell.position.set(0, 2.38, 0.66); school.add(bell); school.position.z = -1.9; return { school, bell, a: extra('freira', 0.98), b: extra('freira', 0.92) };
    },
    cues: [[60, 'bell'], [520, 'bell'], [980, 'bell'], [900, 'whoosh'], [2720, 'toss']], drip: [1150, 2650, 190],
    mark: [0, 0.75, 0],
    props(t, s, c) { const up = c.up(0, 420); s.school.scale.set(1, Math.max(0.001, up), 1); s.bell.rotation.z = Math.sin(t / 95) * 0.7 * Math.exp(-Math.max(0, t - 1500) / 700); },
    act(t, A, s) {
      const go = (t - 1080) / 1580, th = seg(t, 1080, 2660, (x) => x) * TAU * 1.5, cx = Math.sin(th) * 1.75, cz = 0.2 + Math.cos(th) * 0.55, dx = Math.cos(th) * 1.75, dz = -Math.sin(th) * 0.55, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, run = t / 62;
      const N = [[s.a, 1], [s.b, -1]], sink = seg(t, 3000, 3250);
      for (const [n, d] of N) {
        if (t < 800) { const k = seg(t, 140, 800, out); n.at(lerp(d * 0.12, d * 0.74, k), 0, lerp(-1.25, 0.75, k), d > 0 ? -0.35 - k * 0.9 : 0.35 + k * 0.9, seg(t, 100, 260)); n.run(run + d); }
        else if (t < 1080) n.at(d * 0.74, 0, 0.75, d > 0 ? lerp(-1.25, Q, seg(t, 800, 1080)) : lerp(1.25, Q, seg(t, 800, 1080)), 1).pose(-0.05, -0.2, 0, -lerp(0.6, 2.9, seg(t, 800, 1000, back)), -lerp(0.6, 2.9, seg(t, 800, 1000, back)), 0.1);
        else if (t < 2660) { n.at(cx + ux * 0.74 * d, 0, cz + uz * 0.74 * d, Math.atan2(ux, uz), 1).run(run + d, 0.9); n.r[2].set(-2.95, 0, -0.1); n.r[3].set(-2.95, 0, 0.1); }
        else { const e = Math.atan2(Math.cos(TAU * 1.5) * 1.75, 0); n.at(cx + ux * 0.74 * d, Math.abs(Math.sin(t / 90 + d)) * 0.16 * (1 - sink), cz + uz * 0.74 * d, lerp(e, 0, seg(t, 2700, 2950)), 1 - sink).pose(-0.1, -0.25, 0, -2.2 + Math.sin(t / 60) * 0.5, -2.2 + Math.sin(t / 60) * 0.5, -0.25); }
      }
      if (t < 800) { A.at(0, Math.abs(boing(t, 520, 0.5)), 0.75, 0, 1); if (t < 420) A.pose(0, 0, Math.sin(t / 90) * 0.8, 0, 0); else A.panic(t); }
      else if (t < 1080) { const k = seg(t, 800, 1080, back); A.at(0, k * 1.72, 0.75, 0, 1).roll(0, 0, -Q * k).kick(t); }
      else if (t < 2660) A.at(cx, 1.72 + Math.abs(Math.cos(run)) * 0.12, cz, Math.atan2(ux, uz) - Q, 1).roll(0, 0, -Q).kick(t);
      else { const k = clamp((t - 2660) / 590); A.at(lerp(cx, 0, k), 1.72 + Math.sin(k * Q) * 1.6, lerp(cz, 0.4, k), 0, 1).roll(-k * TAU * 1.25, 0, -Q * (1 - k)).kick(t); }
      return go;
    },
  },

  /* ---------- Pedro Igor: o celular gigante toca, ele sai da tela e cobra ---------- */
  pedro: {
    ms: 3500, tall: 3.7,
    make() {
      const face = paint(352, 660, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d2a5c'); g.addColorStop(1, '#0c1026'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#9fb4ff'; x.font = '700 26px Barlow, sans-serif'; x.fillText('chamada de vídeo', w / 2, 58);
        x.fillStyle = '#17c25a'; x.beginPath(); x.arc(w / 2, 232, 122, 0, 7); x.fill(); x.fillStyle = '#dfe8ff'; x.beginPath(); x.arc(w / 2, 232, 108, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.font = `400 50px ${SLAB.f}`; x.fillText('PEDRO', w / 2, 402); x.fillText('IGOR', w / 2, 452); x.fillStyle = '#5dff9b'; x.font = '700 28px Barlow, sans-serif'; x.fillText('entrou na call', w / 2, 506);
        for (const [cx, c, r] of [[96, '#f5302c', 2.4], [256, '#17c25a', -0.2]]) { x.fillStyle = c; x.beginPath(); x.arc(cx, 588, 42, 0, 7); x.fill(); x.save(); x.translate(cx, 588); x.rotate(r); x.strokeStyle = '#fff'; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.arc(0, 10, 22, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); x.restore(); }
      });
      const im = new Image(); im.onload = () => { const x = face.userData.x; x.save(); x.beginPath(); x.arc(176, 232, 104, 0, 7); x.clip(); x.drawImage(im, 66, 126, 220, 220); x.restore(); face.needsUpdate = true; }; im.src = `data:image/svg+xml,${encodeURIComponent(ICONS.pedro.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="440" '))}`;
      const phone = new T.Group(); phone.add(mesh(new Kit().add(soft(2.05, 3.75, 0.24, 0.12, 4), '#1a1d2b', [0, 1.88, 0]).add(box(0.06, 0.5, 0.12), '#3a4060', [1.03, 2.5, 0]).done(), shiny)); const sc = mesh(new T.PlaneGeometry(1.82, 3.41), new T.MeshBasicMaterial({ map: face })); sc.position.set(0, 1.88, 0.125); phone.add(sc); phone.position.set(1.55, 0, -1.15); phone.rotation.y = -0.22;
      return { phone, p: extra('pedro', 1.08) };
    },
    cues: [[0, 'ring'], [620, 'ring'], [1000, 'whoosh'], [1420, 'thud'], [2850, 'cheer']], coins: [1750, 2500, (s) => s.p, 1.2],
    mark: [-1.35, 0.75, 1.2],
    props(t, s, c) { const up = c.up(0, 460), buzz = t > 60 && t < 1050 ? (Math.floor(t / 520) % 2 ? 0.25 : 1) : 0; s.phone.scale.setScalar(Math.max(0.001, up * 0.94)); s.phone.rotation.z = Math.sin(t / 14) * 0.035 * buzz; s.phone.position.x = 1.55 + Math.sin(t / 11) * 0.03 * buzz; },
    act(t, A, s) {
      const p = s.p, k = seg(t, 980, 1420, (x) => x), gone = seg(t, 3300, 3500);
      if (t < 1420) p.at(lerp(1.5, 1.05, k), lerp(1.9, 0, k) + Math.sin(k * Math.PI) * 1.1, lerp(-0.95, 0.85, k), lerp(0, -0.95, k) + TAU * k, 0.12 + 0.88 * out(k)).pose(-0.1, -0.1, 0, -2.6, -2.6, 0.4, 0.4, -0.4), (p.g.visible = t > 980);
      else if (t < 2750) { const jab = Math.max(0, Math.sin((t - 1480) / 105)); p.at(1.05, boing(t, 1420, 0.12) * 0, 0.85, -0.95, 1).squash(-boing(t, 1420, 0.22)).pose(0.08 + jab * 0.12, 0.06, 0.1, -1.35 - jab * 0.25, 0.35, 0.05, 0.12, -0.12); }
      else p.at(1.05, Math.abs(Math.sin((t - 2750) / 120)) * 0.42, 0.85, lerp(-0.95, 0, seg(t, 2750, 2900)), 1 - gone).pose(-0.12, -0.3, 0, -2.75 + Math.sin(t / 50) * 0.3, -2.75 - Math.sin(t / 50) * 0.3, 0.55);
      if (t < 900) A.at(-1.35, 0, 0.75, 1.2, 1).pose(0, -0.12, Math.sin(t / 160) * 0.3, 0.05, -0.05);
      else if (t < 1500) A.at(-1.35, Math.abs(boing(t, 1420, 0.45)), 0.75, 1.05, 1).pose(-0.12, -0.25, 0, -0.9, -0.9, 0.5);
      else { const low = seg(t, 1500, 1900); A.at(-1.35 + Math.sin(t / 28) * 0.02 * low, 0, 0.75, 1.05, 1 - low * 0.26).pose(0.35 * low, 0.75 * low, 0, -0.35 * low, -0.35 * low, 0.02); }
    },
  },

  /* ---------- Lulinha: a latinha chega pulando, abraça apertado e leva os 200 com carinho ---------- */
  latinha: {
    ms: 3350, tall: 2.7,
    make() {
      const label = paint(1024, 512, (x, w, h) => {
        x.fillStyle = '#16a3a0'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff3c4'; x.fillRect(0, 316, w, 118); x.fillStyle = '#0c7f7c'; x.fillRect(0, 300, w, 16); x.fillRect(0, 434, w, 16); const c = w / 2; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (const d of [0, 512]) { x.fillStyle = '#1b6b3a'; x.font = `400 50px ${SLAB.f}`; x.fillText('CANA BRABA', (c + d) % w || w, 378); if (d) x.fillText('CANA BRABA', 0, 378); }
        for (const d of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(c + d * 62, 122, 44, 56, 0, 0, 7); x.fill(); x.fillStyle = '#1b1420'; x.beginPath(); x.ellipse(c + d * 54, 130, 22, 32, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(c + d * 54 + 8, 116, 9, 0, 7); x.fill(); x.fillStyle = '#ff7a9c'; x.beginPath(); x.ellipse(c + d * 126, 196, 32, 20, 0, 0, 7); x.fill(); }
        x.fillStyle = '#7a1f2e'; x.beginPath(); x.arc(c, 196, 46, 0, Math.PI); x.fill(); x.fillStyle = '#ff6f8f'; x.beginPath(); x.ellipse(c, 230, 24, 12, 0, 0, 7); x.fill();
      });
      const can = new T.Group(), side = new T.CylinderGeometry(0.8, 0.8, 1.6, 36, 1, true).rotateY(Math.PI), body = new T.Group(); body.add(mesh(side, clayMap(label, 0.7)));
      body.add(mesh(new Kit().add(cyl(0.68, 0.8, 0.14, 36), '#d5dbe0', [0, 0.87, 0]).add(cyl(0.8, 0.68, 0.14, 36), '#d5dbe0', [0, -0.87, 0]).add(ring(0.68, 0.035, 36, 6), '#f0f4f7', [0, 0.95, 0], [Q, 0, 0]).add(cyl(0.62, 0.62, 0.02, 30), '#aab3bd', [0, 0.92, 0]).add(ring(0.13, 0.03, 16, 5), '#e6ebef', [0, 0.95, 0.18], [Q, 0, 0]).done(), shiny)); body.position.y = 1.3; can.add(body);
      const limb = (len, tip) => mesh(new Kit().add(cap(0.1, len), '#12807e', [0, -len / 2, 0]).add(...tip(len)).done(), shiny), glove = (l) => [ball(0.19, 12), '#ffffff', [0, -l - 0.08, 0]], shoe = (l) => [ball(0.21, 12), '#e4323c', [0, -l - 0.05, 0.08], [0, 0, 0], [1, 0.72, 1.45]];
      const aR = limb(0.72, glove), aL = limb(0.72, glove), lR = limb(0.22, shoe), lL = limb(0.22, shoe); aR.position.set(-0.8, 1.42, 0.1); aL.position.set(0.8, 1.42, 0.1); lR.position.set(-0.32, 0.4, 0); lL.position.set(0.32, 0.4, 0); can.add(aR, aL, lR, lL); return { can, body, aR, aL, lR, lL };
    },
    cues: [[0, 'love'], [230, 'hop'], [530, 'hop'], [830, 'hop'], [1330, 'squeeze'], [1900, 'squeeze'], [2720, 'hop']], coins: [1750, 2500, (s) => s.can, 1.3],
    mark: [-1.05, 0.7, 1.0],
    props() {},
    act(t, A, s, c) {
      const come = seg(t, 0, 900, (x) => x), hop = t < 900 ? Math.abs(Math.sin(come * Math.PI * 3)) : 0, jump = seg(t, 1130, 1330, (x) => x), hug = seg(t, 1230, 1380), free = seg(t, 2600, 2780), held = hug * (1 - free), sway = Math.sin((t - 1380) / 170) * 0.13 * held, pulse = Math.sin((t - 1380) / 85) * 0.05 * held;
      const x = lerp(lerp(4.6, 0.85, come), -0.12, jump) + free * 1.15, bye = seg(t, 2800, 3350, (v) => v), y = hop * 0.75 + Math.sin(jump * Math.PI) * 0.7 + Math.abs(Math.sin(bye * Math.PI * 2)) * 0.3 * (bye < 1);
      const flat = t < 900 ? Math.max(0, 1 - hop * 4) * 0.14 * (t > 60) : Math.max(0, Math.sin(seg(t, 900, 1130, (v) => v) * Math.PI)) * 0.2, wide = 1 - held;
      s.can.position.set(x, y, 0.7 + held * 0.0); s.can.rotation.set(0, lerp(-0.5, -Q * 0.72, held), sway); s.can.scale.set(1 + flat * 0.5 + pulse * 0.4, 1 - flat + pulse, 1 + flat * 0.5); c.shade(s.can, 2.0);
      const wave = seg(t, 2820, 2950), sw = Math.sin(t / 80) * 0.4 * wave; s.aR.rotation.set(-1.45 * held, 0.0, -lerp(1.35, 0.25, held) * (1 - wave) - wave * 0.4); s.aL.rotation.set(-1.45 * held, 0, lerp(1.35, 0.25, held) * (1 - wave) + wave * (2.75 + sw));
      const st = hop > 0.05 ? 0.5 : 0; s.lR.rotation.x = st; s.lL.rotation.x = -st;
      if (held > 0.02 || t < 1230) { if (t < 1130) A.at(-1.05, 0, 0.7, 1.0, 1).pose(0, -0.15, 0.15, t > 700 ? -0.5 : 0, t > 700 ? -0.5 : 0, 0.15); else A.at(lerp(-1.05, -0.95, hug) + sway * 1.2, held * 0.34, 0.75, lerp(1.0, Q, hug), 1).squash(held * 0.1 + pulse * 1.5).roll(0, 0, sway).pose(-0.05, -0.35 * held, 0.2, 0.1, 0.1, 0.1 - held * 0.12, Math.sin(t / 90) * 0.25 * held, -Math.sin(t / 90) * 0.25 * held); }
      else A.at(-0.95 - free * 0.15, 0, 0.75, lerp(Q, 0.4, free), 1).roll(0, 0, Math.sin(t / 120) * 0.12).pose(0.05, Math.sin(t / 110) * 0.2, Math.sin(t / 150) * 0.5, 0.1, -0.1, 0.12);
      if (held > 0.6 && c.every(95)) c.bits.heart(...c.world(-0.5 + rnd(-0.5, 0.5), 2.0, 0.9), 1, Math.random() < 0.5 ? '#ff3f6d' : '#ff9ec0');
    },
  },

  /* ---------- Josivan Solar: o sol de óculos escuros desce e tosta quem estiver embaixo ---------- */
  sol: {
    ms: 3500, tall: 4.75,
    make() {
      const panel = new Kit().add(box(1.4, 0.06, 0.95), '#dfe6ee').add(box(1.3, 0.04, 0.85), '#143a86', [0, 0.03, 0]); for (let i = 1; i < 4; i++) panel.add(box(0.018, 0.02, 0.85), '#8fb4ff', [-0.65 + i * 0.325, 0.045, 0]); for (let i = 1; i < 3; i++) panel.add(box(1.3, 0.02, 0.018), '#8fb4ff', [0, 0.045, -0.425 + i * 0.283]);
      const pg = panel.done(), foot = new Kit().add(cyl(0.06, 0.08, 0.95, 10), '#7d8894', [0, 0.47, 0]).add(cyl(0.3, 0.34, 0.08, 16), '#5f6a75', [0, 0.04, 0]).done(), panels = [-2.25, 0, 2.25].map((x, i) => { const g = new T.Group(), top = mesh(pg, shiny); top.position.y = 0.98; g.add(mesh(foot, matte), top); g.position.set(x, 0, i === 1 ? -2.0 : -1.4); g.userData.top = top; return g; });
      const sun = new T.Group(), rays = new Kit(), cone = new T.ConeGeometry(0.17, 0.5, 8); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; rays.add(cone, i % 2 ? '#ff9a1f' : '#ffd51f', [Math.sin(a) * 1.24, Math.cos(a) * 1.24, 0], [0, 0, -a], [1, i % 2 ? 0.75 : 1, 0.5]); }
      const halo = mesh(rays.done(), matte), k = new Kit().add(ball(0.88, 26), '#ffd21f'); for (const d of [-1, 1]) k.add(soft(0.56, 0.36, 0.12, 0.06, 3), '#17131c', [d * 0.33, 0.14, 0.8], [0, d * 0.3, 0]).add(box(0.16, 0.05, 0.02), '#8a90a8', [d * 0.33 - 0.08, 0.22, 0.875], [0, d * 0.3, 0.5]); k.add(box(0.2, 0.07, 0.08), '#17131c', [0, 0.2, 0.86]).add(new T.TorusGeometry(0.34, 0.045, 6, 18, Math.PI * 0.8), '#8a3a12', [0, -0.12, 0.76], [0.1, 0, Math.PI * 1.1]);
      const head = mesh(k.done(), clay(0.25)); sun.add(halo, head); const ray = mesh(new T.ConeGeometry(1.35, 3.2, 30, 1, true), beam('#ffd76a', 0)); ray.position.set(0, 1.62, 0.55); ray.renderOrder = 7; return { panels, sun, halo, head, ray };
    },
    cues: [[120, 'sun'], [900, 'sizzle'], [1500, 'sizzle'], [2100, 'sizzle'], [2560, 'thud']], coins: [2250, 2950, (s) => s.panels[1], 1.0],
    mark: [0, 0.75, 0],
    props(t, s, c) {
      s.panels.forEach((p, i) => { p.scale.setScalar(Math.max(0.001, c.up(i * 90, 420 + i * 90))); p.userData.top.rotation.x = lerp(0.1, 0.75, c.up(300, 900)) + Math.sin(t / 300 + i) * 0.02; });
      const d = c.up(60, 760, soften), laugh = t > 1000 && t < 3200 ? Math.abs(Math.sin(t / 95)) * 0.08 : 0; s.sun.position.set(0, 7.5 - d * 4.05 + laugh, 0.1); s.sun.rotation.set(-0.35, Math.sin(t / 700) * 0.15, Math.sin(t / 210) * 0.06); s.sun.scale.setScalar(0.92 + laugh * 0.7); s.halo.rotation.z = -t / 900; s.halo.scale.setScalar(1 + Math.sin(t / 130) * 0.05); s.ray.material.uniforms.k.value = 0.62 * c.up(500, 900, soften) * (0.88 + Math.sin(t / 70) * 0.12);
    },
    act(t, A, s, c) {
      const b = seg(t, 650, 2300, (x) => x), fall = seg(t, 2320, 2560, (x) => x * x), shake = b * 0.03; A.u.burn.value = b * 0.94;
      if (t < 650) A.at(0, 0, 0.75, 0, 1).pose(0, -0.45 * seg(t, 250, 500), 0, -0.1, -2.4 * seg(t, 300, 550), 0.1);
      else if (t < 2320) { const f = Math.sin(t / 48); A.at(Math.sin(t / 21) * shake, Math.abs(Math.sin(t / 120)) * 0.1 * b, 0.75, Math.sin(t / 260) * 0.4, 1).pose(0.1, -0.1, f * 0.2, -1.9 + f * 0.5, -1.9 - f * 0.5, 0.25, f * 0.2 * b, -f * 0.2 * b); }
      else A.at(fall * 0.5, fall * -0.62, 0.75, 0, 1).roll(0, 0, -Q * fall).pose(0, 0, 0, -0.1, 0.1, lerp(0.2, 0.5, fall), t > 2700 && t < 2950 ? Math.sin(t / 25) * 0.35 : 0, 0);
      if (t > 1000 && c.every(t > 2300 ? 110 : 85)) { const [x, y, z] = c.world(t > 2400 ? rnd(-0.4, 1.3) : rnd(-0.35, 0.35), t > 2400 ? 0.5 : 1.7, 0.75); c.bits.add(0, x, y, z, rnd(-0.2, 0.2), rnd(0.9, 1.7), 0, rnd(0.5, 0.95), rnd(0.6, 1.0), '#3b3436'); }
    },
    leave(k, A) { A.u.burn.value = 0.94 * (1 - k); },
  },

  /* ---------- Vaneide: caiu no meio do desfile e teve que fazer bonito ---------- */
  calcinhaRoxa: {
    ms: 3750, tall: 3.9,
    make() {
      const k = new Kit().add(box(4.6, 3, 0.2), '#3b1466', [0, 1.5, -0.12]).add(box(4.8, 0.22, 0.4), '#ffc53d', [0, 3.05, 0]); for (const d of [-1, 1]) { k.add(box(0.22, 3.1, 0.4), '#ffc53d', [d * 2.32, 1.55, 0]); for (let i = 0; i < 5; i++) k.add(cyl(0.17, 0.2, 2.9, 10), i % 2 ? '#a02ad8' : '#8a1fc4', [d * (0.78 + i * 0.32), 1.46, 0.05]); } k.add(box(1.3, 2.3, 0.1), '#170627', [0, 1.15, 0]);
      const stageBack = mesh(k.done(), matte); stageBack.position.z = -2.3; const logo = mesh(new T.CircleGeometry(0.62, 36), sign('calcinhaRoxa')); logo.position.set(0, 3.1, 0.25); logo.renderOrder = 5; stageBack.add(logo);
      const r = new Kit().add(box(1.7, 0.08, 4.4), '#ff3f9b', [0, 0.04, 2.2]); for (const d of [-1, 1]) { r.add(box(0.12, 0.1, 4.4), '#ffd34d', [d * 0.85, 0.05, 2.2]); for (let i = 0; i < 9; i++) r.add(ball(0.07, 8), '#fffbe0', [d * 0.85, 0.13, 0.25 + i * 0.49]); } const way = mesh(r.done(), clay(0.4)); way.position.z = -2.2;
      const cone = new T.ConeGeometry(0.85, 4.6, 24, 1, true).translate(0, -2.3, 0), spots = [-1, 1].map((d) => { const m = mesh(cone, beam(d < 0 ? '#ff8ad8' : '#9fc4ff', 0)); m.position.set(d * 2.9, 4.6, -0.6); m.renderOrder = 7; return m; }); return { stageBack, way, spots, v: extra('vaneide', 0.98) };
    },
    cues: [[0, 'show'], [500, 'click'], [900, 'click'], [1300, 'click'], [1700, 'click'], [2050, 'click'], [2300, 'click'], [2640, 'hop'], [3480, 'thud']], coins: [2750, 3250, (s) => s.v, 1.2],
    mark: [0, -1.85, 0],
    props(t, s, c) {
      s.stageBack.scale.set(1, Math.max(0.001, c.up(0, 420)), 1); s.way.scale.z = Math.max(0.001, c.up(200, 620, out)); const z = lerp(-1.6, 1.25, seg(t, 250, 1950)), q = new T.Quaternion(), d = new T.Vector3(), down = new T.Vector3(0, -1, 0);
      s.spots.forEach((m, i) => { d.set(Math.sin(t / 420 + i * 2) * 0.5, 0.2, z + Math.cos(t / 380 + i) * 0.4).sub(m.position).normalize(); m.quaternion.copy(q.setFromUnitVectors(down, d)); m.material.uniforms.k.value = 0.5 * c.up(250, 600, soften); });
    },
    act(t, A, s, c) {
      const z = lerp(-1.75, 1.25, seg(t, 200, 1950, (x) => x)), p = t / 118, flash = c.flash; A.u.flash.value = flash;
      if (t < 1950) { A.at(0, 0.08, z, 0, 1); A.run(p, 0.62); A.r[0].set(-0.06, 0, Math.sin(p) * 0.1); A.r[1].set(-0.12, Math.sin(t / 420) * 0.35, 0); A.roll(0, Math.sin(p) * 0.22, 0); }
      else if (t < 2600) { const q = t > 2280; A.at(0, 0.08, 1.25, q ? -0.55 : 0.55, 1).roll(0, 0, q ? 0.08 : -0.08).pose(-0.12, -0.2, q ? 0.5 : -0.5, q ? -0.5 : -2.8, q ? -2.8 : -0.5, 0.55, 0.12, -0.12); }
      else if (t < 3050) A.at(0, 0.08 + Math.abs(boing(t, 2640, 0.4)), 1.25, lerp(-0.55, 1.0, seg(t, 2600, 2750)), 1).roll().pose(-0.05, -0.1, 0.2, -0.8, -0.8, 0.45);
      else { const w = seg(t, 3050, 3300, (x) => x), f = seg(t, 3280, 3480, (x) => x * x); A.at(-0.9 * w, 0.08 - f * 0.6, 1.25 + f * 0.1, -Q, 1); A.run(t / 60, 1 - f); A.roll(Q * 0.98 * f, 0, 0); if (f > 0.4) A.pose(0, -0.3, 0, -2.7, -2.7, 0.3, 0.1, -0.1); }
      const v = seg(t, 2280, 2640, (x) => x), gone = seg(t, 3600, 3750); s.v.at(lerp(2.6, 1.25, v), 0, 0.95, -Q * 0.75, seg(t, 2230, 2380) * (1 - gone)); if (v < 1) s.v.run(t / 62, 0.8); else s.v.pose(0.06, 0, 0, -1.5 + Math.sin(t / 90) * 0.12, -0.6, 0.05); s.v.g.visible = t > 2230;
    },
  },

  /* ---------- Bambam: ficou pendurado no varal e saiu voando feito estilingue ---------- */
  calcinhaRosa: {
    ms: 3300, tall: 3.6,
    make() {
      const post = new Kit().add(cyl(0.1, 0.13, 3.3, 12), '#a4622c', [0, 1.65, 0]).add(cyl(0.34, 0.4, 0.14, 16), '#7a4a26', [0, 0.07, 0]).add(ball(0.17, 12), '#ff4fa0', [0, 3.36, 0]).done(), posts = [-1, 1].map((d) => { const m = mesh(post, matte); m.position.set(d * 2.75, 0, -0.35); return m; });
      const rg = cyl(0.03, 0.03, 1, 6), rope = [0, 1].map(() => mesh(new Kit().add(rg, '#fff6e0').done(), matte)), flat = (pts, color, trim) => { const sh = new T.Shape(); pts.forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y)); const g = new T.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), k = new Kit().add(g, color, [0, 0, -0.025]); for (const x of [-1, 1]) k.add(box(0.05, 0.17, 0.09), '#e8b46a', [x * (pts[1][0] * 0.72), 0.03, 0]); if (trim) k.add(box(pts[1][0] * 2, 0.06, 0.09), trim, [0, -0.04, 0]); return mesh(k.done(), matte); };
      const shirt = [[-0.42, 0], [0.42, 0], [0.62, -0.28], [0.46, -0.4], [0.34, -0.26], [0.34, -0.92], [-0.34, -0.92], [-0.34, -0.26], [-0.46, -0.4], [-0.62, -0.28]], short = [[-0.36, 0], [0.36, 0], [0.42, -0.66], [0.06, -0.66], [0, -0.3], [-0.06, -0.66], [-0.42, -0.66]], brief = [[-0.42, 0], [0.42, 0], [0.36, -0.2], [0.13, -0.32], [0.09, -0.46], [-0.09, -0.46], [-0.13, -0.32], [-0.36, -0.2]], sock = [[-0.12, 0], [0.12, 0], [0.12, -0.42], [0.34, -0.52], [0.3, -0.68], [-0.12, -0.66]];
      const cloth = [flat(shirt, '#27bdf5', '#fff'), flat(brief, '#ff4fa0', '#fff'), flat(sock, '#ffd51f'), flat(short, '#12b85e', '#fff'), flat(brief, '#a35be0', '#fff'), flat(shirt, '#ff7a0f', '#fff')]; return { posts, rope, cloth, b: extra('bambam', 0.98) };
    },
    cues: [[0, 'boing'], [620, 'laugh'], [1950, 'stretch'], [2480, 'twang']], coins: [1050, 1750, (s) => s.b, 1.2],
    mark: [0, -0.3, 0], markY: 1.02,
    hang(t) { const pull = seg(t, 1880, 2440, (x) => x * x) * (1 - seg(t, 2440, 2500)); return 1.02 + boing(t, 0, 0.34, 0.8) - pull * 0.86; },
    props(t, s, c) {
      const y = t < 0 ? 2.75 : t < 2480 ? this.hang(t) + 1.42 : 2.75 + boing(t, 2480, 0.55, 1.1), sway = t < 2480 && t > 0 ? Math.sin(t / 260) * 0.22 * Math.exp(-t / 2600) : 0, up = Math.max(0.001, c.up(0, 420)), top = 3.2 * up, shake = 0.12 + Math.abs(boing(t, 0, 0.5, 0.5)) + Math.abs(boing(t, 2480, 0.9, 0.4));
      s.posts.forEach((p, i) => { p.scale.y = up; p.rotation.z = (i ? 1 : -1) * (3.2 - y) * 0.03; });
      s.rope.forEach((m, i) => { const d = i ? 1 : -1, x0 = d * 2.72, dx = sway - x0, dy = Math.min(y, top) - top, l = Math.hypot(dx, dy); m.position.set((x0 + sway) / 2, (top + Math.min(y, top)) / 2, -0.35); m.scale.set(1, l, 1); m.rotation.z = Math.atan2(dy, dx) - Q; m.visible = up > 0.2; });
      s.cloth.forEach((m, i) => { const d = i < 3 ? -1 : 1, f = 0.2 + (i % 3) * 0.25, x0 = d * 2.72; m.position.set(lerp(x0, sway, f), lerp(top, Math.min(y, top), f) - 0.02, -0.35); m.rotation.set(Math.sin(t / 170 + i) * shake, 0, Math.sin(t / 230 + i * 1.7) * shake * 0.5 + Math.atan2((Math.min(y, top) - top) * -d, 2.72) * 0.6); m.scale.setScalar(Math.max(0.001, c.up(160 + i * 45, 480 + i * 45))); });
    },
    act(t, A, s) {
      const sway = Math.sin(t / 260) * 0.22 * Math.exp(-t / 2600);
      if (t < 2480) { const g = seg(t, 1880, 2000); A.at(sway, this.hang(t), -0.3, 0, 1).roll(0, 0, -sway * 1.4).kick(t); if (g) A.r[4].x = A.r[5].x = 0.1; }
      else { const k = clamp((t - 2480) / 820); A.at(0, 1.0 + Math.sin(k * Q) * 2.7, -0.3 + k * 0.4, 0, 1).roll(-k * TAU * 1.5).kick(t); }
      const b = s.b, come = seg(t, 420, 980, (x) => x), near = seg(t, 1700, 1900), gone = seg(t, 3100, 3300); b.g.visible = t > 400;
      if (t < 980) b.at(lerp(3.7, 1.35, come), 0, 0.75, -Q, seg(t, 400, 560)).run(t / 62, 0.9);
      else if (t < 1880) { b.at(lerp(1.35, 0.35, near), 0, lerp(0.75, 0.42, near), lerp(-Q * 0.7, Math.PI + 0.5, near), 1).pose(Math.abs(Math.sin(t / 70)) * 0.12, -0.25, 0, -1.5, -0.4, 0.05); }
      else if (t < 2480) b.at(0.35, 0, 0.42, Math.PI + 0.5, 1).pose(0.35 * seg(t, 1880, 2440), 0.1, 0, -1.5 + seg(t, 1880, 2440) * 0.7, -1.5 + seg(t, 1880, 2440) * 0.7, -0.05);
      else b.at(0.35, Math.abs(Math.sin((t - 2480) / 110)) * 0.3, 0.42, lerp(Math.PI + 0.5, TAU, seg(t, 2520, 2760)), 1 - gone).pose(-0.1, -0.4, 0, -2.9 + Math.sin(t / 55) * 0.3, -2.9 - Math.sin(t / 55) * 0.3, 0.3);
    },
  },
};

/* ---------- maquinista ---------- */
// w: o que a mesa empresta: { live, tween, bits, view(x, z) -> mundo }
export function createShows(w) {
  matte = clay(0.12); shiny = clay(0.6); const sets = {}, coinMat = clay(0.9), coins = Array.from({ length: 9 }, () => { const m = mesh(coinGeometry(), coinMat); m.visible = false; return m; });
  const build = (key) => (sets[key] ||= (() => { const s = SHOWS[key].make(), g = new T.Group(); for (const v of Object.values(s).flat()) { const o = v instanceof Actor ? v.g : v; if (o.isObject3D && !o.parent) g.add(o); } g.traverse((o) => { o.frustumCulled = false; }); return { s, g }; })());
  let playing = null;
  // from: onde a peça está no chão, já no ponto de vista da câmera. small: tamanho dela perto do boneco da cena
  async function play(key, skin, from, small, yaw, sound, onOut) {
    const D = SHOWS[key]; if (!D) return; const { s, g } = build(key), A = new Actor(skin), total = IN + D.ms + OUT, home = { x: from[0], z: from[1] }; let cue = 0, tick = {}, last = null, flash = 0, dripped = 0;
    g.rotation.y = yaw; g.add(A.g, ...coins); A.fig.frustumCulled = false; w.live.add(g); const cues = D.cues.slice().sort((a, b) => a[0] - b[0]), cast = [A, ...Object.values(s).flat().filter((v) => v instanceof Actor)], solid = new Map(); let now = 0;
    const world = (x, y, z) => { const [a, b] = w.view(x, z); return [a, y, b]; };
    const c = { bits: w.bits, world, get flash() { return flash; }, up: (a, b, e = back) => seg(now, a, b, e) * (1 - seg(now, IN + D.ms, IN + D.ms + 420)), every: (ms) => { const n = Math.floor(now / ms); if (tick[ms] === n) return false; tick[ms] = n; return true; }, shade: (o, size) => solid.set(o, size) };
    playing = { cast, solid }; let prev = 0;
    await w.tween(total, (k) => {
      now = k * total; const t = now - IN, dt = now - prev; prev = now; flash = Math.max(0, flash - dt / 160);
      while (cue < cues.length && t >= cues[cue][0]) { const n = cues[cue++][1]; sound(n); if (n === 'click') { flash = 0.55; for (let i = 0; i < 3; i++) { const d = Math.random() < 0.5 ? -1 : 1; w.bits.spark(...world(d * rnd(1.4, 2.3), rnd(0.5, 1.6), rnd(-0.6, 1.8)), 1, '#ffffff', 0.2); } } if (n === 'thud') w.bits.dust(...((p) => [p[0], p[2]])(world(A.g.position.x, 0, A.g.position.z)), 9, 1.2); }
      if (t < 0) { // entrada: sai da casa e pula pro palco
        const e = clamp(now / IN), j = soften(e); A.at(lerp(home.x, D.mark[0], j), lerp(0, D.markY || 0, j) + Math.sin(e * Math.PI) * 1.7, lerp(home.z, D.mark[1], j), D.mark[2] + (1 - out(e)) * TAU, lerp(small, 1, out(e))).roll().pose(-0.1, -0.1, 0, -2.4 * Math.sin(e * Math.PI), -2.4 * Math.sin(e * Math.PI), 0.3, 0.5 * Math.sin(e * Math.PI), -0.4 * Math.sin(e * Math.PI)); for (const a of cast) if (a !== A) a.at(0, 0, 0, 0, 0.0001);
        if (D.act) s.can?.position.set(9, 0, 0);
      } else if (t <= D.ms) { A.roll(); D.act(t, A, s, c); last = null; }
      else { // saída: volta voando pra casa dele
        if (!last) { onOut?.(); last = { x: A.g.position.x, y: A.g.position.y, z: A.g.position.z, yaw: A.g.rotation.y, s: A.s, r: A.spin.rotation.x, q: A.spin.rotation.z }; } const e = clamp((t - D.ms) / OUT), j = soften(e); if (s.can) s.can.position.set(s.can.position.x + dt * 0.006, Math.abs(Math.sin(e * Math.PI * 2)) * 0.7, s.can.position.z);
        A.at(lerp(last.x, home.x, j), lerp(last.y, 0, j) + Math.sin(e * Math.PI) * 1.5, lerp(last.z, home.z, j), lerp(last.yaw, 0, j), lerp(last.s, small, j)).roll(lerp(last.r, Math.round(last.r / TAU) * TAU, j), 0, lerp(last.q, 0, j)).pose(-0.05, 0, 0, -1.6 * (1 - e), -1.6 * (1 - e), 0.4 * (1 - e), 0.3 * (1 - e), -0.3 * (1 - e)); D.leave?.(e, A, s, c); A.u.flash.value = 0;
        for (const a of cast) if (a !== A && a.g.visible && a.s) a.g.scale.setScalar(Math.max(0.0001, a.s * a.size * (1 - seg(e, 0, 0.6, (x) => x))));
      }
      D.props(t, s, c);
      // moedas saindo do boneco
      if (D.drip && t > D.drip[0] && t < D.drip[1] && t - dripped > D.drip[2]) { dripped = t; const p = world(A.g.position.x, A.g.position.y + 0.3, A.g.position.z); w.bits.add(3, ...p, rnd(-0.6, 0.6), 1.2, rnd(-0.6, 0.6), 0.24, 0.75, '#ffc21a'); w.bits.spark(...p, 1, '#fff3a0', 0.5); sound('coin'); }
      if (D.coins) { const [a, b, who, h] = D.coins, o = who(s), q = (o instanceof Actor ? o.g : o).position; coins.forEach((m, i) => { const f = (t - a - (i * (b - a)) / coins.length) / 460; m.visible = f > 0 && f < 1; if (!m.visible) { if (f >= 1 && m.userData.on) { m.userData.on = false; sound('coin'); } return; } m.userData.on = true; m.position.set(lerp(A.g.position.x, q.x, f), lerp(A.g.position.y + 1.0, h, f) + Math.sin(f * Math.PI) * 1.1, lerp(A.g.position.z, q.z, f) + 0.25); m.rotation.set(f * 9 + i, i, f * 5); m.scale.setScalar(Math.min(1, f * 6, (1 - f) * 6)); }); }
    });
    playing = null; w.live.remove(g); g.remove(A.g); A.dispose(); for (const a of cast) if (a !== A) a.g.visible = true;
  }
  /* ---- pódio do fim de jogo: fica comemorando até começar outra partida ---- */
  let stand = null;
  function podium(skins, yaw) {
    if (stand) { w.live.remove(stand.g); stand.cast.forEach((a) => a.dispose()); stand = null; } if (!skins) return;
    const g = new T.Group(), k = new Kit(), cast = [], H = [1.05, 0.66, 0.4], X = [0, -1.62, 1.62]; g.rotation.y = yaw;
    skins.slice(0, 3).forEach((skin, n) => {
      k.add(box(1.56, H[n], 1.35), ['#ffc21f', '#cdd5de', '#cf8a4b'][n], [X[n], H[n] / 2, 0]).add(box(1.64, 0.09, 1.43), '#fff6e4', [X[n], H[n], 0]);
      const num = paint(128, 128, (x) => { x.font = `400 104px ${SLAB.f}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2a1a10'; x.fillText(String(n + 1), 64, 70); }), m = mesh(new T.PlaneGeometry(0.62, 0.62), new T.MeshBasicMaterial({ map: num, transparent: true })); m.position.set(X[n], H[n] * 0.48, 0.69); m.scale.setScalar(Math.min(1, H[n] * 1.25)); g.add(m);
      const a = new Actor(skin, n ? 0.94 : 1.08); a.at(X[n], H[n], 0, 0, 1); g.add(a.g); cast.push(a);
    });
    g.add(mesh(k.done(), matte)); g.traverse((o) => { o.frustumCulled = false; }); w.live.add(g); stand = { g, cast, H, X, t0: 0, rain: 0 };
  }
  function party(t) {
    if (!stand) return false; const { cast, H, X } = stand; stand.t0 ||= t; const e = t - stand.t0, up = back(clamp(e / 420)); stand.g.scale.set(1, Math.max(0.01, up), 1);
    cast.forEach((a, n) => {
      if (n === 0) { const j = Math.abs(Math.sin(t / 210)); a.at(X[0], H[0] + 0.05 + j * 0.55, 0, Math.sin(t / 520) * 0.5, 1).squash(j < 0.12 ? -0.08 : 0).pose(-0.08, -0.25, 0, -2.75 + Math.sin(t / 70) * 0.25, -2.75 - Math.sin(t / 70) * 0.25, 0.5, j * 0.3, -j * 0.3); }
      else if (n === 1) a.at(X[1], H[1] + 0.05, 0, 0.3, 1).pose(0.03, -0.05, 0.35, -1.45, -1.45, -0.32 + Math.sin(t / 55) * 0.2);
      else a.at(X[2], H[2] + 0.05, 0, -0.3, 1).pose(0.02 + Math.sin(t / 420) * 0.03, 0.08, -0.4, 0.05, -2.8 + Math.sin(t / 95) * 0.3, 0.2);
    });
    if (t - stand.rain > 520) { stand.rain = t; const [x, z] = w.view(rnd(-3, 3), rnd(-1.5, 1.2)); w.bits.paper(x, 4.2, z, 7, COLORS, 0.28); } return true;
  }
  // sombra redonda de quem está em cena
  function shade(put) { if (!playing) return; for (const a of playing.cast) if (a.g.visible && a.s > 0.05) { const p = a.g.position, [x, z] = w.view(p.x, p.z); put(x, z, 1.7 * a.s, Math.max(0, p.y)); } for (const [o, size] of playing.solid) { const [x, z] = w.view(o.position.x, o.position.z); put(x, z, size, Math.max(0, o.position.y)); } }
  return { play, shade, build, podium, party, tall: (k) => SHOWS[k].tall, keys: Object.keys(SHOWS), get on() { return !!playing; } };
}
