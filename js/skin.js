// Lê o PNG de skin que o jogador escolheu (64x64, ou 64x32 do formato antigo) e prepara pra virar peça 3D.
export const SKIN_MAX = 30000;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return [c, x]; };
const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Não consegui ler essa imagem.')); i.src = src; });

// O formato antigo só tem um braço e uma perna: o outro lado é o espelho.
function mirror(c, x, sx, sy, dx, dy, w = 4, h = 12, d = 4) {
  const face = (ax, ay, bx, by, fw, fh) => { x.save(); x.translate(bx + fw, by); x.scale(-1, 1); x.drawImage(c, ax, ay, fw, fh, 0, 0, fw, fh); x.restore(); };
  face(sx + d, sy, dx + d, dy, w, d); face(sx + d + w, sy, dx + d + w, dy, w, d);
  face(sx, sy + d, dx + d + w, dy + d, d, h); face(sx + d + w, sy + d, dx, dy + d, d, h);
  face(sx + d, sy + d, dx + d, dy + d, w, h); face(sx + 2 * d + w, sy + d, dx + 2 * d + w, dy + d, w, h);
}

export async function loadSkin(url) {
  if (typeof url !== 'string' || url.length > SKIN_MAX || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url)) throw new Error('Skin inválida.');
  const im = await image(url);
  if (im.width !== 64 || im.height !== 64) throw new Error('Skin inválida.');
  const [c, x] = canvas(64, 64); x.drawImage(im, 0, 0);
  const slim = x.getImageData(54, 20, 2, 12).data.every((v, i) => i % 4 !== 3 || v === 0); // braço fino, de 3 pixels
  const aw = slim ? 3 : 4;
  // retratos pra interface, desenhados em 2D
  const [f, fx] = canvas(8, 8); fx.drawImage(c, 8, 8, 8, 8, 0, 0, 8, 8); fx.drawImage(c, 40, 8, 8, 8, 0, 0, 8, 8);
  const [b, bx] = canvas(16, 32);
  const part = (sx, sy, w, h, dx, dy) => bx.drawImage(c, sx, sy, w, h, dx, dy, w, h);
  part(8, 8, 8, 8, 4, 0); part(20, 20, 8, 12, 4, 8); part(44, 20, aw, 12, 4 - aw, 8); part(36, 52, aw, 12, 12, 8); part(4, 20, 4, 12, 4, 20); part(20, 52, 4, 12, 8, 20);
  part(40, 8, 8, 8, 4, 0); part(20, 36, 8, 12, 4, 8); part(44, 36, aw, 12, 4 - aw, 8); part(52, 52, aw, 12, 12, 8); part(4, 36, 4, 12, 4, 20); part(4, 52, 4, 12, 8, 20);
  return { url, canvas: c, slim, face: f.toDataURL(), body: b.toDataURL() };
}

// Arquivo escolhido pelo jogador -> PNG 64x64 limpo, pronto pra guardar.
export async function fileToSkin(file) {
  if (!file || file.size > 300000) throw new Error('Arquivo grande demais pra ser uma skin.');
  const src = URL.createObjectURL(file);
  try {
    const im = await image(src);
    if (im.width !== 64 || ![32, 64].includes(im.height)) throw new Error(`Skin precisa ter 64×64 ou 64×32. Essa tem ${im.width}×${im.height}.`);
    const [c, x] = canvas(64, 64); x.drawImage(im, 0, 0);
    if (im.height === 32) {
      mirror(c, x, 0, 16, 16, 48); mirror(c, x, 40, 16, 32, 48);
      const hat = x.getImageData(32, 0, 32, 16).data; let clear = false;
      for (let i = 3; i < hat.length; i += 4) if (hat[i] < 128) { clear = true; break; }
      if (!clear) x.clearRect(32, 0, 32, 16); // chapéu todo preenchido é fundo, não chapéu
    }
    const url = c.toDataURL('image/png');
    if (url.length > SKIN_MAX) throw new Error('Essa skin ficou pesada demais.');
    return url;
  } finally { URL.revokeObjectURL(src); }
}

// Boneco padrão de quem não subiu skin: vaqueiro com a camisa na cor do jogador.
const plain = {};
export function plainSkin(i, color) {
  if (plain[i]) return plain[i];
  const [c, x] = canvas(64, 64), tone = ['#c98a5e', '#8a5636', '#e3b088', '#a56b43', '#6e4329', '#d79c70'][i], r = (col, ...a) => { x.fillStyle = col; x.fillRect(...a); };
  r(tone, 0, 0, 32, 16); r('#2a1a12', 8, 0, 8, 8); r('#2a1a12', 0, 8, 8, 3); r('#2a1a12', 16, 8, 16, 5); r('#2a1a12', 8, 8, 8, 1);
  r('#ffffff', 9, 12, 2, 1); r('#ffffff', 13, 12, 2, 1); r('#1b1420', 10, 12, 1, 1); r('#1b1420', 13, 12, 1, 1); r('#2a1a12', 9, 11, 2, 1); r('#2a1a12', 13, 11, 2, 1); r('#7a2f22', 11, 14, 3, 1);
  r(color, 16, 16, 24, 16); r('#fff6e0', 23, 20, 2, 12); r('#8a4b22', 16, 30, 24, 2); r('#ffc53d', 23, 30, 2, 2);
  for (const [a, b] of [[40, 16], [32, 48]]) { r(color, a, b, 16, 10); r(tone, a, b + 10, 16, 6); r(tone, a + 8, b, 4, 4); }
  for (const [a, b] of [[0, 16], [16, 48]]) { r('#2f5fa0', a, b, 16, 12); r('#6b3a1c', a, b + 12, 16, 4); }
  r('#a4622c', 40, 0, 8, 8); r('#a4622c', 32, 8, 32, 2); r('#ffc53d', 32, 10, 32, 1); r('#8a4b22', 40, 7, 8, 1); // chapéu
  return (plain[i] = { url: `padrao${i}`, canvas: c, slim: false });
}
