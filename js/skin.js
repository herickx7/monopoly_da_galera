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

// Bonecos desenhados aqui mesmo. As amostras do canto (0,0) pintam as peças de volume: chapéu, véu, óculos.
function sketch(tone, swatches, draw) {
  const [c, x] = canvas(64, 64), r = (col, ...a) => { x.fillStyle = col; x.fillRect(...a); };
  r(tone, 8, 0, 16, 8); r(tone, 0, 8, 32, 8); swatches.forEach((col, n) => r(col, (n % 4) * 2, (n >> 2) * 2, 2, 2));
  const wear = {
    torso: (col) => r(col, 16, 16, 24, 16), sleeve: (col, h = 12) => { for (const [a, b] of [[40, 16], [32, 48]]) { r(tone, a, b, 16, 16); r(col, a, b, 16, 4 + h); r(tone, a + 8, b, 4, 4); } },
    legs: (col, shoe = '#3a2417', h = 9) => { for (const [a, b] of [[0, 16], [16, 48]]) { r(col, a, b, 16, 16); r(shoe, a, b + 4 + h, 16, 12 - h); r(shoe, a + 8, b, 4, 4); } },
    eyes: (y = 12, brow = '#2a1a12') => { r('#ffffff', 9, y, 2, 1); r('#ffffff', 13, y, 2, 1); r('#1b1420', 10, y, 1, 1); r('#1b1420', 13, y, 1, 1); if (brow) { r(brow, 9, y - 1, 2, 1); r(brow, 13, y - 1, 2, 1); } },
    hair: (col, h = 4) => { r(col, 8, 0, 8, 8); r(col, 0, 8, 8, h); r(col, 16, 8, 16, h + 2); r(col, 8, 8, 8, 1); },
  };
  draw(r, wear); return c;
}
const made = {};
// quem não subiu skin: vaqueiro com a camisa e a fita do chapéu na cor do jogador
export function plainSkin(i, color) {
  return (made[i] ||= { url: `padrao${i}`, slim: false, wear: 'vaqueiro', canvas: sketch(['#c98a5e', '#8a5636', '#e3b088', '#a56b43', '#6e4329', '#d79c70'][i], ['#a4622c', color, '#8a4b22'], (r, w) => {
    w.hair('#2a1a12'); w.eyes(); r('#7a2f22', 11, 14, 3, 1); w.torso(color); r('#fff6e0', 23, 20, 2, 12); r('#8a4b22', 16, 30, 24, 2); r('#ffc53d', 23, 30, 2, 2); w.sleeve(color, 6); w.legs('#2f5fa0', '#6b3a1c', 8);
  }) });
}
// robô: corpo de lata, visor aceso e o peito na cor dele. Leva os retratos prontos, porque aparece na interface como uma skin.
export function robotSkin(i, color) {
  if (made[`robo${i}`]) return made[`robo${i}`];
  const c = sketch('#c3ccd6', ['#8f9aa6', color, '#ffd34d'], (r, w) => {
    r('#aab4bf', 8, 0, 8, 8); r('#18202f', 8, 10, 8, 4); r('#5ff2ff', 9, 11, 2, 2); r('#5ff2ff', 13, 11, 2, 2); r('#7d8894', 10, 15, 4, 1); r('#dfe6ec', 8, 8, 8, 1);
    w.torso('#c3ccd6'); r(color, 21, 21, 6, 5); r('#ffffff', 22, 22, 2, 1); r('#ffd34d', 22, 28, 1, 1); r('#5ff2ff', 24, 28, 1, 1); r('#ff6b5e', 26, 28, 1, 1); r('#8f9aa6', 16, 31, 24, 1);
    for (const [a, b] of [[40, 16], [32, 48]]) { r('#aab4bf', a, b, 16, 16); r(color, a, b + 4, 16, 2); r('#7d8894', a, b + 9, 16, 1); r('#5b6672', a, b + 13, 16, 3); r('#5b6672', a + 8, b, 4, 4); } w.legs('#8f9aa6', '#48525e', 8);
  });
  const [f, fx] = canvas(8, 8); fx.drawImage(c, 8, 8, 8, 8, 0, 0, 8, 8); return (made[`robo${i}`] = { url: `robo${i}`, slim: false, wear: 'robo', canvas: c, face: f.toDataURL(), body: f.toDataURL() });
}
const CAST = {
  freira: ['#e8b48c', ['#25252f', '#ffffff', '#ffc53d'], (r, w) => { w.eyes(12, null); r('#d98a72', 9, 13, 1, 1); r('#d98a72', 14, 13, 1, 1); r('#8a3a2c', 11, 14, 2, 1); r('#ffffff', 8, 8, 8, 2); r('#ffffff', 8, 10, 1, 6); r('#ffffff', 15, 10, 1, 6); w.torso('#25252f'); r('#ffffff', 20, 20, 8, 2); w.sleeve('#25252f', 9); w.legs('#25252f', '#15151b', 10); }],
  pedro: ['#a56b43', ['#111015', '#15131a', '#2f3650'], (r, w) => { w.hair('#15131a', 5); r('#dff3ff', 9, 11, 2, 2); r('#dff3ff', 13, 11, 2, 2); r('#1b1420', 10, 12, 1, 1); r('#1b1420', 13, 12, 1, 1); r('#15131a', 9, 10, 2, 1); r('#15131a', 13, 10, 2, 1); r('#5a2a1a', 10, 14, 4, 1); w.torso('#1f56e0'); r('#ffffff', 22, 23, 4, 4); r('#1f56e0', 23, 24, 2, 2); w.sleeve('#1f56e0', 5); w.legs('#2b2f42', '#e8edf2', 9); }],
  vaneide: ['#c98a5e', ['#3a1d14', '#8c3fd1', '#ffc53d'], (r, w) => { w.hair('#3a1d14', 8); w.eyes(12); r('#c5203a', 11, 14, 2, 1); r('#e58a7a', 9, 13, 1, 1); r('#e58a7a', 14, 13, 1, 1); w.torso('#8c3fd1'); r('#c98a5e', 22, 20, 4, 1); w.sleeve('#8c3fd1', 3); w.legs('#c98a5e', '#c5203a', 10); }],
  bambam: ['#8a5636', ['#1b1420', '#ff4fa0', '#fff3f8'], (r, w) => { w.hair('#1b1420', 3); w.eyes(11); r('#5a1f16', 11, 15, 2, 1); w.torso('#ff4fa0'); w.sleeve('#ff4fa0', 5); w.legs('#3a5a9a', '#2b2b38', 9); }],
};
export const castSkin = (name) => (made[name] ||= { url: name, slim: false, wear: name, canvas: sketch(...CAST[name]) });
