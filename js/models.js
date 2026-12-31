// Materiais e peças em 3D. Não existe luz em tempo real aqui: um shader curtinho calcula o volume e o brilho,
// e o cenário parado já sai com a sombra gravada na cor. É isso que deixa o jogo leve.
import * as T from './vendor/three.js';
import { COLORS } from './data.js';

export const Q = Math.PI / 2;
const L = new T.Vector3(-0.45, 0.85, 0.36).normalize();
const SHADE = /* glsl */`
vec3 shade(vec3 N){
  float w = dot(N, vec3(${L.x.toFixed(4)}, ${L.y.toFixed(4)}, ${L.z.toFixed(4)})) * .5 + .5;
  return mix(vec3(.40, .36, .50), vec3(1.10, 1.06, 1.0), smoothstep(.08, .96, w)) + max(-N.y, 0.) * vec3(.05, .09, .07);
}`;
// a mesma conta em JS, pra gravar no cenário
export function shadeOf(x, y, z) {
  const w = (x * L.x + y * L.y + z * L.z) * 0.5 + 0.5, t = Math.min(1, Math.max(0, (w - 0.08) / 0.88)), s = t * t * (3 - 2 * t), b = Math.max(-y, 0);
  return [0.4 + 0.7 * s + 0.05 * b, 0.36 + 0.7 * s + 0.09 * b, 0.5 + 0.5 * s + 0.07 * b];
}

/* ---------- materiais ---------- */
// "Argila esmaltada": cor no vértice, volume suave, um brilho e contorno claro.
// Sem placa de vídeo (lite), a luz é calculada por vértice e o reflexo some: quase o mesmo visual por bem menos conta.
export const tune = { lite: false };
export const clay = (gloss = 0.5) => new T.ShaderMaterial({
  vertexColors: true, defines: tune.lite ? { LITE: 1 } : {}, uniforms: { gloss: { value: gloss } },
  vertexShader: /* glsl */`
    attribute float tint; varying vec3 vC;
    #ifdef LITE
      ${SHADE}
    #else
      varying vec3 vN, vV;
    #endif
    void main(){
      vec4 p = vec4(position, 1.); vec3 n = normal; vC = color;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC = mix(vC, vC * instanceColor, tint);
      #endif
      vec4 w = modelMatrix * p;
      #ifdef LITE
        vC *= shade(normalize(mat3(modelMatrix) * n));
      #else
        vN = mat3(modelMatrix) * n; vV = cameraPosition - w.xyz;
      #endif
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vC;
    #ifdef LITE
    void main(){ gl_FragColor = vec4(vC, 1.);
      #include <colorspace_fragment>
    }
    #else
    uniform float gloss; varying vec3 vN, vV; ${SHADE}
    void main(){
      vec3 N = normalize(vN), V = normalize(vV), H = normalize(V + vec3(${L.x.toFixed(4)}, ${L.y.toFixed(4)}, ${L.z.toFixed(4)}));
      float h = max(dot(N, H), 0.), rim = 1. - max(dot(N, V), 0.);
      gl_FragColor = vec4(vC * shade(N) + gloss * (pow(h, 70.) * .9 + pow(h, 9.) * .10) + vC * rim * rim * rim * .28, 1.);
      #include <colorspace_fragment>
    }
    #endif`,
});

// a mesma argila, com uma imagem no lugar da cor
export const clayMap = (map, gloss = 0.3) => new T.ShaderMaterial({
  uniforms: { map: { value: map }, gloss: { value: gloss } },
  vertexShader: /* glsl */`varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`uniform sampler2D map; uniform float gloss; varying vec2 vU; varying vec3 vN, vV; ${SHADE}
    void main(){ vec3 N = normalize(vN), H = normalize(normalize(vV) + vec3(${L.x.toFixed(4)}, ${L.y.toFixed(4)}, ${L.z.toFixed(4)})); gl_FragColor = vec4(texture2D(map, vU).rgb * shade(N) + gloss * pow(max(dot(N, H), 0.), 60.), 1.);
      #include <colorspace_fragment>
    }`,
});
// facho de luz: um cone que some nas beiras e na ponta
export const beam = (color, power = 0.5) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(color) }, k: { value: power } },
  vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform vec3 c; uniform float k; varying vec2 vU; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c, k * smoothstep(.0, .75, e) * (.25 + .75 * vU.y)); }',
});

// Quem está abaixo do tampo some atrás dele. A conta é feita aqui, sem precisar desenhar a mesa de novo a cada quadro.
const UNDER = /* glsl */`
void under(vec3 w){ if (w.y < -.34) { vec2 q = cameraPosition.xz + (w.xz - cameraPosition.xz) * (cameraPosition.y + .34) / (cameraPosition.y - w.y); if (dot(q, q) < 93.4) discard; } }`;
// Boneco de blocos: a skin é a textura, e braços, pernas e cabeça giram no próprio shader.
// holes: a skin tem camada de fora furada. clip: esconde o que passa por baixo da mesa. Só paga pela conta quem precisa dela.
export const figureMaterial = (map, holes = true, clip = false) => new T.ShaderMaterial({
  defines: { ...(holes && { HOLES: 1 }), ...(clip && { CLIP: 1 }) },
  uniforms: { map: { value: map }, rot: { value: Array.from({ length: 6 }, () => new T.Vector3()) }, flash: { value: 0 }, burn: { value: 0 } },
  vertexShader: /* glsl */`
    attribute float limb, layer; uniform vec3 rot[6]; varying vec2 vU; varying vec3 vS, vW; varying float vL; ${SHADE}
    mat3 turn(vec3 r){
      float a = cos(r.x), b = sin(r.x), c = cos(r.y), d = sin(r.y), e = cos(r.z), f = sin(r.z);
      return mat3(e, f, 0., -f, e, 0., 0., 0., 1.) * mat3(c, 0., -d, 0., 1., 0., d, 0., c) * mat3(1., 0., 0., 0., a, b, 0., -b, a);
    }
    void main(){
      int l = int(limb + .5); vec3 hip = vec3(0., 12., 0.), v = l == 1 ? vec3(0., 24., 0.) : l == 2 ? vec3(-6., 22., 0.) : l == 3 ? vec3(6., 22., 0.) : l == 4 ? vec3(-2.05, 12., 0.) : l == 5 ? vec3(2.05, 12., 0.) : hip;
      mat3 R = turn(rot[l]); vec3 p = R * (position - v) + v, n = R * normal;
      if (l > 0 && l < 4) { mat3 B = turn(rot[0]); p = B * (p - hip) + hip; n = B * n; }
      vU = uv; vL = layer; vS = shade(normalize(mat3(modelMatrix) * n));
      vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform float flash, burn; varying vec2 vU; varying vec3 vS, vW; varying float vL; ${UNDER}
    void main(){
      vec4 t = texture2D(map, vU);
      #ifdef CLIP
        under(vW);
      #endif
      #ifdef HOLES
        if (vL > .5 && t.a < .5) discard;
      #endif
      vec3 c = t.rgb * vS; gl_FragColor = vec4(mix(mix(c, dot(c, vec3(.3)) * vec3(.34, .22, .16), burn), vec3(1.), flash), 1.);
      #include <colorspace_fragment>
    }`,
});

/* ---------- montagem: junta tudo numa malha só, com a cor nos vértices ---------- */
const E = new T.Euler(), M = new T.Matrix4(), QT = new T.Quaternion(), C = new T.Color();
export class Kit {
  constructor() { this.list = []; this.base = null; }
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], tint = 0) {
    const g = new T.BufferGeometry(), n = geo.attributes.position.count;
    g.setAttribute('position', geo.attributes.position.clone()); g.setAttribute('normal', geo.attributes.normal.clone());
    g.setIndex(geo.index ? geo.index.clone() : Array.from({ length: n }, (_, i) => i));
    M.compose(new T.Vector3(...p), QT.setFromEuler(E.set(...r)), new T.Vector3(...s)); if (this.base) M.premultiply(this.base); g.applyMatrix4(M);
    C.set(color); const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('tint', new T.BufferAttribute(new Float32Array(n).fill(tint), 1));
    this.list.push(g); return this;
  }
  // tudo que for somado dentro de fn herda esta posição e rotação
  at(p, r, fn) { const old = this.base; this.base = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(1, 1, 1)); if (old) this.base.premultiply(old); fn(); this.base = old; return this; }
  done() { return T.mergeGeometries(this.list); }
  // versão pro cenário parado: a luz vira cor, e o material fica o mais barato que existe
  baked() {
    const g = this.done(), n = g.attributes.normal, c = g.attributes.color;
    for (let i = 0; i < n.count; i++) { const s = shadeOf(n.getX(i), n.getY(i), n.getZ(i)); c.setXYZ(i, Math.min(1, c.getX(i) * s[0]), Math.min(1, c.getY(i) * s[1]), Math.min(1, c.getZ(i) * s[2])); }
    g.deleteAttribute('normal'); g.deleteAttribute('tint'); return g;
  }
}
const memo = {}, geo = (k, f) => (memo[k] ||= f());
export const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
export const soft = (w, h, d, r = 0.03, s = 2) => geo(`s${w},${h},${d},${r},${s}`, () => new T.RoundedBoxGeometry(w, h, d, s, r));
export const cyl = (a, b, h, n = 18) => geo(`c${a},${b},${h},${n}`, () => new T.CylinderGeometry(a, b, h, n));
export const cap = (r, l, n = 10) => geo(`p${r},${l},${n}`, () => new T.CapsuleGeometry(r, l, 3, n));
export const ball = (r, n = 14) => geo(`o${r},${n}`, () => new T.SphereGeometry(r, n, Math.round(n * 0.7)));
export const ring = (r, t, n = 24, m = 6) => geo(`t${r},${t},${n},${m}`, () => new T.TorusGeometry(r, t, m, n));

/* ---------- as seis peças. Todas olham pra +x ---------- */
const BRASS = '#ffc53d', DARK = '#2e2320', CREAM = '#fff8e6', WOOD = '#b06a34', LEATHER = '#bd6d2b', STEEL = '#c9d0d8';
const TOKEN = [
  function jumento(k, c) {
    const fur = '#b3a196', pale = '#e2d8cd';
    k.add(cap(0.15, 0.3, 14), fur, [0, 0.42, 0], [0, 0, Q]);
    for (const [x, z] of [[0.17, 0.08], [0.17, -0.08], [-0.17, 0.08], [-0.17, -0.08]]) k.add(cyl(0.042, 0.036, 0.3, 8), fur, [x, 0.22, z]).add(cyl(0.045, 0.05, 0.06, 8), DARK, [x, 0.09, z]);
    k.add(cap(0.085, 0.22), fur, [0.27, 0.58, 0], [0, 0, -0.65]).add(cap(0.085, 0.15), fur, [0.41, 0.7, 0], [0, 0, 1.15]).add(ball(0.082, 10), pale, [0.51, 0.655, 0]);
    for (const z of [-1, 1]) k.add(cap(0.028, 0.17, 6), fur, [0.31, 0.87, z * 0.065], [z * 0.28, 0, 0.18]).add(ball(0.02, 6), DARK, [0.42, 0.75, z * 0.075]);
    k.add(cap(0.03, 0.2, 6), DARK, [0.2, 0.68, 0], [0, 0, -0.65]).add(cap(0.018, 0.2, 6), DARK, [-0.35, 0.38, 0], [0, 0, -0.3]).add(soft(0.27, 0.05, 0.36), c, [-0.02, 0.57, 0]);
    for (const z of [-1, 1]) k.add(cyl(0.12, 0.09, 0.22), c, [-0.02, 0.45, z * 0.23]).add(ring(0.12, 0.016, 18, 5), BRASS, [-0.02, 0.56, z * 0.23], [Q, 0, 0]);
  },
  function moto(k, c) {
    for (const x of [-0.3, 0.32]) k.add(ring(0.155, 0.05, 20, 7), DARK, [x, 0.25, 0]).add(cyl(0.075, 0.075, 0.05, 12), STEEL, [x, 0.25, 0], [Q, 0, 0]).add(ring(0.11, 0.012, 18, 4), STEEL, [x, 0.25, 0]);
    k.add(soft(0.26, 0.18, 0.15, 0.04), STEEL, [0, 0.3, 0]).add(ball(0.13), c, [0.1, 0.53, 0], [0, 0, -0.2], [1.35, 0.8, 0.8]).add(soft(0.4, 0.075, 0.17, 0.035), DARK, [-0.19, 0.53, 0], [0, 0, 0.08]).add(soft(0.2, 0.09, 0.14, 0.04), c, [-0.34, 0.44, 0], [0, 0, 0.3]);
    for (const z of [-0.06, 0.06]) k.add(cyl(0.018, 0.018, 0.48, 6), STEEL, [0.27, 0.45, z], [0, 0, 0.3]);
    k.add(cap(0.02, 0.3, 6), DARK, [0.18, 0.72, 0], [Q, 0, 0]).add(ball(0.075, 10), CREAM, [0.28, 0.6, 0]).add(soft(0.18, 0.05, 0.1), c, [0.33, 0.43, 0], [0, 0, -0.1]).add(cap(0.032, 0.3, 7), STEEL, [-0.2, 0.2, 0.11], [0, 0, Q + 0.1]).add(soft(0.16, 0.15, 0.16), CREAM, [-0.4, 0.62, 0]);
  },
  function jangada(k, c) {
    for (let i = -2; i <= 2; i++) k.add(cap(0.052, +(0.72 - Math.abs(i) * 0.08).toFixed(2), 8), WOOD, [0, 0.13, i * 0.1], [0, 0, Q]);
    for (const x of [-0.22, 0.2]) k.add(box(0.05, 0.04, 0.52), LEATHER, [x, 0.19, 0]);
    k.add(soft(0.1, 0.12, 0.3), WOOD, [-0.3, 0.25, 0]).add(cyl(0.02, 0.028, 1, 8), WOOD, [0.16, 0.66, 0], [0, 0, 0.06]);
    const sh = new T.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(-0.32, -0.02, -0.56, 0.1); sh.quadraticCurveTo(-0.22, 0.42, 0, 0.86); sh.lineTo(0, 0);
    const g = new T.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: false, curveSegments: 10 }), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin(-pos.getX(i) * 5) * 0.1);
    g.computeVertexNormals(); k.add(g, c, [0.17, 0.3, 0]).add(box(0.1, 0.03, 0.012), BRASS, [0.09, 1.13, 0]);
  },
  function sanfona(k, c) {
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 0.75; k.add(box(0.055, i % 2 ? 0.46 : 0.52, i % 2 ? 0.24 : 0.29), i % 2 ? DARK : CREAM, [Math.sin(a) * 0.52, 0.42 + Math.cos(a) * 0.14 - 0.12, 0], [0, 0, -a]); }
    for (const d of [-1, 1]) k.at([d * 0.275, 0.4, 0], [0, 0, -d * 0.42], () => {
      k.add(soft(0.15, 0.58, 0.32, 0.04), c).add(box(0.155, 0.46, 0.02), BRASS, [0, 0, 0.16]);
      if (d > 0) for (let n = 0; n < 8; n++) k.add(box(0.09, 0.044, 0.03), CREAM, [0.09, -0.21 + n * 0.06, 0.15]);
      else for (let n = 0; n < 10; n++) k.add(ball(0.019, 6), CREAM, [-0.08, -0.18 + Math.floor(n / 2) * 0.09, n % 2 ? 0.05 : -0.05]);
    });
  },
  function chapeu(k, c) {
    k.add(ball(0.29, 18), LEATHER, [0, 0.26, 0], [0, 0, 0], [1, 0.95, 1]).add(cyl(0.42, 0.4, 0.035, 28), LEATHER, [0, 0.19, 0]).add(cyl(0.297, 0.3, 0.075, 28), c, [0, 0.25, 0]);
    const sh = new T.Shape(); sh.absarc(0, 0, 0.46, 0.12, Math.PI - 0.12);
    k.add(new T.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 20 }), LEATHER, [0.3, 0.16, 0], [0, Q, 0]);
    const st = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.045 : 0.1, a = (i / 10) * Math.PI * 2 + Q; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const star = new T.ExtrudeGeometry(st, { depth: 0.02, bevelEnabled: false });
    k.add(star, BRASS, [0.35, 0.42, 0], [0, Q, 0]); for (const z of [-0.23, 0.23]) k.add(star, c, [0.35, 0.32, z], [0, Q, 0], [0.65, 0.65, 1]);
    for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 6) * (Math.PI - 0.7); k.add(ball(0.019, 6), BRASS, [0.352, 0.16 + Math.sin(a) * 0.4, Math.cos(a) * 0.4]); }
  },
  function mandacaru(k, c) { k.add(cyl(0.25, 0.18, 0.26), c, [0, 0.2, 0]).add(ring(0.25, 0.03), c, [0, 0.33, 0], [Q, 0, 0]).add(cyl(0.23, 0.23, 0.02), '#4a2f20', [0, 0.335, 0]); cactus(k, 1, 0.33); },
];
export function cactus(k, z, y) {
  const m = '#35b357', rib = '#218a40', f = (n) => +(n * z).toFixed(3);
  const col = (r, l, p) => { k.add(cap(f(r), f(l)), m, p); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add(box(f(0.02), f(l + r), f(0.02)), rib, [p[0] + Math.cos(a) * r * z, p[1], p[2] + Math.sin(a) * r * z], [0, -a, 0]); } };
  col(0.095, 0.5, [0, y + 0.3 * z, 0]);
  for (const d of [-1, 1]) { const h = d > 0 ? 0.26 : 0.36; k.add(cap(f(0.055), f(0.12)), m, [d * 0.15 * z, y + h * z, 0], [0, 0, Q]); col(0.06, 0.17, [d * 0.24 * z, y + (h + 0.11) * z, 0]); }
  k.add(ball(f(0.055), 8), '#ff5c9d', [0, y + 0.67 * z, 0]);
}
const plinth = (k, i, h) => k.add(cyl(0.42, 0.45, h, 32), COLORS[i], [0, h / 2, 0]).add(ring(0.425, 0.02, 32, 6), BRASS, [0, h, 0], [Q, 0, 0]);
export function tokenGeometry(i) { const k = new Kit(); plinth(k, i, 0.06); TOKEN[i](k, COLORS[i]); return k.done(); }
export function plinthGeometry(i) { const k = new Kit(); plinth(k, i, 0.08); return k.done(); }

/* ---------- boneco com a skin ---------- */
// Roupa de volume (chapéu, véu, óculos). Medidas em pixels da skin: pé em 0, ombro em 24, topo da cabeça em 32.
// Cada item: [forma, posição, giro, parte do corpo que ele acompanha, amostra de cor pintada no canto da skin]
const HEAD = 1, BODY = 0, WEAR = {
  vaqueiro: () => [[cyl(6.7, 7, 0.7, 22), [0, 31.7, -0.6], [-0.2, 0, 0], HEAD, 0], [cyl(4.1, 4.9, 4, 18), [0, 33.6, -0.9], [-0.2, 0, 0], HEAD, 0], [cyl(4.95, 5.05, 1.2, 18), [0, 32.5, -0.7], [-0.2, 0, 0], HEAD, 1]],
  robo: () => [[cyl(0.4, 0.4, 3.4, 6), [0, 33.6, 0], [0, 0, 0], HEAD, 0], [ball(1.3, 10), [0, 35.8, 0], [0, 0, 0], HEAD, 1], [cyl(1.6, 1.6, 1.2, 12), [-4.5, 28, 0], [0, 0, Q], HEAD, 0], [cyl(1.6, 1.6, 1.2, 12), [4.5, 28, 0], [0, 0, Q], HEAD, 0]],
  freira: () => [[box(9.7, 9.6, 6.4), [0, 28.5, -1.4], [0, 0, 0], HEAD, 0], [box(8.7, 1.6, 8.8), [0, 31.9, 0], [0, 0, 0], HEAD, 1], [box(10.4, 9, 1.2), [0, 21.5, -2.9], [0.1, 0, 0], HEAD, 0], [cyl(4.4, 7, 12, 14), [0, 7, 0], [0, 0, 0], BODY, 0], [box(1, 4.4, 0.5), [0, 18.6, 2.3], [0, 0, 0], BODY, 2], [box(3, 1, 0.5), [0, 19.4, 2.3], [0, 0, 0], BODY, 2]],
  pedro: () => [...[-2.1, 2.1].map((x) => [ring(1.55, 0.34, 16, 5), [x, 28.1, 4.4], [0, 0, 0], HEAD, 0]), [box(1.2, 0.5, 0.4), [0, 28.3, 4.4], [0, 0, 0], HEAD, 0], [box(8.7, 2.4, 8.7), [0, 32, 0], [0, 0, 0], HEAD, 1], [box(8.8, 5, 4), [0, 29.6, -2.7], [0, 0, 0], HEAD, 1], [box(6, 1.6, 1), [0.8, 31.4, 4.3], [0, 0, -0.12], HEAD, 1],
    ...[-4.7, 4.7].map((x) => [cyl(2, 2, 1.4, 14), [x, 28, 0], [0, 0, Q], HEAD, 2]), [box(10.6, 0.9, 1.4), [0, 33.7, 0], [0, 0, 0], HEAD, 2], ...[-5, 5].map((x) => [box(0.9, 5, 1.4), [x, 31.2, 0], [0, 0, 0], HEAD, 2]), [box(0.6, 0.6, 5), [-4.8, 26.2, 2.6], [0.25, 0, 0], HEAD, 2]],
  vaneide: () => [[box(9.4, 13, 3.6), [0, 25.4, -3.1], [0, 0, 0], HEAD, 0], [box(8.8, 1.8, 8.8), [0, 32, 0], [0, 0, 0], HEAD, 0], ...[-4.4, 4.4].map((x) => [box(1, 7, 5), [x, 28.4, -1], [0, 0, 0], HEAD, 0]), ...[-4.5, 4.5].map((x) => [ring(0.8, 0.25, 10, 4), [x, 25.2, 1.6], [0, Q, 0], HEAD, 2]), [cyl(4.2, 6.6, 7.5, 14), [0, 9.6, 0], [0, 0, 0], BODY, 1], [cyl(4.5, 4.5, 1, 14), [0, 13.2, 0], [0, 0, 0], BODY, 2]],
  bambam: () => [[box(5.2, 1.4, 1), [0, 26.1, 4.3], [0, 0, 0], HEAD, 0], [cyl(4.5, 4.9, 2.6, 16), [0, 32.9, 0], [0, 0, 0], HEAD, 1], [box(6.4, 0.6, 4), [0, 31.9, 5.2], [0.12, 0, 0], HEAD, 1], [box(6.4, 11, 0.6), [0, 15.5, 2.5], [0, 0, 0], BODY, 2]],
};
const figures = {};
export const figureOf = (skin, sit) => figureGeometry(skin.slim, skin.wear || '', sit);
// sit: versão de quem está sentado, com a perna cortada onde a mesa começa
export function figureGeometry(slim, wear = '', sit = false) {
  const id = `${slim}${wear}${sit}`; if (figures[id]) return figures[id];
  const aw = slim ? 3 : 4, ax = 4 + aw / 2, list = [];
  const part = (u, v, w, h, d, x, y, limb, grow, layer) => {
    const g = new T.BoxGeometry(w + grow * 2, h + grow * 2, d + grow * 2), uv = g.attributes.uv, n = g.attributes.position.count;
    [[u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d], [u + d + w, v, w, d], [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h]].forEach(([a, b, fw, fh], f) => {
      const e = 0.02, l = (a + e) / 64, q = (a + fw - e) / 64, t = 1 - (b + e) / 64, m = 1 - (b + fh - e) / 64;
      [[l, t], [q, t], [l, m], [q, m]].forEach(([p, o], k) => uv.setXY(f * 4 + k, p, o));
    });
    if (layer) { const a = Array.from(g.index.array); g.setIndex([...a, ...a.slice().reverse()]); } // a camada de fora é furada: dá pra ver o avesso
    g.translate(x, y, 0); g.setAttribute('limb', new T.BufferAttribute(new Float32Array(n).fill(limb), 1)); g.setAttribute('layer', new T.BufferAttribute(new Float32Array(n).fill(layer), 1)); list.push(g);
  };
  const body = (p, grow, head, layer) => {
    part(...p[0], 8, 12, 4, 0, 18, 0, grow, layer); part(...p[1], 8, 8, 8, 0, 28, 1, head, layer);
    part(...p[2], aw, 12, 4, -ax, 18, 2, grow, layer); part(...p[3], aw, 12, 4, ax, 18, 3, grow, layer);
    const l = sit ? 5 : 12; part(...p[4], 4, l, 4, -2.05, 12 - l / 2, 4, grow, layer); part(...p[5], 4, l, 4, 2.05, 12 - l / 2, 5, grow, layer);
  };
  body([[16, 16], [0, 0], [40, 16], [32, 48], [0, 16], [16, 48]], 0, 0, 0); if (!wear) body([[16, 32], [32, 0], [40, 32], [48, 48], [0, 32], [0, 48]], 0.25, 0.5, 1);
  for (const [g0, p, r, limb, sw] of WEAR[wear]?.() || []) {
    const n = g0.attributes.position.count, g = new T.BufferGeometry(), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv.set([((sw % 4) * 2 + 1) / 64, 1 - ((sw >> 2) * 2 + 1) / 64], i * 2);
    g.setAttribute('position', g0.attributes.position.clone()); g.setAttribute('normal', g0.attributes.normal.clone()); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(g0.index ? g0.index.clone() : Array.from({ length: n }, (_, i) => i));
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(1, 1, 1))); g.setAttribute('limb', new T.BufferAttribute(new Float32Array(n).fill(limb), 1)); g.setAttribute('layer', new T.BufferAttribute(new Float32Array(n), 1)); list.push(g);
  }
  return (figures[id] = T.mergeGeometries(list));
}
export function skinTexture(skin) {
  const t = new T.CanvasTexture(skin.canvas); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.NearestFilter; t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t;
}

/* ---------- casinhas de platibanda. tint = 1 é a parte que recebe a cor do bairro ---------- */
export function houseGeometry() {
  const k = new Kit(), w = '#ffffff', trim = '#fff6e4';
  k.add(box(0.24, 0.19, 0.22), w, [0, 0.095, -0.02], undefined, undefined, 1).add(box(0.27, 0.22, 0.035), w, [0, 0.11, 0.095], undefined, undefined, 1).add(box(0.15, 0.06, 0.035), w, [0, 0.245, 0.095], undefined, undefined, 1)
    .add(box(0.29, 0.02, 0.05), trim, [0, 0.222, 0.095]).add(box(0.165, 0.02, 0.05), trim, [0, 0.28, 0.095]).add(cyl(0.17, 0.17, 0.22, 3), '#e2602f', [0, 0.205, -0.035], [Q, 0, Math.PI], [0.85, 1, 0.42])
    .add(box(0.062, 0.12, 0.012), '#3a2417', [-0.055, 0.062, 0.115]).add(box(0.065, 0.06, 0.012), '#ffe08a', [0.06, 0.11, 0.115]);
  return k.done();
}
export function manorGeometry() {
  const k = new Kit(), w = '#ffffff', trim = '#fff6e4';
  k.add(box(0.72, 0.48, 0.28), w, [0, 0.24, -0.01], undefined, undefined, 1); for (const y of [0.25, 0.49]) k.add(box(0.78, 0.032, 0.34), trim, [0, y, 0]);
  k.add(box(0.38, 0.11, 0.05), w, [0, 0.555, 0.12], undefined, undefined, 1).add(box(0.41, 0.024, 0.07), trim, [0, 0.62, 0.12]).add(ball(0.035, 8), BRASS, [0, 0.66, 0.12]);
  for (const x of [-0.26, -0.087, 0.087, 0.26]) k.add(box(0.08, 0.13, 0.014), '#ffe08a', [x, 0.375, 0.135]).add(box(0.08, x < 0 ? 0.165 : 0.11, 0.014), x < 0 ? '#3a2417' : '#ffe08a', [x, x < 0 ? 0.085 : 0.13, 0.135]);
  for (let i = 0; i < 11; i++) k.add(box(0.012, 0.085, 0.012), trim, [-0.35 + i * 0.07, 0.31, 0.165]); k.add(box(0.72, 0.016, 0.018), trim, [0, 0.355, 0.165]);
  return k.done();
}
// faixa de quem é o dono, na beira do tabuleiro
export const stripGeometry = () => new Kit().add(soft(0.95, 0.24, 0.4, 0.05), '#ffffff', undefined, undefined, undefined, 1).done();

/* ---------- dados. Faces: +y 1, -y 6, +x 2, -x 5, +z 3, -z 4 ---------- */
export const NORMAL = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 0, 1], 4: [0, 0, -1] };
const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
export const DIE = 0.82;
export function dieGeometry() {
  const k = new Kit().add(new T.RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.13), '#f0321e'), up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3();
  for (const n in PIP) { q.setFromUnitVectors(up, new T.Vector3(...NORMAL[n])); e.setFromQuaternion(q); for (const [a, b] of PIP[n]) { v.set(a * 0.21, DIE / 2, b * 0.21).applyQuaternion(q); k.add(cyl(0.078, 0.078, 0.014, 14), '#fff8e6', v.toArray(), [e.x, e.y, e.z]); } }
  return k.done();
}
export const coinGeometry = () => new Kit().add(cyl(0.2, 0.2, 0.055, 18), '#ffc21a').add(cyl(0.14, 0.14, 0.064, 14), '#ffdd66').done();

/* ---------- cenário parado ---------- */
export function stool(k, x, z) {
  k.at([x, -8, z], [0, Math.atan2(x, z), 0], () => {
    k.add(cyl(2, 1.85, 0.46, 32), LEATHER, [0, 5.62, 0]).add(ring(1.92, 0.13, 32, 6), WOOD, [0, 5.42, 0], [Q, 0, 0]).add(ring(1.6, 0.08, 24, 5), WOOD, [0, 1.8, 0], [Q, 0, 0]);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; k.add(cyl(0.18, 0.14, 5.5, 8), WOOD, [Math.cos(a) * 1.55, 2.7, Math.sin(a) * 1.55], [Math.sin(a) * 0.09, 0, -Math.cos(a) * 0.09]); }
  });
}
export function coffee(k, x, z) {
  k.at([x, -0.33, z], [0, 0.7, 0], () => {
    k.add(cyl(0.78, 0.52, 0.09, 28), '#e9eef0', [0, 0.05, 0]).add(cyl(0.44, 0.34, 0.6, 24), '#f4f7f8', [0, 0.38, 0]).add(ring(0.42, 0.03, 24, 6), '#2a6fc0', [0, 0.68, 0], [Q, 0, 0]).add(cyl(0.4, 0.4, 0.02, 24), '#3a1c0e', [0, 0.675, 0]).add(ring(0.17, 0.045, 14, 6), '#f4f7f8', [0.5, 0.38, 0]);
  });
}
