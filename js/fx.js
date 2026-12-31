// Efeitos: sombras de contato, brilho das casas e partículas. Tudo em lote, uma chamada de desenho pra cada tipo.
import * as T from './vendor/three.js';
import { spot, outward, DEEP } from './board.js';
import { TILES } from './data.js';

const Q = Math.PI / 2, rnd = (a, b) => a + Math.random() * (b - a);
const flat = (w, h) => new T.PlaneGeometry(w, h).rotateX(-Q);

/* ---------- sombra redonda no chão ---------- */
export class Shadows {
  constructor(max) {
    const g = flat(1, 1); this.alpha = new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage); g.setAttribute('aA', this.alpha);
    this.mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float aA; varying vec2 v; varying float a; void main(){ v = uv * 2. - 1.; a = aA; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 v; varying float a; void main(){ float d = 1. - clamp(length(v), 0., 1.); gl_FragColor = vec4(0., .02, .03, a * d * d * (3. - 2. * d)); }',
    }), max);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.m = new T.Matrix4(); this.n = 0;
  }
  begin() { this.n = 0; }
  // quanto mais alto o objeto, maior e mais fraca a sombra
  put(x, z, size, height = 0, strength = 0.55, y = 0.006) { const k = 1 + height * 0.35, i = this.n++; this.m.makeScale(size * k, 1, size * k).setPosition(x + height * 0.12, y, z - height * 0.05); this.mesh.setMatrixAt(i, this.m); this.alpha.setX(i, strength / (1 + height * 0.9)); }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; }
}

/* ---------- brilho das casas ---------- */
export class TileGlow {
  constructor() {
    const g = flat(1, 1), n = TILES.length; this.over = -1; this.now = new Float32Array(n); this.want = new Float32Array(n); this.wave = new Float32Array(n).fill(9);
    this.aL = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage); this.aC = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('aL', this.aL); g.setAttribute('aC', this.aC);
    const size = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aS', size);
    this.mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute vec2 aL, aS; attribute vec3 aC; varying vec2 v, s, l; varying vec3 c; void main(){ v = (uv - .5) * aS; s = aS * .5; l = aL; c = aC; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float t; varying vec2 v, s, l; varying vec3 c;
        void main(){
          vec2 q = abs(v) - s + .09; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .09;
          float edge = smoothstep(-.10, -.035, d) * smoothstep(.0, -.012, d), fill = smoothstep(.0, -.02, d), beat = .82 + .18 * sin(t * 5.);
          float r = length(v), w = l.y < 1. ? smoothstep(.22, .0, abs(r - l.y * 1.25)) * (1. - l.y) * fill : 0.;
          float a = l.x * beat * (edge + fill * .26) + w * .85;
          gl_FragColor = vec4(c, min(a, 1.));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.InstancedMesh(g, this.mat, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
    const m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion();
    TILES.forEach((_, i) => { const p = spot(i), w = i % 10 ? 1 : DEEP; size.setXY(i, w - 0.05, DEEP - 0.05); m.compose(new T.Vector3(p.x, 0.009, p.z), q.setFromEuler(e.set(0, outward(i), 0)), new T.Vector3(w - 0.05, 1, DEEP - 0.05)); this.mesh.setMatrixAt(i, m); });
    this.c = new T.Color();
  }
  paint(i, color) { this.c.set(color); this.aC.setXYZ(i, this.c.r, this.c.g, this.c.b); this.aC.needsUpdate = true; }
  // acende exatamente as casas da lista e apaga o resto
  only(list, color = '#ffffff', level = 1) { this.want.fill(0); for (const i of list) { this.want[i] = level; this.paint(i, color); } }
  set(i, level, color) { this.want[i] = level; if (color) this.paint(i, color); }
  hover(i) { if (i === this.over) return; this.over = i; if (i >= 0 && !this.want[i] && this.now[i] < 0.05) this.paint(i, '#ffffff'); }
  ripple(i, color = '#ffffff') { this.wave[i] = 0; if (!this.want[i]) this.paint(i, color); }
  update(dt, t) {
    let live = false; const k = 1 - Math.exp(-dt * 11);
    for (let i = 0; i < this.now.length; i++) {
      const d = (i === this.over ? Math.max(this.want[i], 0.5) : this.want[i]) - this.now[i]; if (Math.abs(d) > 0.004) { this.now[i] += d * k; live = true; } else this.now[i] += d;
      if (this.wave[i] < 1) { this.wave[i] = Math.min(1, this.wave[i] + dt * 1.9); live = true; }
      if (this.now[i] > 0.004) live = true;
      this.aL.setXY(i, this.now[i], this.wave[i]);
    }
    this.mesh.visible = live; if (live) { this.aL.needsUpdate = true; this.mat.uniforms.t.value = t; } return live;
  }
}

/* ---------- partículas: a placa de vídeo faz a conta do movimento sozinha ---------- */
export const DUST = 0, SPARK = 1, PAPER = 2, DROP = 3, HOOP = 4, HEART = 5;
export class Particles {
  constructor(max = 320) {
    const g = new T.PlaneGeometry(1, 1), at = (k, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.max = max; this.i = 0; this.t = 0; this.end = 0; this.aP = at('aP', 3); this.aV = at('aV', 3); this.aD = at('aD', 4); this.aC = at('aC', 3); for (let i = 0; i < max; i++) this.aD.setXYZW(i, -99, 0.01, 0, 0);
    this.mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 } },
      vertexShader: `attribute vec3 aP, aV, aC; attribute vec4 aD; uniform float t; varying vec2 v; varying vec4 c; varying float k;
        void main(){
          float age = t - aD.x, f = age / aD.y; k = aD.w; v = uv * 2. - 1.; c = vec4(aC, 1.);
          if (f < 0. || f > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float g = k < .5 ? .6 : k < 1.5 ? 1.2 : k < 2.5 ? 2.6 : k < 3.5 ? 9. : k < 4.5 ? 0. : -.5, drag = k > 1.5 && k < 2.5 ? (1. - exp(-age * 1.6)) / 1.6 : (1. - exp(-age * 2.6)) / 2.6;
          vec3 p = aP + aV * (k > 2.5 && k < 3.5 ? age : drag); p.y -= .5 * g * age * age; p.y = max(p.y, .02);
          float s = aD.z; c.a = 1. - smoothstep(.55, 1., f);
          if (k < .5) { s *= .5 + f * 1.3; c.a *= .5 * (1. - f); } else if (k < 1.5) s *= sin(f * 3.1416); else if (k > 4.5) s *= min(1., f * 6.);
          vec4 w;
          if (k > 3.5 && k < 4.5) { s *= .25 + 1.5 * sqrt(f); c.a = (1. - f) * .9; w = viewMatrix * vec4(p + vec3(v.x, 0., v.y) * s * .5, 1.); }
          else {
            vec2 q = v * s * .5;
            if (k > 1.5 && k < 2.5) { float a = age * (5. + aD.z * 9.) + aD.x * 40.; q = vec2(q.x * cos(a) - q.y * sin(a) * .6, q.x * sin(a) * .8 + q.y * cos(a) * .7); q.y *= .45 + .55 * abs(cos(age * 7. + aD.x * 9.)); p.x += sin(age * 3. + aD.x * 50.) * .12; }
            w = viewMatrix * vec4(p, 1.); w.xy += q;
          }
          gl_Position = projectionMatrix * w;
        }`,
      fragmentShader: `varying vec2 v; varying vec4 c; varying float k;
        void main(){
          float r = length(v), a = c.a;
          if (k < .5) a *= smoothstep(1., .1, r);
          else if (k < 1.5) { float q = abs(v.x) * abs(v.y); a *= smoothstep(.10, .0, q) * smoothstep(1., .55, r); }
          else if (k < 2.5) a *= 1.;
          else if (k < 3.5) a *= smoothstep(1., .85, r);
          else if (k < 4.5) a *= smoothstep(.72, .84, r) * smoothstep(1., .9, r);
          else { vec2 p = vec2(abs(v.x) * 1.15, v.y * 1.1 + .12 - .55 * abs(v.x)); a *= smoothstep(.80, .72, length(p)); }
          if (a < .01) discard;
          gl_FragColor = vec4(c.rgb, a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.InstancedMesh(g, this.mat, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; this.c = new T.Color(); this.dirty = false;
  }
  add(kind, x, y, z, vx, vy, vz, size, life, color, delay = 0) {
    const i = this.i; this.i = (i + 1) % this.max; this.c.set(color);
    this.aP.setXYZ(i, x, y, z); this.aV.setXYZ(i, vx, vy, vz); this.aD.setXYZW(i, this.t + delay, life, size, kind); this.aC.setXYZ(i, this.c.r, this.c.g, this.c.b); this.dirty = true; this.end = Math.max(this.end, this.t + delay + life);
  }
  dust(x, z, n = 5, power = 1, color = '#fff4dd') { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.5, 1.1) * power; this.add(DUST, x, 0.08, z, Math.cos(a) * v, rnd(0.2, 0.7) * power, Math.sin(a) * v, rnd(0.22, 0.42) * power, rnd(0.35, 0.6), color); } }
  spark(x, y, z, n, color, power = 1) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.6, 1.9) * power; this.add(SPARK, x, y, z, Math.cos(a) * v, rnd(0.8, 2.6) * power, Math.sin(a) * v, rnd(0.16, 0.34), rnd(0.4, 0.8), color, rnd(0, 0.12)); } }
  splash(x, z, n, color) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.6, 1.7); this.add(DROP, x, 0.1, z, Math.cos(a) * v, rnd(2.2, 4.2), Math.sin(a) * v, rnd(0.08, 0.2), rnd(0.55, 0.85), color); } this.hoop(x, z, 1.5, color, 0.6); }
  paper(x, y, z, n, colors, power = 1) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(1, 4.2) * power; this.add(PAPER, x, y, z, Math.cos(a) * v, rnd(3.5, 8.5) * power, Math.sin(a) * v, rnd(0.13, 0.26), rnd(1.6, 2.9), colors[i % colors.length], rnd(0, 0.18)); } }
  hoop(x, z, size, color, life = 0.55, delay = 0) { this.add(HOOP, x, 0.03, z, 0, 0, 0, size, life, color, delay); }
  heart(x, y, z, n, color) { for (let i = 0; i < n; i++) this.add(HEART, x + rnd(-0.5, 0.5), y, z + rnd(-0.5, 0.5), rnd(-0.4, 0.4), rnd(1.2, 2.4), rnd(-0.4, 0.4), rnd(0.2, 0.36), rnd(0.9, 1.5), color, rnd(0, 0.35)); }
  update(dt) {
    this.t += dt; const live = this.t < this.end; this.mesh.visible = live; this.mat.uniforms.t.value = this.t;
    if (this.dirty) { this.aP.needsUpdate = this.aV.needsUpdate = this.aD.needsUpdate = this.aC.needsUpdate = true; this.dirty = false; }
    return live;
  }
}
