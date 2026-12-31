// Tudo que dá pra personalizar sem mexer nas regras: bairros, preços, cartas e ícones.
export const GAME = 'IFRN Brothers';
export const START_CASH = 1800;
export const LAP_BONUS = 180;
export const MUD = 10;
export const MUD_FEE = 50;
export const RIDE_FEE = 30;
export const TURN_MS = 90000; // tempo pra rolar os dados e, depois de rolar, pra agir
export const SELL = 0.7; // o banco recompra por 70% do preço
// Aluguel dos estabelecimentos: dados vezes este número, conforme quantos do mesmo monopólio o dono tem
export const EST_RENT = { dupla: [5, 12], trio: [5, 10, 18] };
export const MAX_LV = 4;
export const RENT_X = [1, 5, 12, 20, 28]; // aluguel com 0, 1, 2, 3 casas e sobrado

export const TOKENS = ['Jumento', 'Mototáxi', 'Jangada', 'Sanfona', 'Chapéu de couro', 'Mandacaru'];
export const COLORS = ['#f5302c', '#1583f5', '#12b85e', '#ffb300', '#9a3df0', '#ff5ca8'];
export const LEVELS = ['Terreno', '1 casa', '2 casas', '3 casas', 'Sobrado'];

// Do mais barato pro mais caro. Pra mudar a ordem de riqueza, troque os preços aqui.
export const BAIRROS = {
  parati: { name: 'Parati', price: 60, color: '#27bdf5', tag: 'O barquinho tá pago. A casa, não.' },
  alto: { name: 'Alto São Francisco', price: 90, color: '#f39a5f', tag: 'Subida é treino grátis de perna.' },
  janduis: { name: 'Janduís', price: 120, color: '#ffd51f', tag: 'Aqui até o cacto pede sombra.' },
  centro: { name: 'Centro', price: 150, color: '#93a4b3', tag: 'Um poste, um banco e muita história.' },
  boi: { name: 'Boichoco', price: 180, color: '#a4511f', tag: 'O boi é quem manda na rua.' },
  buraco: { name: "Buraco D'Água", price: 210, color: '#1f56e0', tag: 'Terreno com piscina natural no asfalto.' },
  fruta: { name: 'Frutilândia', price: 250, color: '#ff7a0f', tag: 'Cheiro de manga e dinheiro.' },
  cohab: { name: 'Cohab', price: 290, color: '#f0302f', tag: 'Casa igual, vizinho diferente.' },
  dom: { name: 'Dom Eliseu', price: 340, color: '#9438e0', tag: 'Portão eletrônico e carro na garagem.' },
  green: { name: 'Green Valley', price: 420, color: '#07b368', tag: 'Se perguntou o preço, não é pra você.' },
};
const EST_COLOR = { dupla: '#ff3f9b', trio: '#0c9aa6' };
// "cena" é a frase que aparece no alto enquanto a animação roda ({n} vira o nome de quem caiu). Sem frase, sem animação.
const est = (group, name, icon, tag, cena = '') => ({ type: 'est', group, color: EST_COLOR[group], name, short: name, price: 170, icon, tag, cena });
const card = () => ({ type: 'card', name: 'Matutage', icon: 'fofoca', tag: 'Tire uma carta e aguente o que vier.' });

// Pra usar uma imagem tua nesta casa: ponha o arquivo na pasta do projeto e escreva o caminho em "foto" (ex.: 'img/taxa.jpg').
const TAX = { type: 'tax', cena: 'Imposto do amor: {n} ganhou um abraço e perdeu 200!', name: 'Lulinha', icon: 'latinha', foto: '', amount: 200, tag: 'Imposto do amor: paga 200 com carinho. A latinha de Cana Braba é por tua conta.' };
const PEDRO = { type: 'tax', cena: 'Pedro Igor entrou na call e {n} teve que pagar 100 pila por ter humilhado ele!', name: 'Pedro Igor', icon: 'pedro', foto: '', amount: 100, tag: 'Entrou na call? Paga 100 por ter humilhado ele.' };

// 40 casas em sentido horário: um canto e nove casas, quatro vezes. Texto = bairro.
const LAYOUT = [
  { type: 'start', name: 'Feira', icon: 'feira', tag: `Passou por aqui, ganhou ${LAP_BONUS}.` },
  'parati', est('dupla', 'Bambam', 'calcinhaRosa', 'Varal sempre animado.', '{n} ficou pendurado no varal do Bambam!'), 'parati', 'alto', 'alto', card(), 'alto', 'janduis', 'janduis',
  { type: 'mud', name: 'Atoleiro', icon: 'atoleiro', tag: 'Choveu, atolou. Boa sorte.' },
  'janduis', est('trio', 'Chafariz', 'chafariz', 'Água pra todo mundo. De graça, nunca.'), 'centro', 'centro', 'centro', 'boi', PEDRO, 'boi', 'boi',
  { type: 'rest', name: 'Rede na Sombra', icon: 'rede', tag: 'Descansou, ganhou 60.' },
  'buraco', 'buraco', est('trio', 'Educandário', 'escola', 'Quem estuda cobra aluguel.', '{n} pagou a taxinha das freiras do Educandário, e sem dar um pio!'), 'fruta', 'fruta', 'fruta', 'cohab', est('dupla', 'Vaneide', 'calcinhaRoxa', 'Renda fina, aluguel grosso.', '{n} caiu no meio do desfile da Vaneide e pagou o figurino!'), 'cohab',
  { type: 'ride', name: 'Mototáxi', icon: 'moto', tag: `Pague ${RIDE_FEE} e desça onde quiser.` },
  'cohab', 'dom', 'dom', card(), 'dom', est('trio', 'Josivan Solar', 'sol', 'Aqui o sol trabalha de carteira assinada.', 'O sol do Josivan Solar não perdoa: {n} tostou!'), 'green', TAX, 'green',
];
const seen = {};
export const TILES = LAYOUT.map((t) => {
  if (typeof t !== 'string') return t;
  const b = BAIRROS[t], n = (seen[t] = (seen[t] || 0) + 1);
  return { type: 'lot', group: t, icon: t, name: `${b.name} ${n}`, short: b.name, price: b.price, color: b.color, tag: b.tag, rent: Math.round(b.price * 0.1), up: Math.round(b.price * 0.05) * 10 };
});

export const CARDS = [
  { x: 'Choveu forte, teu quintal virou piscina e tu cobrou entrada.', cash: 80 },
  { x: 'Vendeu dindin o verão inteiro.', cash: 60 },
  { x: 'Bateu o bingo com uma pedra só.', cash: 120 },
  { x: 'Rifou uma galinha e ela era tua mesmo.', cash: 70 },
  { x: 'Teu primo pediu emprestado "só até sexta".', cash: -60 },
  { x: 'A moto quebrou no meio da ponte.', cash: -90 },
  { x: 'Esqueceu a bomba do poço ligada a noite toda.', cash: -50 },
  { x: 'É teu aniversário! Cada jogador te dá 30.', each: 30 },
  { x: 'Deu uma festa e cobrou ingresso: 25 de cada um.', each: 25 },
  { x: 'Esqueceu a chave em casa. Volte 3 casas.', move: -3 },
  { x: 'Pegou carona numa carroceria. Ande 4 casas.', move: 4 },
  { x: 'Faltou coentro no feijão. Corra pra Feira.', goto: 0 },
  { x: 'Foi tirar foto na frente das mansões. Vá ao Green Valley.', goto: TILES.findIndex((t) => t.group === 'green') },
  { x: 'Confiou no atalho de barro. Vá direto pro Atoleiro.', mud: true },
  { x: 'O pedreiro voltou! Pague 40 por casa construída.', repair: 40 },
];

// rapaz moreno, de óculos e cabelo preto
function pedroArt() {
  return `<path fill="#1f56e0" d="M-84 0q0-62 58-66h52q58 4 58 66z"/><path fill="#a56b43" d="M-20-84h40v26q-20 18-40 0z"/><circle cy="-116" r="50" fill="#a56b43"/><circle cx="-50" cy="-112" r="10" fill="#a56b43"/><circle cx="50" cy="-112" r="10" fill="#a56b43"/>
    <path fill="#15131a" d="M-53-118q-8-64 53-64t53 64q-10-10-14-28-22 12-46 4-22-2-32 8-8 6-14 16z"/><path stroke-width="5" d="M-36-134q12-8 24-2M12-136q12-6 24 2"/>
    <rect x="-42" y="-126" width="36" height="28" rx="9" fill="#dff3ff" fill-opacity=".75" stroke-width="6"/><rect x="6" y="-126" width="36" height="28" rx="9" fill="#dff3ff" fill-opacity=".75" stroke-width="6"/><path stroke-width="6" d="M-6-114H6"/><path stroke-width="7" d="M-22-113v5M24-113v5"/><path d="M-14-84q14-8 28 0"/>`;
}
const k = '#1b1420';
const svg = (d) => `<svg viewBox="0 0 48 48" fill="none" stroke="${k}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const panty = (c) => svg(`<path fill="${c}" d="M6 14h36l-2 8c-8 1-12 6-12 14h-8c0-8-4-13-12-14z"/><path d="M7 18h34"/><path fill="#fff" d="m24 18-5-3v6zm0 0 5-3v6z"/>`);
export const ICONS = {
  centro: svg(`<path d="M14 42V14"/><path fill="#ffd34d" d="M9 8h10l-2 7h-6z"/><path fill="#a9713f" d="M22 27h20v4H22zM22 34h20v3H22z"/><path d="M25 37v5M39 37v5M6 42h38"/><path d="m27 27 3-6 3 6" />`),
  alto: svg(`<path fill="#6aa35a" d="M3 42c6-14 12-20 21-20s15 6 21 20z"/><path fill="#fff" d="M17 24v-8l7-6 7 6v8z"/><path d="M24 10V4M21.5 6.500h5"/><path fill="${k}" d="M22 24v-5h4v5z"/><path d="M24 24c-6 6 5 9-3 18" stroke-dasharray="3 3"/>`),
  janduis: svg(`<circle cx="37" cy="11" r="5" fill="#f58b4c"/><path fill="#4fa35c" d="M20 42V12a4 4 0 0 1 8 0v30z"/><path fill="#4fa35c" d="M20 32h-6a4 4 0 0 1-4-4v-7h5v5h5zM28 27h5v-6h5v7a4 4 0 0 1-4 4h-6z"/><path d="M5 42h38M24 14v3M24 22v3M24 31v3"/>`),
  parati: svg(`<path fill="#fff" d="M23 6v22H9z"/><path fill="#e4423f" d="M27 11v17h11z"/><path fill="#a9713f" d="M6 31h36l-5 8H12z"/><path d="M25 5v26M4 43q5-4 10 0t10 0 10 0 10 0"/>`),
  boi: svg(`<path fill="#fff" d="M13 14C7 15 4 11 5 5c3 4 6 4 10 5zM35 14c6 1 9-3 8-9-3 4-6 4-10 5z"/><path fill="#a9713f" d="M13 11h22l-1 17-4 6H18l-4-6z"/><path fill="#a9713f" d="m13 17-7 3 7 4zM35 17l7 3-7 4z"/><path fill="#f2c3b4" d="M16 31h16v6q-8 7-16 0z"/><path d="M19 20v2M29 20v2M21 36v1M27 36v1"/>`),
  buraco: svg(`<path fill="#8b8790" d="M3 24h42v17H3z"/><ellipse cx="24" cy="32" rx="15" ry="6" fill="#2b8fd6"/><path d="M15 32q4-3 8 0t8 0"/><path fill="#ffd34d" d="M22 20a5 5 0 0 1 9 0q3 0 4 2-2 3-4 3-2 6-9 4-5-1-6-7 4 1 6-2z"/><path d="M28 19v.5"/><path d="M8 28l3-2M37 27l3 2"/>`),
  fruta: svg(`<path fill="#f2b01e" d="M8 27c0-10 9-15 16-12s7 14 1 20-17 3-17-8z"/><path fill="#e4423f" d="M27 33c0-7 5-10 9-9s7 5 5 11-7 7-10 5-4-4-4-7z"/><path d="M22 15c0-4 2-7 5-9M36 24c0-3 1-4 3-6"/><path fill="#4fa35c" d="M26 8c5-4 10-3 13 0-4 4-9 4-13 0z"/>`),
  cohab: svg(`<path fill="#fff" d="M3 25h14v15H3zM17 25h14v15H17zM31 25h14v15H31z"/><path fill="#e4423f" d="m2 25 8-9 7 9zM17 25l7-9 7 9zM31 25l7-9 8 9z"/><path fill="#2b8fd6" d="M8 40v-9h4v9zM22 40v-9h4v9zM36 40v-9h4v9z"/><path d="M2 42h44"/>`),
  dom: svg(`<path fill="#fff" d="M5 20h26v21H5z"/><path fill="#5b4a8a" d="M3 14h31v6H3z"/><path fill="#8fd6ee" d="M10 25h16v7H10z"/><path fill="#c9c4d4" d="M31 27h12v14H31z"/><path d="M31 32h12M31 36h12M2 42h44"/><path fill="#ffd34d" d="m38 8 2 4 4 .5-3 3 1 4.500-4-2-4 2 1-4.500-3-3 4-.5z"/>`),
  green: svg(`<path fill="#ffd34d" d="m12 12 5 4 7-9 7 9 5-4-2 10H14z"/><path fill="#fff" d="M8 26h32v14H8z"/><path fill="#3f9e63" d="M5 26 24 19l19 7z"/><path d="M14 27v13M20 27v13M28 27v13M34 27v13"/><path fill="${k}" d="M22.500 40v-7h3v7z"/><path stroke="#2fa866" stroke-width="4" d="M3 42h42"/>`),
  calcinhaRosa: panty('#f57fb0'),
  calcinhaRoxa: panty('#a35be0'),
  chafariz: svg(`<path stroke="#2b8fd6" stroke-width="3" d="M24 26V9M24 10c-8-4-13 2-13 11M24 10c8-4 13 2 13 11M24 15c-4-1-6 2-6 7M24 15c4-1 6 2 6 7"/><path fill="#8fd6ee" d="M7 26h34l-5 9H12z"/><path fill="#c9c4d4" d="M20 35h8v5h-8z"/><path d="M13 42h22"/>`),
  escola: svg(`<path fill="#ffd34d" d="M6 22h36v19H6z"/><path fill="#e4423f" d="m24 8 13 14H11z"/><circle cx="24" cy="18" r="3" fill="#fff"/><path fill="#fff" d="M10 27h6v6h-6zM32 27h6v6h-6z"/><path fill="#2b8fd6" d="M20 41V29h8v12z"/><path d="M24 8V3h6v3h-6"/>`),
  sol: svg(`<circle cx="24" cy="24" r="10" fill="#ffc21a"/><path stroke-width="3" d="M24 4v5M24 39v5M4 24h5M39 24h5M10 10l3.500 3.500M34.500 34.500 38 38M38 10l-3.500 3.500M13.500 34.500 10 38"/><path fill="${k}" d="M16 21h7v3q-3.500 3-7 0zM25 21h7v3q-3.500 3-7 0z"/><path d="M20 29q4 3 8 0"/>`),
  feira: svg(`<path fill="#fff" d="M6 10h36l3 11H3z"/><path fill="#e4423f" d="M12 10h6l-1 11H9zM24 10h6l2 11h-8zM36 10h6l3 11h-6z"/><path d="M8 21v21M40 21v21"/><path fill="#a9713f" d="M8 31h32v7H8z"/><circle cx="15" cy="29" r="3" fill="#f58b4c"/><circle cx="22" cy="29" r="3" fill="#4fa35c"/><circle cx="29" cy="29" r="3" fill="#ffd34d"/>`),
  atoleiro: svg(`<path fill="#8a5a33" d="M3 34q6-6 13-3t15-1 14 4q-3 9-21 9T3 34z"/><path fill="#2b8fd6" d="M12 28 9 19h7l5-7h11l3 8 6 2-3 8z"/><path fill="#fff" d="m19 19 4-5h7l2 5z"/><path d="M12 38h5M28 39h7"/>`),
  rede: svg(`<path stroke="#a9713f" stroke-width="4" d="M7 42V8M41 42V8"/><path fill="#f58b4c" d="M8 15q16 25 32 0-3 21-16 21T8 15z"/><path d="M14 24l2 9M24 28v8M34 24l-2 9M21 9h5l-5 6h5M31 4h4l-4 5h4"/>`),
  moto: svg(`<circle cx="11" cy="34" r="7" fill="#fff"/><circle cx="37" cy="34" r="7" fill="#fff"/><path fill="#ffd34d" d="M11 32 17 22h13l5 9-8 3h-9z"/><path fill="${k}" d="M12 19h12v4H14z"/><path d="M30 22 28 12h6M37 34 30 21"/>`),
  fofoca: svg(`<path fill="#fff" d="M4 7h27v17H16l-7 7v-7H4z"/><path fill="#ffd34d" d="M21 28h23v12h-4v5l-6-5H21z"/><path d="M10 13h15M10 18h9"/><path stroke-width="3.500" d="M28 34h.1M33 34h.1M38 34h.1"/>`),
  pedro: svg(`<g transform="translate(24 47) scale(.26)" stroke-width="7">${pedroArt()}</g>`),
  latinha: svg(`<path fill="#d5dbe0" d="M15 7h18l3 5H12z"/><path fill="#16a3a0" d="M12 12h24v26H12z"/><path fill="#d5dbe0" d="M12 38h24l-3 5H15z"/><path fill="#fff3c4" d="M12 18h24v14H12z"/><path stroke="#2f9e44" stroke-width="3" d="M20 31V20M25 31V19M30 31V21"/><path stroke-width="1.500" d="M18.500 25h3M23.500 23h3M23.500 27h3M28.500 26h3"/><path stroke="#2f9e44" d="M25 20q-4-1-5-4M25 20q4-1 6-4"/><path fill="#fff" d="M21 5h6v3h-6z"/><path stroke="#fff" d="M15.500 14.500h6"/>`),
};
