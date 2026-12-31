import { TILES, ICONS, TOKENS, COLORS, LEVELS, GAME, MAX_LV, EST_RENT, TURN_MS, LAP_BONUS, START_CASH, MUD_FEE, RIDE_FEE } from './data.js';
import { byId, current, ownedBy, options, tradable, groupOf, hasSet, rentAt, rentOf, redeemCost, sellValue, pawnValue, worth } from './engine.js';
import { createScene, tokenThumbs } from './scene.js';
import { SCENES, drawScene } from './scenes.js';
import { fileToSkin, loadSkin } from './skin.js';
import { hasFirebase, openOnline, openLocal } from './net.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), dlg = $('#dlg');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
const btn = (a, label, cls = '', extra = '') => `<button class="btn ${cls}" data-a="${a}" ${extra}>${label}</button>`;
const chip = (p) => (skins[p.id] ? `<span class="chip duo"><img class="face" style="--c:${COLORS[p.tok]}" src="${skins[p.id].face}" alt="Skin de ${esc(p.name)}"></span>` : `<img class="chip" src="${thumbs[p.tok]}" alt="${TOKENS[p.tok]}">`);
const pic = (t) => (t.foto ? `<img class="foto" src="${esc(t.foto)}" alt="">` : ICONS[t.icon]);
const soundText = () => `${muted ? '🔇' : '🔊'}<span class="lbl"> ${muted ? 'Som desligado' : 'Som ligado'}</span>`;
const drawSound = () => document.querySelectorAll('[data-a=mute]').forEach((b) => { b.innerHTML = soundText(); b.setAttribute('aria-label', muted ? 'Ligar o som' : 'Desligar o som'); });
const drawZoom = () => { const b = $('[data-a=zoom]'); if (b) { b.innerHTML = `🔍<span class="lbl"> ${view.close ? 'Afastar' : 'Ver de perto'}</span>`; b.setAttribute('aria-label', view.close ? 'Afastar a câmera' : 'Ver de perto'); b.classList.toggle('on', view.close); } };
const swatch = (t) => (t.color ? `--c:${t.color}` : '');

let net = null, S = null, queue = [], busy = false, online = {}, linked = true, boardReady = false, view = null, thumbs = [];
let skins = {}, skinJob = 0; // skins já carregadas, por jogador
let turnKey = '';
let managing = false, asked = 0;
let shown = {}; // posição e dinheiro que estão na tela enquanto a animação roda
let muted = store.get('ib-mudo') === '1';

/* ---------- som ---------- */
let ac;
function beep(f, d = 0.09, type = 'triangle', delay = 0, vol = 0.12) {
  if (muted) return;
  try {
    ac ||= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch { /* navegador sem áudio */ }
}
const sfx = {
  dice: () => [0, 0.09, 0.2, 0.34, 0.52, 0.75].forEach((t) => beep(150 + Math.random() * 130, 0.05, 'square', t, 0.06)),
  hop: () => beep(420, 0.05, 'triangle', 0, 0.07),
  up: () => [523, 659, 784].forEach((f, i) => beep(f, 0.12, 'triangle', i * 0.07)),
  down: () => [330, 247].forEach((f, i) => beep(f, 0.16, 'sawtooth', i * 0.1, 0.05)),
  card: () => [392, 494].forEach((f, i) => beep(f, 0.1, 'sine', i * 0.08)),
  turn: () => beep(660, 0.15, 'sine'),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', i * 0.14)),
};

/* ---------- skins ---------- */
async function gotSkins(map) {
  const job = ++skinJob, fresh = {};
  await Promise.all(Object.entries(map).map(async ([id, url]) => { try { fresh[id] = skins[id]?.url === url ? skins[id] : await loadSkin(url); } catch { /* ignora skin quebrada */ } }));
  if (job !== skinJob || !net) return;
  skins = fresh; if (S && !busy) render();
}
async function putSkin(id, url) {
  try { await net.setSkin(id, url); if (!net.local) store.set('ib-skin', url || ''); return true; } catch (e) { console.error(e); toast('O banco não aceitou a skin. Publique as regras novas (database.rules.json) no Firebase.', 7000); return false; }
}
function pickSkin(id) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/png,.png';
  f.onchange = async () => { try { const url = await fileToSkin(f.files[0]); if (net && await putSkin(id, url)) toast('Skin pronta!'); } catch (e) { toast(e.message, 5000); } };
  f.click();
}

/* ---------- entrada ---------- */
const urlCode = () => (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
function home() {
  net = null; S = null; boardReady = false; skins = {}; skinJob++; turnKey = ''; app.classList.remove('myturn'); document.title = GAME; queue = []; busy = false;
  const c = urlCode();
  view.demo(true); view.overview(); view.sit([0, 1, 2, 3, 4, 5].map((tok) => ({ id: `d${tok}`, tok, name: '' })));
  app.innerHTML = `<main class="menu panel"><h1>IFRN <span>Brothers</span></h1><p>Feche o bairro, levante as casas e quebre os amigos. De 2 a 6 jogadores.</p>
  ${hasFirebase ? `<label>Teu nome<input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(store.get('ib-nome'))}"></label>
    ${c ? btn('enter', `Entrar na sala ${esc(c)}`) : btn('create', 'Criar sala')}
    <div class="row"><input type="text" class="grow" style="width:auto" id="code" maxlength="6" autocapitalize="characters" placeholder="Código da sala" aria-label="Código da sala" value="${esc(c)}"><button class="btn alt" data-a="enter">Entrar</button></div>
    ${c ? '<button class="link" data-a="create">Criar outra sala</button>' : ''}<hr>`
    : '<p class="note">O modo online liga quando as chaves do Firebase entram em <b>js/config.js</b>.</p>'}
  ${btn('local', 'Jogar neste aparelho', hasFirebase ? 'alt' : '')}
  <div class="row"><button class="link" data-a="rules">Como se joga</button><button class="link" data-a="mute">${soundText()}</button></div></main>`;
}
async function enter(code, el) {
  const name = $('#name').value.trim();
  if (!name) { $('#name').focus(); return toast('Bota teu nome primeiro.'); }
  store.set('ib-nome', name); el.disabled = true;
  try {
    online = {}; linked = true;
    net = await openOnline({ code, name, onState: receive, onSkins: gotSkins, onPresence: (o) => { online = o; if (!busy) render(); }, onLink: (l) => { linked = l; if (!busy) render(); } });
    history.replaceState(null, '', `?sala=${net.code}`);
    const saved = store.get('ib-skin'); if (saved) putSkin(net.uid, saved);
    render();
  } catch (e) {
    console.error(e); el.disabled = false;
    toast(/^[A-ZÀ-Ý].*[.?)]$/.test(e.message) && !/firebase/i.test(e.message) ? e.message : 'Não consegui conectar. Confere a internet e a configuração do Firebase.');
  }
}

/* ---------- estado e animação ---------- */
// Quem está jogando neste aparelho: online é sempre tu; no modo local é quem está na vez.
const me = () => (net?.local ? (S.phase === 'play' ? (S.trade ? S.trade.to : current(S).id) : S.host) : net?.uid);
function receive(s) {
  queue.push(s);
  if (!busy) drain();
}
async function drain() {
  busy = true;
  while (queue.length) {
    const s = queue.shift(), fresh = !S || S.phase === 'lobby' || s.seq !== S.seq + 1 || queue.length > 3 || document.hidden;
    if (S && s.seq < S.seq) continue;
    const before = S; S = s;
    if (s.phase !== 'lobby') {
      if (fresh || !boardReady) snap();
      else { if (!managing) dlg.close(); drawActs(false); await animate(s, before); snap(); }
    }
    render();
  }
  busy = false; render();
}
const snap = () => { shown = Object.fromEntries(S.players.map((p) => [p.id, { pos: p.pos, cash: p.cash }])); };

// Se a aba ficar escondida a animação para; o limite de tempo evita que o jogo fique preso nela.
const until = (p, ms) => Promise.race([p, wait(ms)]);
const pieces = (id) => view.layout(S.players.map((p) => ({ id: p.id, tok: p.tok, out: p.out, skin: skins[p.id], pos: shown[p.id]?.pos ?? p.pos })), id);
/* cartão grande no meio da tela: todo mundo vê, e quem já leu pode tocar pra seguir */
let skipCard = null;
function showCard(html, cls, ms) {
  return new Promise((done) => {
    const g = document.createElement('div'); g.className = `gossip ${cls}`; g.innerHTML = `${html}<small class="skip">toque pra continuar</small>`; app.append(g);
    const born = Date.now(), end = () => { clearTimeout(t); skipCard = null; g.remove(); done(); }, t = setTimeout(end, ms);
    skipCard = () => { if (Date.now() - born > 900) end(); }; g.addEventListener('click', () => skipCard?.());
  });
}
const portrait = (p) => `<figure style="--c:${COLORS[p.tok]}"><img class="${skins[p.id] ? 'px' : ''}" src="${skins[p.id]?.face || thumbs[p.tok]}" alt=""><figcaption>${esc(p.name)}</figcaption></figure>`;
const value = (v) => (v ? `<strong class="val ${v > 0 ? 'good' : 'bad'}">${v > 0 ? '+' : '−'}${Math.abs(v)}</strong>` : '');
function noteCard(e) {
  const p = byId(S, e.p), t = TILES[e.i], q = e.to && byId(S, e.to);
  const right = t ? `<figure style="--c:${t.color || '#5a2a8c'}">${pic(t)}<figcaption>${t.name}</figcaption></figure>` : q ? portrait(q) : '';
  return showCard(`<article class="bigcard ${e.k}"><h2>${esc(e.h || 'ACONTECEU')}</h2><div class="who">${portrait(p)}${right ? `<b class="arrow">${q ? '⇄' : '➜'}</b>${right}` : ''}${value(e.v)}</div><p>${esc(e.x)}</p></article>`, 'full', 4300);
}
function sceneCard(e) {
  const p = byId(S, e.p), t = TILES[e.i], q = e.to && byId(S, e.to), c = SCENES[t.icon], me1 = !net.local && e.p === net.uid;
  const say = esc(c.fala).replace('{n}', me1 ? (/(^|[.!?] )\{n\}/.test(c.fala) ? 'Tu' : 'tu') : esc(p.name));
  return showCard(`<article class="bigcard bad cenario"><h2>${c.titulo}</h2>${drawScene(t.icon, skins[p.id]?.body || thumbs[p.tok])}<p>${say}</p>
    <div class="who pay">${portrait(p)}<b class="arrow">${e.debt ? 'deve' : 'paga'} ➜</b><strong class="val bad">${e.v}</strong>${q ? `<b class="arrow">➜</b>${portrait(q)}` : `<figure style="--c:#3c4257">${pic(t)}<figcaption>${t.name}</figcaption></figure>`}</div></article>`, 'full', 7600);
}
/* cartõezinhos de compra, venda, troca... */
function addNote(e) {
  const box = $('#notes'), p = byId(S, e.p), t = TILES[e.i]; if (!box || !p) return;
  const n = document.createElement('div'); n.className = `notice ${e.k}`; n.style.cssText = t?.color ? `--c:${t.color}` : `--c:${COLORS[p.tok]}`;
  n.innerHTML = `${chip(p)}<p>${esc(e.x)}</p>`; box.prepend(n); while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => n.classList.add('bye'), 5200); setTimeout(() => n.remove(), 5600);
}
const sitAll = () => view.sit(S.players.map((p) => ({ id: p.id, tok: p.tok, name: p.name, out: p.out, skin: skins[p.id] })));
async function animate(s, before) {
  if (!shown[s.players[0].id]) snap();
  pieces(before.players[before.turn].id); view.mark([]);
  for (let i = 0; i < s.ev.length; i++) {
    const e = s.ev[i];
    if (e.t === 'dice') { sfx.dice(); await until(view.roll(e.d), 4200); await wait(950); }
    if (e.t === 'move') {
      const n = Math.abs(e.n), ms = n > 12 ? 120 : 240; // velocidade do boneco, por casa
      view.follow((e.from + e.n + 80) % 40);
      for (let k = 1; k <= n; k++) {
        shown[e.p].pos = (e.from + Math.sign(e.n) * k + 80) % 40;
        await until(view.hop(e.p, shown[e.p].pos, ms), 1400); sfx.hop();
      }
    }
    if (e.t === 'jump') { shown[e.p].pos = e.to; view.follow(e.to); await until(view.hop(e.p, e.to, 900), 2000); sfx.down(); }
    if (e.t === 'land') { pieces(e.p); view.mark([e.i]); await wait(450); view.mark([]); }
    if (e.t === 'note') { sfx.card(); if (managing) addNote(e); else await noteCard(e); }
    if (e.t === 'scene') { managing = false; dlg.close(); sfx.down(); await sceneCard(e); }
    if (e.t === 'card') {
      sfx.card();
      await showCard(`<article class="bigcard ${e.k}"><h2>MATUTAGE</h2><div class="matu">${ICONS.fofoca}<p>${esc(e.x)}</p></div><strong class="fx ${e.k}">${esc(e.fx)}</strong></article>`, 'full', 6000);
    }
    if (e.t === 'cash') {
      const mine = net.local || e.p === net.uid;
      shown[e.p].cash += e.d; drawPlayers(); floatCash(e.p, e.d);
      if (mine) (e.d > 0 ? sfx.up : sfx.down)();
      if (s.ev[i + 1]?.t !== 'cash') await wait(650);
    }
    if (e.t === 'buy' || e.t === 'build') { drawTiles(); sfx.up(); await until(view.pop(e.i), 900); }
    if (e.t === 'turn') { pieces(e.p); view.rest(shown[e.p].pos); view.cheer(e.p); }
    if (e.t === 'win') { sfx.win(); view.overview(); confetti(); }
  }
}
function floatCash(id, d) {
  const row = $(`.player[data-p="${CSS.escape(id)}"]`); if (!row) return;
  const f = document.createElement('span'); f.className = `float ${d > 0 ? 'up' : 'dn'}`; f.textContent = (d > 0 ? '+' : '−') + Math.abs(d);
  row.append(f); setTimeout(() => f.remove(), 1300);
}
function confetti() {
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:${COLORS[i % 6]};animation-delay:${Math.random()}s`;
    document.body.append(c); setTimeout(() => c.remove(), 4500);
  }
}

/* ---------- sala ---------- */
function lobby() {
  boardReady = false; turnKey = ''; app.classList.remove('myturn'); view.demo(true); sitAll();
  const host = net.local || S.host === net.uid, mine = byId(S, me());
  app.innerHTML = `<main class="menu panel">
  ${net.local ? '<h2>Quem vai jogar?</h2>' : `<div><p class="note">Código da sala</p><p class="code">${net.code}</p></div>
    <div class="row">${btn('share', 'Mandar convite')}</div>`}
  <div class="seats">${S.players.map((p) => `<div class="seat">${chip(p)}${net.local
    ? `<input type="text" class="grow" data-name="${p.id}" maxlength="14" value="${esc(p.name)}" aria-label="Nome do jogador"><button class="link" data-a="${skins[p.id] ? 'noskin' : 'skin'}" data-id="${p.id}">${skins[p.id] ? 'Tirar skin' : 'Skin'}</button>`
    : `<span class="grow">${esc(p.name)}${p.id === S.host ? ' <span class="note">(dono da sala)</span>' : ''}${online[p.id] ? '' : ' <span class="note">· offline</span>'}</span>`}
    ${host && p.id !== S.host ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}</div>`).join('')}</div>
  ${net.local && S.players.length < 6 ? btn('add', 'Adicionar jogador', 'alt') : ''}
  ${!net.local && mine ? `<div><p class="note" style="margin-bottom:6px">${skins[mine.id] ? 'Tua cor na partida' : `Tua peça no tabuleiro: ${TOKENS[mine.tok]}`}</p><div class="toks">${TOKENS.map((t, i) => `<button data-a="tok" data-i="${i}" title="${t}" aria-label="${t}" ${S.players.some((p) => p.tok === i) ? 'disabled' : ''}><img src="${thumbs[i]}" alt=""></button>`).join('')}</div>
    <div class="skin">${skins[mine.id] ? `<img src="${skins[mine.id].body}" alt="Tua skin">` : ''}<div class="grow">${btn('skin', skins[mine.id] ? 'Trocar skin' : 'Usar minha skin', 'alt', `data-id="${mine.id}"`)}${skins[mine.id] ? `<button class="link" data-a="noskin" data-id="${mine.id}">Tirar</button>` : ''}<p class="note">Senta na mesa e vira tua peça. PNG de skin do Minecraft, 64×64 ou 64×32.</p></div></div></div>` : ''}
  ${host ? `<label>Duração<select id="max"><option value="0">Até sobrar um</option><option value="15">15 rodadas (rápida)</option><option value="30">30 rodadas</option></select></label>` : ''}
  ${host ? btn('start', S.players.length < 2 ? 'Falta pelo menos mais um' : 'Começar partida', '', S.players.length < 2 ? 'disabled' : '') : '<p class="note">Esperando o dono da sala começar.</p>'}
  <div class="row"><button class="link" data-a="mute">${soundText()}</button><button class="link" data-a="quit">Sair</button></div></main>`;
  if (host) $('#max').value = S.max;
}

/* ---------- partida ---------- */
const actor = () => (net.local ? current(S).id : net.uid);
const myTurn = () => S.phase === 'play' && current(S).id === actor();
function buildTable() {
  view.demo(false);
  app.innerHTML = `<div class="left"><div class="title panel"><h2>IFRN <span>Brothers</span></h2><p class="note" id="info"></p></div><div class="plist panel"></div><div class="log panel"></div></div>
  <div class="tools"><button data-a="zoom"></button><button data-a="flat">Cima</button><button data-a="turn">Girar</button><button data-a="mute"></button><button data-a="rules" class="help" aria-label="Como se joga">?</button><button data-a="askquit" aria-label="Sair da partida">✕</button></div>
  <div class="turn panel" id="turn"></div><div class="dock" id="acts"></div><div id="notes" aria-live="polite"></div>`;
  boardReady = true; view.restDice(S.dice); view.overview();
}
function drawTiles() {
  view.sync(S.own, (id) => byId(S, id).tok);
  view.mark(S.step === 'ride' && !busy && myTurn() && current(S).cash >= RIDE_FEE ? TILES.map((_, i) => i).filter((i) => i !== current(S).pos) : []);
}
const away = (p) => !net.local && !p.out && !online[p.id];
// Quem está devendo aparece no negativo, em vermelho.
const money = (p) => { const v = (shown[p.id]?.cash ?? p.cash) - (S.debt && !busy && p === current(S) ? S.debt.amt : 0); return `<span class="money ${v < 0 ? 'neg' : ''}">${v}</span>`; };
function drawPlayers() {
  const boss = !net.local && (S.host === net.uid || !online[S.host]);
  $('.plist').innerHTML = S.players.map((p) => `<div class="player ${S.phase === 'play' && p === current(S) ? 'now' : ''} ${p.out ? 'out' : ''}" data-p="${p.id}">${chip(p)}<span class="grow"><span class="name">${esc(p.name)}${p.id === net.uid ? ' (tu)' : ''}</span><span class="dots">${p.out ? 'quebrou' : away(p) ? 'offline' : ownedBy(S, p.id).sort((a, b) => (TILES[a].group > TILES[b].group ? 1 : -1)).map((i) => `<i class="${hasSet(S, i) ? 'full' : ''}" title="${TILES[i].name}" style="${swatch(TILES[i])}"></i>`).join('')}</span></span>
  ${away(p) && boss && S.phase === 'play' ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}${money(p)}</div>`).join('');
}
const say = (t) => `<p class="say">${t}</p>`;
const deedCard = (t, line) => `<div class="deed" style="${swatch(t)}"><header><h3>${t.name}</h3></header><div class="body">${pic(t)}<p>${line}</p></div></div>`;
const monopoly = (i) => groupOf(i).map((j) => TILES[j].name).join(' + ');
const key = '<kbd>espaço</kbd>';
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const BIG = {
  roll: ico('<rect x="2.500" y="8" width="13" height="13" rx="3"/><path d="M8 5l2.500-2.500a2 2 0 0 1 2.800 0l8 8a2 2 0 0 1 0 2.800L18.500 16"/><path stroke-width="3" d="M6.500 12h.01M11.500 17h.01M11.500 12h.01M6.500 17h.01"/>'),
  mine: ico('<path d="M3 11l6-5 6 5v9H3z"/><path d="M7.500 20v-5h3v5"/><path d="M12 5l3-2.500 6 5V20h-6"/>'),
  trade: ico('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), end: ico('<path d="M5 5l8 7-8 7zM18 5v14"/>'),
  buy: ico('<path d="M3 11l9-8 9 8v10H3z"/><path d="M12 10v7M8.500 13.500h7"/>'), pass: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
  settle: ico('<rect x="2.500" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>'), unstick: ico('<path d="M3 16h12l3-6h-6l-2-4H6v10"/><circle cx="7" cy="18" r="3"/><circle cx="17" cy="18" r="3"/>'),
};
BIG.goride = BIG.end; BIG.askbust = BIG.pass; BIG.decline = BIG.pass; BIG.skip = BIG.end; BIG.result = BIG.settle;
const big = (a, label, cls = '', extra = '') => `<button class="btn big ${cls}" data-a="${a}" ${extra}>${BIG[a]}<span>${label}</span></button>`;
function drawActs(on = !busy) {
  const box = $('#acts'), top = $('#turn'); if (!box) return;
  // no alto, de quem é a vez e o relógio; embaixo, os botões grandes
  const put = (text, buttons = '', card = '') => {
    const c = S.phase === 'play' ? current(S) : byId(S, S.winner), yours = S.phase === 'play' && myTurn();
    top.className = `turn panel ${yours ? 'yours' : ''}`; top.style.setProperty('--p', COLORS[c.tok]);
    top.innerHTML = `<div class="head">${chip(c)}<div class="grow"><h2>${S.phase === 'over' ? 'Fim de jogo' : yours && !net.local ? 'SUA VEZ!' : `Vez de ${esc(c.name)}`}</h2><p>${text}</p></div><span class="clock" role="timer"></span></div><div class="bar"><i></i></div>`;
    box.innerHTML = card + buttons; box.hidden = !buttons; drawClock();
  };
  if (S.phase === 'over') { put(`${esc(byId(S, S.winner).name)} é o novo dono de Assú!`, big('result', 'Ver resultado')); return; }
  const p = current(S), t = TILES[p.pos], nm = esc(p.name);
  if (!on) { put('Jogando…'); return; }
  if (!linked) { put('Sem conexão. Tentando voltar…'); return; }
  if (!myTurn()) {
    const doing = { roll: 'vai jogar os dados', buy: `tá pensando em comprar ${t.name}`, ride: 'tá escolhendo onde o mototáxi para', debt: 'tá negativado e se virando', end: 'tá fechando a vez' }[S.step];
    put(`${doing[0].toUpperCase()}${doing.slice(1)}.`, away(p) ? big('skip', 'Pular a vez (offline)', 'alt') : ''); return;
  }
  const who = '', up = (x) => x[0].toUpperCase() + x.slice(1);
  const waiting = S.trade && !net.local && S.trade.from === net.uid;
  const more = big('mine', 'Propriedades', 'alt') + (waiting ? big('decline', 'Cancelar troca', 'alt') : S.trade ? '' : big('trade', 'Propor troca', 'alt'));
  const wait4 = waiting ? ` Esperando ${esc(byId(S, S.trade.to).name)} responder a troca.` : '';
  if (S.step === 'roll' && p.stuck) put(who + up('tu tá atolado. Tire 7 ou mais pra sair.') + wait4, big('roll', `Tentar a sorte ${key}`) + big('unstick', `Chamar trator (${MUD_FEE})`, 'alt', p.cash < MUD_FEE ? 'disabled' : '') + more);
  else if (S.step === 'roll') put((S.again ? who + up('dados iguais! Joga de novo.') : who + up('jogue os dados.')) + wait4, big('roll', `Jogar dados ${key}`) + more);
  else if (S.step === 'buy') put(`Quer comprar ${t.name}?`, big('buy', p.cash < t.price ? 'Falta dinheiro' : `Comprar por ${t.price}`, '', p.cash < t.price ? 'disabled' : '') + big('pass', 'Deixar', 'alt'), deedCard(t, `${t.type === 'lot' ? `Aluguel a partir de ${t.rent}` : `Monopólio: ${monopoly(p.pos)}`}<br>Caixa: ${p.cash}`));
  else if (S.step === 'ride') {
    if (p.cash < RIDE_FEE) put('Sem dinheiro pro mototáxi.', big('pass', 'Seguir'));
    else put(`Mototáxi por ${RIDE_FEE}. Toque numa casa do tabuleiro ou escolha aqui.`, `<select id="ride" aria-label="Destino">${TILES.map((x, i) => (i === p.pos ? '' : `<option value="${i}">${x.name}${S.own[i] ? ` (${esc(byId(S, S.own[i].o).name)})` : x.price ? ` · ${x.price}` : ''}</option>`)).join('')}</select>${big('goride', 'Ir')}${big('pass', 'Ficar', 'alt')}`);
  } else if (S.step === 'debt') {
    const miss = S.debt.amt - p.cash;
    if (miss <= 0) put(who + up('já dá pra quitar a dívida.') + wait4, big('settle', `Pagar ${S.debt.amt}`) + more);
    else put(`${who + up('tu tá negativado em')} ${miss}. Venda, penhore ou troque pra não quebrar.${wait4}`, more + big('askbust', 'Declarar falência', 'bad'));
  } else {
    const can = ownedBy(S, p.id).some((i) => options(S, p.id, i).up);
    put(who + up(can ? 'tu tem monopólio e pode construir!' : 'negocie ou passe a rodada.') + wait4, more + big('end', `Passar a rodada ${key}`));
  }
}
/* ---------- relógio de 90 segundos ---------- */
let lastBeep = 0;
function drawClock() {
  const c = $('.clock'); if (!c || !S) return;
  const on = S.phase === 'play' && S.until, left = on ? Math.max(0, Math.min(TURN_MS, S.until - net.now())) : 0, sec = Math.ceil(left / 1000);
  c.textContent = on ? `${sec}s` : ''; c.classList.toggle('low', on && sec <= 15);
  const b = $('.bar i'); b.style.transform = `scaleX(${left / TURN_MS})`; b.classList.toggle('low', on && sec <= 15);
  if (on && sec <= 10 && sec > 0 && sec !== lastBeep && !busy && myTurn()) { lastBeep = sec; beep(880, 0.06, 'square', 0, 0.05); }
}
setInterval(() => {
  if (!S || !net?.send || S.phase !== 'play' || !boardReady) return;
  drawClock();
  // Quem está na vez encerra na hora; os outros só entram se ele sumiu.
  const late = net.now() - S.until;
  if (busy || !S.until || late < (myTurn() ? 0 : 3000) || asked === S.seq) return;
  asked = S.seq; managing = false; dlg.close();
  net.send({ t: 'timeout', until: S.until }, actor()).then((ok) => { if (!ok) setTimeout(() => { asked = 0; }, 2000); }).catch(() => { asked = 0; });
}, 250);

function render() {
  if (!S || !net) return;
  if (S.phase === 'lobby') return lobby();
  if (!boardReady) { snap(); buildTable(); }
  drawTiles(); sitAll(); if (!busy) snap(); pieces(S.phase === 'play' ? current(S).id : null); drawPlayers(); drawActs();
  $('#info').textContent = `Rodada ${Math.min(S.round, S.max || Infinity)}${S.max ? ` de ${S.max}` : ''}${net.local ? '' : ` · sala ${net.code}`}`;
  drawSound(); drawZoom();
  $('.log').innerHTML = S.log.slice().reverse().map((l) => `<p>${esc(l)}</p>`).join('');
  // Chegou a vez: aviso grande no meio, som, borda na tela e título da aba.
  const mineNow = S.phase === 'play' && myTurn(), tk = `${S.round}-${S.turn}`;
  app.classList.toggle('myturn', mineNow); if (mineNow) app.style.setProperty('--p', COLORS[current(S).tok]);
  document.title = mineNow && !net.local ? '▶ SUA VEZ! IFRN Brothers' : GAME;
  if (!busy && turnKey !== tk) {
    turnKey = tk;
    if (mineNow) {
      const c = current(S), b = document.createElement('div'); b.className = 'splash'; b.style.setProperty('--p', COLORS[c.tok]);
      b.innerHTML = `${chip(c)}<h2>${net.local ? `Vez de ${esc(c.name)}` : 'SUA VEZ!'}</h2>`; app.append(b); setTimeout(() => b.remove(), 2000);
      [523, 659, 880].forEach((f, i) => beep(f, 0.2, 'triangle', i * 0.12)); if (!net.local) navigator.vibrate?.([120, 60, 120]);
    }
  }
  if (managing && (!myTurn() || S.phase !== 'play')) { managing = false; dlg.close(); }
  if (managing && !busy) mine();
  if (!busy && S.phase === 'over' && dlg.dataset.k !== `r${S.seq}`) result();
  if (!busy && S.trade && S.trade.to === me() && dlg.dataset.k !== `t${S.seq}`) tradeAsk();
}

/* ---------- janelas ---------- */
function open(html, key = '') { dlg.dataset.k = key; dlg.innerHTML = `<div class="sheet">${html}</div>`; if (!dlg.open) dlg.showModal(); }
const close = '<button class="btn alt" data-a="close">Fechar</button>';
function deed(i) {
  const t = TILES[i], o = S.own[i], who = S.phase === 'play' ? actor() : null, can = who && !busy ? options(S, who, i) : {};
  let h = deedCard(t, t.tag);
  if (t.price) {
    const row = (a, b, on) => `<tr class="${on ? 'on' : ''}"><td>${a}</td><td>${b}</td></tr>`, set = o && hasSet(S, i);
    h += `<table>${row('Dono', o ? esc(byId(S, o.o).name) + (o.pawn ? ' (penhorado)' : '') : 'ninguém')}${row('Preço', t.price)}`;
    if (t.type === 'lot') h += row('Aluguel do terreno', t.rent, o && !set) + row(`Com o bairro completo (${groupOf(i).length} casas do tabuleiro)`, rentAt(i, 0, true), set && !o.lv) + [1, 2, 3, 4].map((l) => row(`Com ${LEVELS[l].toLowerCase()}`, rentAt(i, l), o?.lv === l)).join('') + row('Cada construção custa', t.up);
    else { const g = EST_RENT[t.group], n = o ? groupOf(i).filter((j) => S.own[j]?.o === o.o).length : 0; h += row('Monopólio', monopoly(i)) + g.map((x, k) => row(k === g.length - 1 ? 'Com o monopólio completo' : `Com ${k + 1} de ${g.length}`, `dados × ${x}`, n === k + 1)).join(''); }
    h += '</table>';
    if (o && o.o === who) {
      if (t.type === 'lot' && !set) h += `<p class="note">Pra construir, falta comprar: ${groupOf(i).filter((j) => S.own[j]?.o !== who).map((j) => TILES[j].name).join(', ')}.</p>`;
      else if (t.type === 'lot' && !can.up && o.lv < MAX_LV && myTurn()) h += '<p class="note">Construa por igual no bairro todo. Terreno penhorado e falta de dinheiro também travam a obra.</p>';
      const acts = (can.up ? btn('up', `Construir ${LEVELS[o.lv + 1].toLowerCase()} (${t.up})`, '', `data-i="${i}"`) : '') + (can.down ? btn('down', `Vender construção (+${t.up / 2})`, 'alt', `data-i="${i}"`) : '') + (can.pawn ? btn('pawn', `Penhorar (+${pawnValue(i)})`, 'alt', `data-i="${i}"`) : '') + (can.redeem ? btn('redeem', `Resgatar (${redeemCost(i)})`, '', `data-i="${i}"`) : '') + (can.sell ? btn('sell', `Vender pro banco (+${sellValue(S, i)})`, 'alt', `data-i="${i}"`) : '');
      if (acts) h += `<div class="acts">${acts}</div>`;
    }
  }
  open(h + close); if (t.group) view.mark(groupOf(i));
}
function mine() {
  const id = actor(), p = byId(S, id), l = ownedBy(S, id), miss = S.debt ? S.debt.amt - p.cash : 0;
  const groups = [...new Set(l.map((i) => TILES[i].group))], b = (a, i, label, c = 'alt') => `<button class="btn mini ${c}" data-a="${a}" data-i="${i}">${label}</button>`;
  const html = groups.map((g) => {
    const mineOf = l.filter((i) => TILES[i].group === g), all = groupOf(mineOf[0]), t = TILES[mineOf[0]], full = all.length === mineOf.length;
    return `<section class="grp" style="${swatch(t)}"><h3><span>${t.type === 'lot' ? t.short : all.map((j) => TILES[j].name).join(' + ')}</span><span>${full ? 'Monopólio!' : `${mineOf.length} de ${all.length}`}</span></h3>${mineOf.map((i) => {
      const o = S.own[i], can = options(S, id, i), x = TILES[i];
      return `<div class="prop"><span class="grow">${x.name}<small>${o.pawn ? 'penhorado' : x.type === 'lot' ? `${LEVELS[o.lv]} · aluguel ${rentAt(i, o.lv, full)}` : `aluguel dados × ${EST_RENT[g][mineOf.length - 1]}`}</small></span>${can.up ? b('up', i, `Construir (${x.up})`, '') : ''}${can.redeem ? b('redeem', i, `Resgatar (${redeemCost(i)})`, '') : ''}${can.down ? b('down', i, `Vender casa (+${x.up / 2})`) : ''}${can.pawn ? b('pawn', i, `Penhorar (+${pawnValue(i)})`) : ''}${can.sell ? b('sell', i, `Vender (+${sellValue(S, i)})`) : ''}</div>`;
    }).join('')}</section>`;
  }).join('');
  managing = true;
  open(`<h2>Propriedades de ${esc(p.name)}</h2><p>Caixa: <b>${p.cash}</b>${miss > 0 ? `. <b class="neg">Faltam ${miss} pra quitar a dívida.</b>` : ''}</p>${html || '<p class="note">Nada ainda. Compre onde cair.</p>'}
  ${html ? '<p class="note">Penhorar guarda o terreno pra resgatar depois. Vender devolve pro banco e outro pode comprar. Pra vender ou trocar um bairro, venda as casas antes.</p>' : ''}<div class="row">${S.debt && miss <= 0 ? btn('settle', `Pagar ${S.debt.amt}`) : ''}${close}</div>`, 'manage');
}
function tradeForm(toId) {
  const from = net.local ? current(S).id : net.uid, others = S.players.filter((p) => !p.out && p.id !== from), to = byId(S, toId || others[0].id);
  const list = (id, k) => tradable(S, id).map((i) => `<label><input type="checkbox" data-${k}="${i}"><span class="sw" style="${swatch(TILES[i])}"></span>${TILES[i].name}</label>`).join('') || '<p class="note">Nada pra trocar.</p>';
  open(`<h2>Propor troca</h2><label>Com quem<select id="with">${others.map((p) => `<option value="${p.id}" ${p === to ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
  <div class="trade"><div><h3>Tu dá</h3>${list(from, 'give')}<label>Dinheiro<input type="number" id="pay" min="0" max="${byId(S, from).cash}" value="0"></label></div>
  <div><h3>Tu recebe</h3>${list(to.id, 'get')}<label>Dinheiro<input type="number" id="ask" min="0" max="${to.cash}" value="0"></label></div></div>
  <p class="note">Bairro com construção não entra em troca.</p><div class="row">${btn('offer', 'Mandar proposta')}${close}</div>`);
}
function tradeAsk() {
  const t = S.trade, a = byId(S, t.from), b = byId(S, t.to);
  const side = (ids, money) => [...ids.map((i) => TILES[i].name), money ? `${money} em dinheiro` : ''].filter(Boolean).map((x) => `<p>${x}</p>`).join('') || '<p>Nada</p>';
  open(`<h2>${esc(b.name)}, tem proposta de ${esc(a.name)}</h2><div class="trade"><div><h3>Tu recebe</h3>${side(t.give, t.pay)}</div><div><h3>Tu dá</h3>${side(t.get, t.ask)}</div></div>
  <div class="row">${btn('accept', 'Fechar negócio')}${btn('decline', 'Recusar', 'alt')}</div>`, `t${S.seq}`);
}
function result() {
  const r = S.players.slice().sort((a, b) => (b.id === S.winner) - (a.id === S.winner) || a.out - b.out || worth(S, b.id) - worth(S, a.id));
  open(`<h2>${esc(byId(S, S.winner).name)} é o dono de Assú!</h2><table>${r.map((p, i) => `<tr><td>${i + 1}. ${esc(p.name)}</td><td>${p.out ? 'quebrou' : worth(S, p.id)}</td></tr>`).join('')}</table>
  <div class="row">${btn('again', 'Jogar de novo')}${close}</div>`, `r${S.seq}`);
}
function rules() {
  open(`<h2>Como se joga</h2><ul class="rules">
  <li>Cada um começa com ${START_CASH}. Jogue os dados, ande e compre onde parar.</li>
  <li>Parou no que é dos outros? Paga aluguel. Passou na Feira? Ganha ${LAP_BONUS}.</li>
  <li>Cada bairro tem uma cor e 2 ou 3 casas no tabuleiro. Comprou todas? O aluguel dobra e dá pra construir até 3 casas e um sobrado em cada uma, sempre por igual.</li>
  <li>Estabelecimentos formam dois monopólios: <b>Bambam + Vaneide</b> (rosa) e <b>Josivan Solar + Educandário + Chafariz</b> (turquesa). Eles cobram pelos dados, e com o grupo completo o aluguel dispara.</li>
  <li>Tu tem 90 segundos pra jogar os dados e mais 90 pra agir. Acabou o tempo, a vez passa. Se estiver devendo, o jogo vende e penhora por ti.</li>
  <li>Na sala, cada um pode subir a própria skin de Minecraft em PNG. Ela senta na mesa e também vira tua peça no tabuleiro.</li>
  <li>Toque no tabuleiro pra ver de perto: a câmera acompanha a jogada, arrastar desliza, e tocar numa casa abre os detalhes. Pra afastar, toque no centro ou na mesa.</li>
  <li>No teclado, Z aproxima e afasta, espaço joga os dados e passa a rodada, e M liga ou desliga o som.</li>
  <li>Dados iguais dão direito a jogar de novo, até duas vezes seguidas.</li>
  <li>No Atoleiro, tire 7 ou mais ou pague ${MUD_FEE}. Na terceira tentativa tu sai de qualquer jeito.</li>
  <li>O Mototáxi leva pra qualquer casa por ${RIDE_FEE}.</li>
  <li>Na tua vez, abra Propriedades pra construir, vender ou penhorar. Troca é o jeito mais rápido de fechar bairro.</li>
  <li>Quem não consegue pagar quebra, e as propriedades dele ficam sem dono, à venda de novo. O último de pé vence, ou o mais rico se a partida tiver limite de rodadas.</li></ul>${close}`);
}
const confirmBox = (text, a, label) => open(`<h2>${text}</h2><div class="row">${btn(a, label, 'bad')}<button class="btn alt" data-a="close">Voltar</button></div>`);
let tt; function toast(m, ms = 3200) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }

/* ---------- cliques ---------- */
async function send(a, as = me()) {
  if (busy) return false;
  try { const ok = await net.send(a, as); if (!ok) toast('Essa jogada não vale agora.'); return ok; } catch (e) { console.error(e); toast('Não consegui enviar a jogada. Tenta de novo.'); return false; }
}
function quit() { net?.close(); net = null; dlg.close(); history.replaceState(null, '', location.pathname); home(); }
const wrap = {
  create: (el) => enter(null, el), enter: (el) => enter($('#code').value || urlCode() || '?', el),
  local: () => { net = { local: true }; net = openLocal({ onState: receive, onSkins: gotSkins }); render(); },
  rules, close: () => { managing = false; dlg.close(); }, quit: async () => { if (!net.local) await send({ t: 'leave' }); quit(); },
  askquit: () => (S.phase === 'over' ? quit() : confirmBox(net.local ? 'Encerrar a partida?' : 'Sair? Tu quebra e perde tudo.', net.local ? 'drop' : 'quit', 'Sair')), drop: quit,
  askbust: () => confirmBox('Declarar falência? Tu sai do jogo.', 'bust', 'Quebrar de vez'),
  mute: () => { muted = !muted; store.set('ib-mudo', muted ? '1' : ''); drawSound(); if (!muted) sfx.turn(); },
  share: async () => {
    const url = `${location.origin}${location.pathname}?sala=${net.code}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: GAME, text: `Bora jogar ${GAME}?`, url }); } catch { /* cancelou */ } return; }
    try { await navigator.clipboard.writeText(url); toast('Link copiado. Manda no grupo!'); } catch { toast(url); }
  },
  add: () => { const n = [2, 3, 4, 5, 6].find((i) => !byId(S, `L${i}`)); send({ t: 'join', name: `Jogador ${n}` }, `L${n}`); },
  skin: (el) => pickSkin(el.dataset.id), noskin: (el) => putSkin(el.dataset.id, null),
  tok: (el) => send({ t: 'tok', i: +el.dataset.i }), kick: (el) => send({ t: 'kick', id: el.dataset.id }),
  tile: (el) => { managing = false; deed(+el.dataset.i); }, mine, turn: () => view.turn(), flat: () => { view.flat(); drawZoom(); }, zoom: () => { if (view.close) view.away(); else view.zoomTile(shown[current(S).id].pos); drawZoom(); }, goride: () => send({ t: 'ride', i: +$('#ride').value }),
  trade: () => tradeForm(), result,
  offer: () => {
    const ids = (k) => [...dlg.querySelectorAll(`[data-${k}]:checked`)].map((e) => +e.dataset[k]), n = (q) => Math.max(0, Math.floor(+$(q).value || 0));
    const a = { t: 'offer', to: $('#with').value, give: ids('give'), get: ids('get'), pay: n('#pay'), ask: n('#ask') };
    if (!a.give.length && !a.get.length) return toast('Escolha pelo menos uma propriedade.');
    if (a.pay > byId(S, me()).cash || a.ask > byId(S, a.to).cash) return toast('Alguém não tem esse dinheiro todo.');
    dlg.close(); send(a);
  },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const a = el.dataset.a;
  if (wrap[a]) return wrap[a](el);
  const act = { t: a }; if (el.dataset.i) act.i = +el.dataset.i;
  if (dlg.contains(el) && !(managing && dlg.dataset.k === 'manage' && a !== 'settle')) { managing = false; dlg.close(); }
  send(act, a === 'again' ? (net.local ? S.host : net.uid) : undefined);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'max') send({ t: 'max', n: +e.target.value });
  if (e.target.id === 'with') tradeForm(e.target.value);
  if (e.target.dataset.name) send({ t: 'join', name: e.target.value }, e.target.dataset.name);
});
// Barra de espaço joga os dados ou passa a rodada. M liga e desliga o som.
document.addEventListener('keydown', (e) => {
  if (!S || !boardReady || dlg.open || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key.toLowerCase() === 'm' && !e.repeat) return wrap.mute();
  if ((e.key.toLowerCase() === 'z' || (e.key === 'Escape' && view.close)) && !e.repeat) return wrap.zoom();
  if (e.code === 'Space' && skipCard) { e.preventDefault(); if (!e.repeat) skipCard(); return; }
  if (e.code !== 'Space' || (e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible'))) return;
  e.preventDefault(); document.activeElement?.blur();
  if (!e.repeat && !busy && linked && myTurn() && ['roll', 'end'].includes(S.step)) send({ t: S.step });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ['name', 'code'].includes(e.target.id)) $('.menu .btn').click(); });
dlg.addEventListener('close', () => { if (S && boardReady && !busy) drawTiles(); });
dlg.addEventListener('cancel', (e) => { managing = false; if (dlg.dataset.k?.startsWith('t')) e.preventDefault(); });
// Primeiro toque aproxima; de perto, tocar numa casa abre os detalhes e tocar no miolo ou na mesa afasta.
function tapTile(i, x, z, inside) {
  if (!S || S.phase === 'lobby' || !boardReady || dlg.open) return;
  if (i >= 0 && S.step === 'ride' && !busy && myTurn() && i !== current(S).pos && current(S).cash >= RIDE_FEE) return void send({ t: 'ride', i });
  if (!view.close) { if (inside) view.zoomAt(x, z); } else if (i >= 0) deed(i); else view.away();
  drawZoom();
}
try {
  thumbs = tokenThumbs();
  view = await createScene($('#stage'), tapTile);
  $('#load').remove(); home();
  if (view.software) toast('Teu navegador tá sem placa de vídeo. Ative a aceleração de hardware nas configurações dele.', 9000);
} catch (e) { console.error(e); $('#load p').textContent = 'Não consegui abrir o 3D. Ative a aceleração de hardware do navegador ou tente em outro aparelho.'; }
