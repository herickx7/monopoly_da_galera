import { TILES, ICONS, TOKENS, COLORS, LEVELS, GAME, MAX_LV, EST_FACTOR, LAP_BONUS, START_CASH, MUD_FEE, RIDE_FEE } from './data.js';
import { byId, current, ownedBy, options, tradable, groupOf, hasSet, rentAt, rentOf, redeemCost, pawnValue, worth } from './engine.js';
import { createScene, tokenThumbs } from './scene.js';
import { hasFirebase, openOnline, openLocal } from './net.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), dlg = $('#dlg');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
const btn = (a, label, cls = '', extra = '') => `<button class="btn ${cls}" data-a="${a}" ${extra}>${label}</button>`;
const chip = (p) => `<img class="chip" src="${thumbs[p.tok]}" alt="${TOKENS[p.tok]}">`;
const swatch = (t) => (t.color ? `--c:${t.color}` : '');

let net = null, S = null, queue = [], busy = false, online = {}, linked = true, boardReady = false, view = null, thumbs = [];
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

/* ---------- entrada ---------- */
const urlCode = () => (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
function home() {
  net = null; S = null; boardReady = false; queue = []; busy = false;
  const c = urlCode();
  view.demo(true); view.overview();
  app.innerHTML = `<main class="menu panel"><h1>IFRN <span>Brothers</span></h1><p>Feche o bairro, levante as casas e quebre os amigos. De 2 a 6 jogadores.</p>
  ${hasFirebase ? `<label>Teu nome<input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(store.get('ib-nome'))}"></label>
    ${c ? btn('enter', `Entrar na sala ${esc(c)}`) : btn('create', 'Criar sala')}
    <div class="row"><input type="text" class="grow" style="width:auto" id="code" maxlength="6" autocapitalize="characters" placeholder="Código da sala" aria-label="Código da sala" value="${esc(c)}"><button class="btn alt" data-a="enter">Entrar</button></div>
    ${c ? '<button class="link" data-a="create">Criar outra sala</button>' : ''}<hr>`
    : '<p class="note">O modo online liga quando as chaves do Firebase entram em <b>js/config.js</b>.</p>'}
  ${btn('local', 'Jogar neste aparelho', hasFirebase ? 'alt' : '')}
  <button class="link" data-a="rules">Como se joga</button></main>`;
}
async function enter(code, el) {
  const name = $('#name').value.trim();
  if (!name) { $('#name').focus(); return toast('Bota teu nome primeiro.'); }
  store.set('ib-nome', name); el.disabled = true;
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

// Se a aba ficar escondida a animação para; o limite de tempo evita que o jogo fique preso nela.
const until = (p, ms) => Promise.race([p, wait(ms)]);
const pieces = (id) => view.layout(S.players.map((p) => ({ id: p.id, tok: p.tok, out: p.out, pos: shown[p.id]?.pos ?? p.pos })), id);
async function animate(s, before) {
  if (!shown[s.players[0].id]) snap();
  pieces(before.players[before.turn].id); view.mark([]);
  for (let i = 0; i < s.ev.length; i++) {
    const e = s.ev[i];
    if (e.t === 'dice') { sfx.dice(); await until(view.roll(e.d), 2500); await wait(450); }
    if (e.t === 'move') {
      const n = Math.abs(e.n), ms = n > 12 ? 110 : 230;
      view.follow((e.from + e.n + 80) % 40);
      for (let k = 1; k <= n; k++) {
        shown[e.p].pos = (e.from + Math.sign(e.n) * k + 80) % 40;
        await until(view.hop(e.p, shown[e.p].pos, ms), 900); sfx.hop();
      }
    }
    if (e.t === 'jump') { shown[e.p].pos = e.to; view.follow(e.to); await until(view.hop(e.p, e.to, 800), 2000); sfx.down(); }
    if (e.t === 'land') { pieces(e.p); view.mark([e.i]); await wait(500); view.mark([]); }
    if (e.t === 'card') {
      sfx.card();
      const g = document.createElement('div'); g.className = 'gossip'; g.innerHTML = `<div>${ICONS.fofoca}<p>${esc(e.x)}</p></div>`;
      app.append(g); await wait(2900); g.remove();
    }
    if (e.t === 'cash') {
      const mine = net.local || e.p === net.uid;
      shown[e.p].cash += e.d; drawPlayers(); floatCash(e.p, e.d);
      if (mine) (e.d > 0 ? sfx.up : sfx.down)();
      if (s.ev[i + 1]?.t !== 'cash') await wait(650);
    }
    if (e.t === 'buy' || e.t === 'build') { drawTiles(); sfx.up(); await until(view.pop(e.i), 900); }
    if (e.t === 'turn') { pieces(e.p); view.overview(); if (net.local || e.p === net.uid) sfx.turn(); }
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
  boardReady = false; view.demo(true);
  const host = net.local || S.host === net.uid, mine = byId(S, me());
  app.innerHTML = `<main class="menu panel">
  ${net.local ? '<h2>Quem vai jogar?</h2>' : `<div><p class="note">Código da sala</p><p class="code">${net.code}</p></div>
    <div class="row">${btn('share', 'Mandar convite')}</div>`}
  <div class="seats">${S.players.map((p) => `<div class="seat">${chip(p)}${net.local
    ? `<input type="text" class="grow" data-name="${p.id}" maxlength="14" value="${esc(p.name)}" aria-label="Nome do jogador">`
    : `<span class="grow">${esc(p.name)}${p.id === S.host ? ' <span class="note">(dono da sala)</span>' : ''}${online[p.id] ? '' : ' <span class="note">· offline</span>'}</span>`}
    ${host && p.id !== S.host ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}</div>`).join('')}</div>
  ${net.local && S.players.length < 6 ? btn('add', 'Adicionar jogador', 'alt') : ''}
  ${!net.local && mine ? `<div><p class="note" style="margin-bottom:6px">Teu personagem: ${TOKENS[mine.tok]}</p><div class="toks">${TOKENS.map((t, i) => `<button data-a="tok" data-i="${i}" title="${t}" aria-label="${t}" ${S.players.some((p) => p.tok === i) ? 'disabled' : ''}><img src="${thumbs[i]}" alt=""></button>`).join('')}</div></div>` : ''}
  ${host ? `<label>Duração<select id="max"><option value="0">Até sobrar um</option><option value="15">15 rodadas (rápida)</option><option value="30">30 rodadas</option></select></label>` : ''}
  ${host ? btn('start', S.players.length < 2 ? 'Falta pelo menos mais um' : 'Começar partida', '', S.players.length < 2 ? 'disabled' : '') : '<p class="note">Esperando o dono da sala começar.</p>'}
  <button class="link" data-a="quit">Sair</button></main>`;
  if (host) $('#max').value = S.max;
}

/* ---------- partida ---------- */
const actor = () => (net.local ? current(S).id : net.uid);
const myTurn = () => S.phase === 'play' && current(S).id === actor();
function buildTable() {
  view.demo(false);
  app.innerHTML = `<div class="left"><div class="title panel"><h2>IFRN <span>Brothers</span></h2><p class="note" id="info"></p></div><div class="plist panel"></div><div class="log panel"></div></div>
  <div class="tools"><button data-a="flat">Cima</button><button data-a="turn">Girar</button><button data-a="mute" aria-label="Ligar ou desligar o som"></button><button data-a="rules" aria-label="Como se joga">?</button><button data-a="askquit" aria-label="Sair da partida">✕</button></div>
  <div class="dock panel" id="acts"></div>`;
  boardReady = true; view.restDice(S.dice); view.overview();
}
function drawTiles() {
  view.sync(S.own, (id) => byId(S, id).tok);
  view.mark(S.step === 'ride' && !busy && myTurn() && current(S).cash >= RIDE_FEE ? TILES.map((_, i) => i).filter((i) => i !== current(S).pos) : []);
}
const away = (p) => !net.local && !p.out && !online[p.id];
function drawPlayers() {
  const boss = !net.local && (S.host === net.uid || !online[S.host]);
  $('.plist').innerHTML = S.players.map((p) => `<div class="player ${S.phase === 'play' && p === current(S) ? 'now' : ''} ${p.out ? 'out' : ''}" data-p="${p.id}">${chip(p)}<span class="grow"><span class="name">${esc(p.name)}${p.id === net.uid ? ' (tu)' : ''}</span><span class="dots">${p.out ? 'quebrou' : away(p) ? 'offline' : ownedBy(S, p.id).map((i) => `<i style="${swatch(TILES[i]) || '--c:#0f8ea3'}"></i>`).join('')}</span></span>
  ${away(p) && boss && S.phase === 'play' ? `<button class="link" data-a="kick" data-id="${p.id}">Tirar</button>` : ''}<span class="money">${shown[p.id]?.cash ?? p.cash}</span></div>`).join('');
}
const say = (t) => `<p class="say">${t}</p>`;
const deedCard = (t, line) => `<div class="deed" style="${swatch(t)}"><header><h3>${t.name}</h3></header><div class="body">${ICONS[t.icon]}<p>${line}</p></div></div>`;
function drawActs(on = !busy) {
  const box = $('#acts'); if (!box) return;
  if (S.phase === 'over') { box.innerHTML = say(`${esc(byId(S, S.winner).name)} é o novo dono de Assú!`) + `<div class="acts">${btn('result', 'Ver resultado')}</div>`; return; }
  const p = current(S), t = TILES[p.pos], nm = esc(p.name);
  if (!on) { box.innerHTML = say(`Vez de ${nm}`); return; }
  if (!linked) { box.innerHTML = say('Sem conexão. Tentando voltar…'); return; }
  if (!myTurn()) {
    const doing = { roll: 'vai jogar os dados', buy: `tá pensando em comprar ${t.name}`, ride: 'tá escolhendo onde o mototáxi para', debt: 'tá devendo e se virando', end: 'tá fechando a vez' }[S.step];
    box.innerHTML = say(`${nm} ${doing}.`) + `<div class="acts">${away(p) ? btn('skip', 'Pular a vez (offline)', 'alt') : ''}${btn('mine', 'Meus bairros', 'alt')}</div>`; return;
  }
  const who = net.local ? `${nm}, ` : '', up = (x) => (who ? x : x[0].toUpperCase() + x.slice(1));
  const waiting = S.trade && !net.local && S.trade.from === net.uid;
  const extra = btn('mine', 'Meus bairros', 'alt') + (waiting ? btn('decline', 'Cancelar troca', 'alt') : S.trade ? '' : btn('trade', 'Propor troca', 'alt'));
  let h = waiting ? `<p class="note">Esperando ${esc(byId(S, S.trade.to).name)} responder a troca.</p>` : '';
  const acts = (x) => `<div class="acts">${x}${extra}</div>`;
  if (S.step === 'roll' && p.stuck) h += say(who + up('tu tá atolado. Tire 7 ou mais pra sair.')) + acts(btn('roll', 'Tentar a sorte', 'wide') + btn('unstick', `Chamar trator (${MUD_FEE})`, 'alt wide', p.cash < MUD_FEE ? 'disabled' : ''));
  else if (S.step === 'roll') h += say(S.again ? who + up('dados iguais! Joga de novo.') : who + up('é tua vez.')) + acts(btn('roll', 'Jogar dados', 'wide'));
  else if (S.step === 'buy') h += deedCard(t, `${t.type === 'lot' ? `Aluguel a partir de ${t.rent}` : `Aluguel: dados × ${EST_FACTOR}`}<br>${who ? `Caixa de ${nm}` : 'Teu caixa'}: ${p.cash}`) + `<div class="acts two">${btn('buy', p.cash < t.price ? 'Falta dinheiro' : `Comprar (${t.price})`, '', p.cash < t.price ? 'disabled' : '')}${btn('pass', 'Deixar', 'alt')}</div>`;
  else if (S.step === 'ride') h += p.cash < RIDE_FEE ? say('Sem dinheiro pro mototáxi.') + `<div class="acts">${btn('pass', 'Seguir', 'alt')}</div>`
    : say(`Mototáxi por ${RIDE_FEE}. Toque numa casa do tabuleiro ou escolha aqui.`) + `<select id="ride" aria-label="Destino">${TILES.map((x, i) => (i === p.pos ? '' : `<option value="${i}">${x.name}${S.own[i] ? ` (${esc(byId(S, S.own[i].o).name)})` : x.price ? ` · ${x.price}` : ''}</option>`)).join('')}</select><div class="acts two">${btn('goride', 'Ir')}${btn('pass', 'Ficar', 'alt')}</div>`;
  else if (S.step === 'debt') {
    const ok = p.cash >= S.debt.amt;
    h += say(ok ? `${who + up('tu já tem')} como pagar ${S.debt.amt}.` : `${who + up('tu deve')} ${S.debt.amt} e tem ${p.cash}. Venda casas ou penhore em Meus bairros.`) + acts(btn('settle', `Pagar ${S.debt.amt}`, 'wide', ok ? '' : 'disabled') + (ok ? '' : btn('askbust', 'Declarar falência', 'bad wide')));
  } else {
    const can = ownedBy(S, p.id).some((i) => options(S, p.id, i).up);
    h += say(who + up(can ? 'tu pode construir! Abra Meus bairros.' : 'feche negócio ou passe a vez.')) + acts(btn('end', 'Passar a vez', 'wide'));
  }
  box.innerHTML = h;
}
function render() {
  if (!S || !net) return;
  if (S.phase === 'lobby') return lobby();
  if (!boardReady) { snap(); buildTable(); }
  drawTiles(); if (!busy) snap(); pieces(S.phase === 'play' ? current(S).id : null); drawPlayers(); drawActs();
  $('#info').textContent = `Rodada ${Math.min(S.round, S.max || Infinity)}${S.max ? ` de ${S.max}` : ''}${net.local ? '' : ` · sala ${net.code}`}`;
  $('[data-a=mute]').textContent = muted ? '🔇' : '🔊';
  $('.log').innerHTML = S.log.slice().reverse().map((l) => `<p>${esc(l)}</p>`).join('');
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
    else h += row('Aluguel', `dados × ${EST_FACTOR} × estabelecimentos do dono`);
    h += '</table>';
    if (o && o.o === who) {
      if (t.type === 'lot' && !set) h += `<p class="note">Pra construir, falta comprar: ${groupOf(i).filter((j) => S.own[j]?.o !== who).map((j) => TILES[j].name).join(', ')}.</p>`;
      else if (t.type === 'lot' && !can.up && o.lv < MAX_LV && myTurn()) h += '<p class="note">Construa por igual no bairro todo. Terreno penhorado e falta de dinheiro também travam a obra.</p>';
      const acts = (can.up ? btn('up', `Construir ${LEVELS[o.lv + 1].toLowerCase()} (${t.up})`, '', `data-i="${i}"`) : '') + (can.down ? btn('down', `Vender construção (+${t.up / 2})`, 'alt', `data-i="${i}"`) : '') + (can.pawn ? btn('pawn', `Penhorar (+${pawnValue(i)})`, 'alt', `data-i="${i}"`) : '') + (can.redeem ? btn('redeem', `Resgatar (${redeemCost(i)})`, '', `data-i="${i}"`) : '');
      if (acts) h += `<div class="acts">${acts}</div>`;
    }
  }
  open(h + close);
}
function mine() {
  const id = actor(), l = ownedBy(S, id);
  open(`<h2>Bairros de ${esc(byId(S, id).name)}</h2>${l.length ? `<div class="mine">${l.map((i) => { const o = S.own[i], t = TILES[i], can = options(S, id, i); return `<button data-a="tile" data-i="${i}"><span class="sw" style="${swatch(t)}"></span><span class="grow">${t.name}</span><span class="note">${o.pawn ? 'penhorado' : can.up ? `construir (${t.up})` : o.lv ? LEVELS[o.lv].toLowerCase() : hasSet(S, i) ? 'bairro completo' : ''}</span></button>`; }).join('')}</div>` : '<p class="note">Nada ainda. Compre onde cair.</p>'}${close}`);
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
  <li>Estabelecimentos cobram pelos dados e rendem mais juntos.</li>
  <li>Dados iguais dão direito a jogar de novo, até duas vezes seguidas.</li>
  <li>No Atoleiro, tire 7 ou mais ou pague ${MUD_FEE}. Na terceira tentativa tu sai de qualquer jeito.</li>
  <li>O Mototáxi leva pra qualquer casa por ${RIDE_FEE}.</li>
  <li>Na tua vez, abra Meus bairros pra construir, vender ou penhorar. Troca é o jeito mais rápido de fechar bairro.</li>
  <li>Quem não consegue pagar quebra. O último de pé vence, ou o mais rico se a partida tiver limite de rodadas.</li></ul>${close}`);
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
  local: () => { net = { local: true }; net = openLocal({ onState: receive }); render(); },
  rules, close: () => dlg.close(), quit: async () => { if (!net.local) await send({ t: 'leave' }); quit(); },
  askquit: () => (S.phase === 'over' ? quit() : confirmBox(net.local ? 'Encerrar a partida?' : 'Sair? Tu quebra e perde tudo.', net.local ? 'drop' : 'quit', 'Sair')), drop: quit,
  askbust: () => confirmBox('Declarar falência? Tu sai do jogo.', 'bust', 'Quebrar de vez'),
  mute: () => { muted = !muted; store.set('ib-mudo', muted ? '1' : ''); render(); },
  share: async () => {
    const url = `${location.origin}${location.pathname}?sala=${net.code}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: GAME, text: `Bora jogar ${GAME}?`, url }); } catch { /* cancelou */ } return; }
    try { await navigator.clipboard.writeText(url); toast('Link copiado. Manda no grupo!'); } catch { toast(url); }
  },
  add: () => { const n = [2, 3, 4, 5, 6].find((i) => !byId(S, `L${i}`)); send({ t: 'join', name: `Jogador ${n}` }, `L${n}`); },
  tok: (el) => send({ t: 'tok', i: +el.dataset.i }), kick: (el) => send({ t: 'kick', id: el.dataset.id }),
  tile: (el) => deed(+el.dataset.i), mine, turn: () => view.turn(), flat: () => view.flat(), goride: () => send({ t: 'ride', i: +$('#ride').value }),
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
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ['name', 'code'].includes(e.target.id)) $('.menu .btn').click(); });
dlg.addEventListener('cancel', (e) => { if (dlg.dataset.k?.startsWith('t')) e.preventDefault(); });
function tapTile(i) {
  if (!S || S.phase === 'lobby' || !boardReady || dlg.open) return;
  if (S.step === 'ride' && !busy && myTurn() && i !== current(S).pos && current(S).cash >= RIDE_FEE) send({ t: 'ride', i }); else deed(i);
}
try {
  thumbs = tokenThumbs();
  view = await createScene($('#stage'), tapTile);
  $('#load').remove(); home();
  if (view.software) toast('Teu navegador tá sem placa de vídeo. Ative a aceleração de hardware nas configurações dele.', 9000);
} catch (e) { console.error(e); $('#load p').textContent = 'Não consegui abrir o 3D. Ative a aceleração de hardware do navegador ou tente em outro aparelho.'; }
