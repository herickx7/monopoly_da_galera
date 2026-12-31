import { TILES, ICONS, TOKENS, COLORS, LEVELS, GAME, LAP_BONUS, START_CASH, MUD_FEE, RIDE_FEE } from './data.js';
import { byId, current, ownedBy, options, tradable, partner, hasPair, rentAt, rentOf, redeemCost, pawnValue, worth, colorOf } from './engine.js';
import { hasFirebase, openOnline, openLocal } from './net.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), dlg = $('#dlg');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
const btn = (a, label, cls = '', extra = '') => `<button class="btn ${cls}" data-a="${a}" ${extra}>${label}</button>`;
const chip = (p) => `<span class="chip" style="--c:${colorOf(p)}">${TOKENS[p.tok]}</span>`;

let net = null, S = null, queue = [], busy = false, online = {}, linked = true, boardReady = false;
let shown = {}; // posição e dinheiro que estão na tela enquanto a animação roda
let muted = store.get('pv-mudo') === '1';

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

/* ---------- ilustração ---------- */
const palm = (x, y, h) => `<g transform="translate(${x} ${y})"><path d="M0 0q${h * 0.05} ${-h / 2} 0 ${-h}" stroke="#1b1420" stroke-width="${h * 0.07}" fill="none"/>${[0, 40, 80, 120, 160, 200, 240, 280, 320].map((r) => `<path transform="translate(0 ${-h}) rotate(${r})" d="M0 0 ${h * 0.34}-${h * 0.09} ${h * 0.4} 0 ${h * 0.34} ${h * 0.09}z" fill="#1b1420"/>`).join('')}</g>`;
const scene = (cls, sky, sun, land) => `<svg class="${cls}" viewBox="0 0 500 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="${sky}" d="M0 0h500v500H0z"/><circle cx="250" cy="385" r="105" fill="${sun}"/><path fill="${land}" d="M0 400q125-35 250-8t250-14v122H0z"/><path fill="none" stroke="${sun}" stroke-width="5" stroke-linecap="round" d="M190 430h120M215 450h70M232 470h36"/>${palm(65, 420, 170)}${palm(125, 425, 105)}${palm(435, 415, 190)}${palm(375, 422, 95)}</svg>`;

/* ---------- entrada ---------- */
const urlCode = () => (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
function home() {
  net = null; S = null; boardReady = false; queue = []; busy = false;
  const c = urlCode();
  app.innerHTML = `<main class="home"><div class="hero">${scene('', '#f0703f', '#ffd34d', '#0f2a33')}<h1>Patrão<br>do Vale</h1></div>
  <div class="enter"><p>Compre o bairro, cobre o aluguel e quebre os amigos. De 2 a 6 jogadores.</p>
  ${hasFirebase ? `<label>Teu nome<input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(store.get('pv-nome'))}"></label>
    ${c ? btn('enter', `Entrar na sala ${esc(c)}`) : btn('create', 'Criar sala')}
    <hr><label>Tem um código?<span class="row"><input type="text" class="grow" id="code" maxlength="6" autocapitalize="characters" value="${esc(c)}"><button class="btn alt" data-a="enter">Entrar</button></span></label>
    ${c ? '<button class="link" data-a="create">Criar outra sala</button>' : ''}<hr>`
    : '<p class="note box">O modo online liga quando as chaves do Firebase entram em <b>js/config.js</b>. Até lá, dá pra jogar todo mundo neste aparelho.</p>'}
  ${btn('local', 'Jogar neste aparelho', hasFirebase ? 'alt' : '')}
  <button class="link" data-a="rules">Como se joga</button></div></main>`;
}
async function enter(code, el) {
  const name = $('#name').value.trim();
  if (!name) { $('#name').focus(); return toast('Bota teu nome primeiro.'); }
  store.set('pv-nome', name); el.disabled = true;
  try {
    online = {}; linked = true;
    net = await openOnline({ code, name, onState: receive, onPresence: (o) => { online = o; if (!busy) render(); }, onLink: (l) => { linked = l; if (!busy) render(); } });
    history.replaceState(null, '', `?sala=${net.code}`);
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
      else { dlg.close(); drawActs(false); await animate(s, before); snap(); }
    }
    render();
  }
  busy = false; render();
}
const snap = () => { shown = Object.fromEntries(S.players.map((p) => [p.id, { pos: p.pos, cash: p.cash }])); };

async function animate(s, before) {
  if (!shown[s.players[0].id]) snap();
  drawPieces(before.players[before.turn].id);
  for (let i = 0; i < s.ev.length; i++) {
    const e = s.ev[i];
    if (e.t === 'dice') { sfx.dice(); rollDice(e.d); await wait(1100); }
    if (e.t === 'move') {
      for (let k = 1; k <= Math.abs(e.n); k++) {
        shown[e.p].pos = (e.from + Math.sign(e.n) * k + 48) % 24;
        drawPieces(e.p); hop(e.p); sfx.hop(); await wait(200);
      }
    }
    if (e.t === 'jump') { shown[e.p].pos = e.to; drawPieces(e.p); sfx.down(); await wait(400); }
    if (e.t === 'land') { const el = tileEl(e.i); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); await wait(260); }
    if (e.t === 'card') {
      sfx.card();
      const g = document.createElement('div'); g.className = 'gossip'; g.innerHTML = `<div>${ICONS.fofoca}<p>${esc(e.x)}</p></div>`;
      $('.mid').append(g); await wait(2600); g.remove();
    }
    if (e.t === 'cash') {
      const mine = net.local || e.p === net.uid;
      shown[e.p].cash += e.d; drawPlayers(); floatCash(e.p, e.d);
      if (mine) (e.d > 0 ? sfx.up : sfx.down)();
      if (s.ev[i + 1]?.t !== 'cash') await wait(650);
    }
    if (e.t === 'buy' || e.t === 'build') { drawTiles(); sfx.up(); await wait(200); }
    if (e.t === 'turn') { drawPieces(e.p); if (net.local || e.p === net.uid) sfx.turn(); }
    if (e.t === 'win') { sfx.win(); confetti(); }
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
  boardReady = false;
  const host = net.local || S.host === net.uid, mine = byId(S, me());
  app.innerHTML = `<main class="lobby">
  ${net.local ? `<h2 style="font-size:34px">Quem vai jogar?</h2>` : `<div><p class="note">Código da sala</p><p class="big code">${net.code}</p></div>
    <div class="row">${btn('share', 'Mandar convite')}</div>`}
  <div class="seats">${S.players.map((p) => `<div class="seat">${chip(p)}${net.local
    ? `<input type="text" class="grow" data-name="${p.id}" maxlength="14" value="${esc(p.name)}" aria-label="Nome do jogador">`
    : `<span class="grow">${esc(p.name)}${p.id === S.host ? ' <span class="note">(dono da sala)</span>' : ''}${online[p.id] ? '' : ' <span class="note">· offline</span>'}</span>`}
    ${host && p.id !== S.host ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}</div>`).join('')}</div>
  ${net.local && S.players.length < 6 ? btn('add', 'Adicionar jogador', 'alt') : ''}
  ${!net.local && mine ? `<div><p class="note" style="margin-bottom:6px">Teu peão</p><div class="toks">${TOKENS.map((t, i) => `<button data-a="tok" data-i="${i}" aria-label="Peão ${i + 1}" ${S.players.some((p) => p.tok === i) ? 'disabled' : ''}><span class="chip" style="--c:${COLORS[i]}">${t}</span></button>`).join('')}</div></div>` : ''}
  ${host ? `<label>Duração<select id="max"><option value="0">Até sobrar um</option><option value="15">15 rodadas (rápida)</option><option value="30">30 rodadas</option></select></label>` : ''}
  ${host ? btn('start', S.players.length < 2 ? 'Falta pelo menos mais um' : 'Começar partida', '', S.players.length < 2 ? 'disabled' : '') : '<p class="note">Esperando o dono da sala começar.</p>'}
  <button class="link" data-a="quit">Sair</button></main>`;
  if (host) $('#max').value = S.max;
}

/* ---------- mesa ---------- */
const spot = (i) => (i < 7 ? [1, i + 1] : i < 13 ? [i - 5, 7] : i < 19 ? [7, 19 - i] : [25 - i, 1]);
const mid = (n) => ((n === 1 ? 0.675 : n === 7 ? 7.025 : n - 0.15) / 7.7) * 100;
const tileEl = (i) => $(`.tile[data-i="${i}"]`);
const cls = (t) => (t.type === 'lot' ? `g${t.group}` : '');
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE = { 1: 'rotateY(0deg)', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)' };
const SHOW = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const die = () => `<div class="die">${[1, 2, 3, 4, 5, 6].map((n) => `<span style="transform:${FACE[n]} translateZ(calc(var(--d) / 2))">${PIPS[n].map((c) => `<i style="grid-area:${Math.ceil(c / 3)}/${((c - 1) % 3) + 1}"></i>`).join('')}</span>`).join('')}</div>`;
let spins = 0;
function rollDice(d, spin = true) {
  if (spin) spins++;
  document.querySelectorAll('.die').forEach((el, i) => {
    const [x, y] = SHOW[d[i]];
    el.style.transform = `rotateX(${x + spins * 720}deg) rotateY(${y + spins * (i ? 360 : 720)}deg)`;
    if (spin) { el.parentNode.classList.remove('throw'); void el.offsetWidth; el.parentNode.classList.add('throw'); }
  });
}
function buildTable() {
  const corner = { start: 1, mud: 1, rest: 1, ride: 1 }, event = { card: 1, tax: 1, party: 1 };
  app.innerHTML = `<main class="table"><div class="board">
  ${TILES.map((t, i) => { const [r, c] = spot(i); return `<button class="tile ${cls(t)} ${corner[t.type] ? 'corner' : ''} ${event[t.type] ? 'event' : ''}" data-a="tile" data-i="${i}" style="grid-area:${r}/${c}">${ICONS[t.icon]}<b>${t.name.replace('São', 'S.')}</b>${t.price ? `<small>${t.price}</small>` : ''}<span class="own"></span></button>`; }).join('')}
  <div class="mid">${scene('scene', '#123845', '#f0703f', '#0a1f27')}<h2>Patrão do Vale</h2><div class="dice">${die()}${die()}</div><div id="acts"></div></div>
  <div class="pieces"></div></div>
  <aside class="side"><div class="top"><span class="grow" id="info"></span><button class="icon" data-a="rules" aria-label="Como se joga">?</button><button class="icon" data-a="mute" aria-label="Ligar ou desligar o som"></button><button class="icon" data-a="askquit" aria-label="Sair da partida">✕</button></div>
  <div class="plist"></div><div id="tradebtn"></div><div class="log"></div></aside></main>`;
  boardReady = true; rollDice(S.dice, false);
}
function drawTiles() {
  const riding = S.step === 'ride' && !busy && S.phase === 'play' && current(S).id === me() && byId(S, me()).cash >= RIDE_FEE;
  TILES.forEach((t, i) => {
    const el = tileEl(i), o = S.own[i];
    el.classList.toggle('owned', !!o); el.classList.toggle('pawn', !!o?.pawn);
    el.classList.toggle('pick', riding && i !== byId(S, me()).pos);
    $('.own', el).innerHTML = o ? `<span class="flag" style="--c:${colorOf(byId(S, o.o))}">${'<i></i>'.repeat(o.lv)}</span>` : '';
    el.setAttribute('aria-label', `${t.name}${t.price ? `, ${t.price}` : ''}${o ? `, de ${byId(S, o.o).name}` : ''}`);
  });
}
function drawPieces(now = S.phase === 'play' ? current(S).id : null) {
  const box = $('.pieces'), at = {};
  for (const p of S.players) {
    let el = $(`[data-p="${CSS.escape(p.id)}"]`, box);
    if (p.out) { el?.remove(); continue; }
    if (!el) { el = document.createElement('span'); el.className = 'piece'; el.dataset.p = p.id; el.textContent = TOKENS[p.tok]; el.style.setProperty('--c', colorOf(p)); box.append(el); }
    const pos = shown[p.id]?.pos ?? p.pos, n = (at[pos] = (at[pos] ?? -1) + 1), [r, c] = spot(pos);
    el.style.left = `${mid(c) + [3, -3, 3, -3, 0, 0][n]}%`; el.style.top = `${mid(r) + [-3.6, -3.6, 0, 0, -3.6, 0][n]}%`;
    el.classList.toggle('now', p.id === now);
  }
}
function hop(id) { const el = $(`.pieces [data-p="${CSS.escape(id)}"]`); el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); }
const away = (p) => !net.local && !p.out && !online[p.id];
function drawPlayers() {
  const boss = !net.local && (S.host === net.uid || !online[S.host]);
  $('.plist').innerHTML = S.players.map((p) => `<div class="player ${S.phase === 'play' && p === current(S) ? 'now' : ''} ${p.out ? 'out' : ''}" data-p="${p.id}">${chip(p)}<span class="grow"><span class="name">${esc(p.name)}${p.id === net.uid ? ' (tu)' : ''}</span><span class="dots">${p.out ? 'quebrou' : away(p) ? 'offline' : ownedBy(S, p.id).map((i) => `<i class="${cls(TILES[i])}"></i>`).join('')}</span></span>
  ${away(p) && boss && S.phase === 'play' ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}<span class="money">${shown[p.id]?.cash ?? p.cash}</span></div>`).join('');
}
const say = (t) => `<p class="say">${t}</p>`;
function drawActs(on = !busy) {
  const box = $('#acts'); if (!box) return;
  $('.mid h2').hidden = false; $('.dice').hidden = false;
  if (S.phase === 'over') { box.innerHTML = say(`${esc(byId(S, S.winner).name)} é o novo patrão do Vale!`) + `<div class="acts">${btn('result', 'Ver resultado')}</div>`; return; }
  const p = current(S), t = TILES[p.pos], mine = p.id === (net.local ? p.id : net.uid), nm = esc(p.name);
  if (!on) { box.innerHTML = say(`Vez de ${nm}`); return; }
  if (!linked) { box.innerHTML = say('Sem conexão. Tentando voltar…'); return; }
  if (!mine) {
    const doing = { roll: 'vai jogar os dados', buy: `tá pensando em comprar ${t.name}`, ride: 'tá escolhendo onde o mototáxi para', debt: 'tá devendo e se virando', end: 'tá fechando a vez' }[S.step];
    box.innerHTML = say(`${nm} ${doing}.`) + (away(p) ? `<div class="acts">${btn('skip', 'Pular a vez (offline)', 'alt')}</div>` : ''); return;
  }
  const who = net.local ? `${nm}, ` : '', up = (x) => (who ? x : x[0].toUpperCase() + x.slice(1));
  let h = '';
  if (S.step === 'roll' && p.stuck) h = say(who + up('tu tá atolado. Tire 7 ou mais pra sair.')) + `<div class="acts">${btn('roll', 'Tentar a sorte')}${btn('unstick', `Chamar trator (${MUD_FEE})`, 'alt', p.cash < MUD_FEE ? 'disabled' : '')}</div>`;
  else if (S.step === 'roll') h = say(S.again ? who + up('dados iguais! Joga de novo.') : who + up('é tua vez.')) + `<div class="acts">${btn('roll', 'Jogar dados')}</div>`;
  else if (S.step === 'buy') {
    $('.mid h2').hidden = true; $('.dice').hidden = true;
    h = `<div class="offer ${cls(t)}">${ICONS[t.icon]}<div><h3>${t.name}</h3><p>${t.type === 'lot' ? `Aluguel a partir de ${t.rent}` : 'Aluguel: dados × 5'}</p><p>Teu caixa: ${p.cash}</p></div></div>
    <div class="acts">${btn('buy', p.cash < t.price ? 'Falta dinheiro' : `Comprar por ${t.price}`, '', p.cash < t.price ? 'disabled' : '')}${btn('pass', 'Deixar', 'alt')}</div>`;
  } else if (S.step === 'ride') h = say(p.cash < RIDE_FEE ? 'Sem dinheiro pro mototáxi.' : `Toque na casa onde quer descer (${RIDE_FEE}).`) + `<div class="acts">${btn('pass', 'Ficar aqui', 'alt')}</div>`;
  else if (S.step === 'debt') {
    const ok = p.cash >= S.debt.amt;
    h = say(ok ? `${who + up('tu já tem')} como pagar ${S.debt.amt}.` : `${who + up('tu deve')} ${S.debt.amt} e tem ${p.cash}. Toque nas tuas casas pra vender ou penhorar.`)
      + `<div class="acts">${btn('settle', `Pagar ${S.debt.amt}`, '', ok ? '' : 'disabled')}${ok ? '' : btn('askbust', 'Declarar falência', 'bad')}</div>`;
  } else h = say(who + up('toque nas tuas casas pra melhorar, ou passe a vez.')) + `<div class="acts">${btn('end', 'Passar a vez')}</div>`;
  box.innerHTML = h;
}
function render() {
  if (!S || !net) return;
  if (S.phase === 'lobby') return lobby();
  if (!boardReady) { snap(); buildTable(); }
  drawTiles(); if (!busy) snap(); drawPieces(); drawPlayers(); drawActs();
  $('#info').textContent = `Rodada ${Math.min(S.round, S.max || Infinity)}${S.max ? ` de ${S.max}` : ''}${net.local ? '' : ` · sala ${net.code}`}`;
  $('[data-a=mute]').textContent = muted ? '🔇' : '🔊';
  $('.log').innerHTML = S.log.slice().reverse().map((l) => `<p>${esc(l)}</p>`).join('');
  const my = S.phase === 'play' && current(S).id === (net.local ? current(S).id : net.uid);
  $('#tradebtn').innerHTML = S.trade && !net.local && S.trade.from === net.uid ? `<p class="note">Esperando ${esc(byId(S, S.trade.to).name)} responder. <button class="link" data-a="decline">Cancelar</button></p>`
    : my && !busy && !S.trade ? btn('trade', 'Propor troca', 'alt') : '';
  if (!busy && S.phase === 'over' && dlg.dataset.k !== `r${S.seq}`) result();
  if (!busy && S.trade && S.trade.to === me() && dlg.dataset.k !== `t${S.seq}`) tradeAsk();
}

/* ---------- janelas ---------- */
function open(html, key = '') { dlg.dataset.k = key; dlg.innerHTML = `<div class="sheet">${html}</div>`; if (!dlg.open) dlg.showModal(); }
const close = '<button class="btn alt" data-a="close">Fechar</button>';
function deed(i) {
  const t = TILES[i], o = S.own[i], who = S.phase === 'play' ? (net.local ? current(S).id : net.uid) : null, can = who && !busy ? options(S, who, i) : {};
  let h = `<div class="deed ${cls(t)}">${ICONS[t.icon]}<div><h2>${t.name}</h2><p>${t.tag}</p></div></div>`;
  if (t.price) {
    const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    h += `<table>${row('Dono', o ? esc(byId(S, o.o).name) + (o.pawn ? ' (penhorado)' : '') : 'ninguém')}${row('Preço', t.price)}`;
    if (t.type === 'lot') {
      h += row('Aluguel do terreno', t.rent) + row(`Com o par (${TILES[partner(i)].name})`, rentAt(i, 0, true)) + [1, 2, 3].map((l) => row(`Com ${LEVELS[l].toLowerCase()}`, rentAt(i, l))).join('') + row('Cada melhoria custa', t.up);
    } else h += row('Aluguel', 'dados × 5 × estabelecimentos do dono');
    h += '</table>';
    if (o && o.o === who) {
      if (t.type === 'lot' && !hasPair(S, i)) h += `<p class="note">Pra construir, tu precisa também de ${TILES[partner(i)].name}.</p>`;
      h += `<div class="acts">${can.up ? btn('up', `Construir ${LEVELS[o.lv + 1].toLowerCase()} (${t.up})`, '', `data-i="${i}"`) : ''}${can.down ? btn('down', `Vender melhoria (+${t.up / 2})`, 'alt', `data-i="${i}"`) : ''}${can.pawn ? btn('pawn', `Penhorar (+${pawnValue(i)})`, 'alt', `data-i="${i}"`) : ''}${can.redeem ? btn('redeem', `Resgatar (${redeemCost(i)})`, '', `data-i="${i}"`) : ''}</div>`;
    }
  }
  open(h + close);
}
function tradeForm(toId) {
  const from = net.local ? current(S).id : net.uid, others = S.players.filter((p) => !p.out && p.id !== from), to = byId(S, toId || others[0].id);
  const list = (id, k) => tradable(S, id).map((i) => `<label><input type="checkbox" data-${k}="${i}">${TILES[i].name}</label>`).join('') || '<p class="note">Nada pra trocar.</p>';
  open(`<h2 style="font-size:26px">Propor troca</h2><label>Com quem<select id="with">${others.map((p) => `<option value="${p.id}" ${p === to ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
  <div class="trade"><div><h3>Tu dá</h3>${list(from, 'give')}<label>Dinheiro<input type="number" id="pay" min="0" max="${byId(S, from).cash}" value="0"></label></div>
  <div><h3>Tu recebe</h3>${list(to.id, 'get')}<label>Dinheiro<input type="number" id="ask" min="0" max="${to.cash}" value="0"></label></div></div>
  <p class="note">Bairro com melhoria construída não entra em troca.</p><div class="row">${btn('offer', 'Mandar proposta')}${close}</div>`);
}
function tradeAsk() {
  const t = S.trade, a = byId(S, t.from), b = byId(S, t.to);
  const side = (ids, money) => [...ids.map((i) => TILES[i].name), money ? `${money} em dinheiro` : ''].filter(Boolean).map((x) => `<p>${x}</p>`).join('') || '<p>Nada</p>';
  open(`<h2 style="font-size:24px">${esc(b.name)}, tem proposta de ${esc(a.name)}</h2><div class="trade"><div><h3>Tu recebe</h3>${side(t.give, t.pay)}</div><div><h3>Tu dá</h3>${side(t.get, t.ask)}</div></div>
  <div class="row">${btn('accept', 'Fechar negócio')}${btn('decline', 'Recusar', 'alt')}</div>`, `t${S.seq}`);
}
function result() {
  const r = S.players.slice().sort((a, b) => (b.id === S.winner) - (a.id === S.winner) || a.out - b.out || worth(S, b.id) - worth(S, a.id));
  open(`<h2 style="font-size:30px;color:var(--sun)">${esc(byId(S, S.winner).name)} é o patrão!</h2><table>${r.map((p, i) => `<tr><td>${i + 1}. ${TOKENS[p.tok]} ${esc(p.name)}</td><td>${p.out ? 'quebrou' : worth(S, p.id)}</td></tr>`).join('')}</table>
  <div class="row">${btn('again', 'Jogar de novo')}${close}</div>`, `r${S.seq}`);
}
function rules() {
  open(`<h2 style="font-size:28px">Como se joga</h2><ul class="rules">
  <li>Cada um começa com ${START_CASH}. Jogue os dados, ande e compre onde parar.</li>
  <li>Parou no que é dos outros? Paga aluguel. Passou na Feira? Ganha ${LAP_BONUS}.</li>
  <li>Bairros da mesma cor formam par. Com os dois, o aluguel dobra e dá pra construir puxadinho, laje e sobrado.</li>
  <li>Estabelecimentos cobram pelos dados e rendem mais juntos.</li>
  <li>Dados iguais dão direito a jogar de novo, até duas vezes seguidas.</li>
  <li>No Atoleiro, tire 7 ou mais ou pague ${MUD_FEE}. Na terceira tentativa tu sai de qualquer jeito.</li>
  <li>O Mototáxi leva pra qualquer casa por ${RIDE_FEE}.</li>
  <li>Na tua vez, toque nas tuas casas pra construir, vender ou penhorar, e proponha trocas.</li>
  <li>Quem não consegue pagar quebra. O último de pé vence, ou o mais rico se a partida tiver limite de rodadas.</li></ul>${close}`);
}
const confirmBox = (text, a, label) => open(`<h2 style="font-size:24px">${text}</h2><div class="row">${btn(a, label, 'bad')}<button class="btn alt" data-a="close">Voltar</button></div>`);
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

/* ---------- cliques ---------- */
async function send(a, as = me()) {
  if (busy) return false;
  try { const ok = await net.send(a, as); if (!ok) toast('Essa jogada não vale agora.'); return ok; } catch (e) { console.error(e); toast('Não consegui enviar a jogada. Tenta de novo.'); return false; }
}
function quit() { net?.close(); net = null; dlg.close(); history.replaceState(null, '', location.pathname); home(); }
const wrap = {
  create: (el) => enter(null, el), enter: (el) => enter($('#code').value || urlCode() || '?', el),
  local: () => { net = { local: true }; net = openLocal({ onState: receive }); render(); },
  rules, close: () => dlg.close(), quit: async () => { if (!net.local) await send({ t: 'leave' }); quit(); },
  askquit: () => (S.phase === 'over' ? quit() : confirmBox(net.local ? 'Encerrar a partida?' : 'Sair? Tu quebra e perde tudo.', net.local ? 'drop' : 'quit', 'Sair')), drop: quit,
  askbust: () => confirmBox('Declarar falência? Tu sai do jogo.', 'bust', 'Quebrar de vez'),
  mute: () => { muted = !muted; store.set('pv-mudo', muted ? '1' : ''); render(); },
  share: async () => {
    const url = `${location.origin}${location.pathname}?sala=${net.code}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: GAME, text: `Bora jogar ${GAME}?`, url }); } catch { /* cancelou */ } return; }
    try { await navigator.clipboard.writeText(url); toast('Link copiado. Manda no grupo!'); } catch { toast(url); }
  },
  add: () => { const n = [2, 3, 4, 5, 6].find((i) => !byId(S, `L${i}`)); send({ t: 'join', name: `Jogador ${n}` }, `L${n}`); },
  tok: (el) => send({ t: 'tok', i: +el.dataset.i }), kick: (el) => send({ t: 'kick', id: el.dataset.id }),
  tile: (el) => { const i = +el.dataset.i; if (el.classList.contains('pick')) send({ t: 'ride', i }); else deed(i); },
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
  if (dlg.contains(el)) dlg.close();
  send(act, a === 'again' ? (net.local ? S.host : net.uid) : undefined);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'max') send({ t: 'max', n: +e.target.value });
  if (e.target.id === 'with') tradeForm(e.target.value);
  if (e.target.dataset.name) send({ t: 'join', name: e.target.value }, e.target.dataset.name);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ['name', 'code'].includes(e.target.id)) $('.enter .btn').click(); });
dlg.addEventListener('cancel', (e) => { if (dlg.dataset.k?.startsWith('t')) e.preventDefault(); });
home();
