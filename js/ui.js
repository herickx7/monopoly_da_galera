// Ponto de partida: entrada, sala, chegada das jogadas e todos os comandos (clique, toque e teclado).
import { TILES, TOKENS, COLORS, GAME, RIDE_FEE } from './data.js';
import { byId, current, ownedBy, options, ranking } from './engine.js';
import { createWorld } from './world.js';
import { fileToSkin, loadSkin } from './skin.js';
import { hasFirebase, openOnline, openLocal, savedLocal } from './net.js';
import { G, $, esc, store, actor, alone, me, myTurn, offline, skinOf } from './state.js';
import { think, ROBOTS } from './robot.js';
import { sfx, muted, setMuted } from './sound.js';
import * as hud from './hud.js';
import * as box from './drawer.js';
import { play, snap, people, pieces, intro } from './director.js';

const app = $('#app'), toast = hud.toast, btn = (a, label, c = '', extra = '') => `<button class="btn ${c}" data-a="${a}" ${extra}>${label}</button>`;

/* ---------- skins ---------- */
let skinJob = 0;
async function gotSkins(map) {
  const job = ++skinJob, fresh = {};
  await Promise.all(Object.entries(map).map(async ([id, url]) => { try { fresh[id] = G.skins[id]?.url === url ? G.skins[id] : await loadSkin(url); } catch { /* ignora skin quebrada */ } }));
  if (job !== skinJob) return; G.skins = fresh; if (G.s && G.net && !G.busy) render();
}
async function putSkin(id, url) {
  try { await G.net.setSkin(id, url); if (!G.net.local) store.set('ib-skin', url || ''); return true; } catch (e) { console.error(e); toast('O banco não aceitou a skin. Publique as regras novas (database.rules.json) no Firebase.', 7000); return false; }
}
function pickSkin(id) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/png,.png';
  f.onchange = async () => { try { const url = await fileToSkin(f.files[0]); if (G.net && await putSkin(id, url)) toast('Skin pronta!'); } catch (e) { toast(e.message, 5000); } }; f.click();
}

/* ---------- entrada ---------- */
const urlCode = () => (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
const front = (html) => { app.className = 'front'; if (app._h !== html) { app._h = html; app.innerHTML = html; } };
// na entrada e na sala, a mesa fica no espaço que sobra ao lado (ou acima) do painel
const frontArea = () => G.view.area(innerWidth / innerHeight < 0.9 ? { t: 16, l: 10, r: 10, b: innerHeight * 0.6 } : { t: 26, b: 26, r: 26, l: Math.min(innerWidth * 0.42, 392 + Math.max(12, Math.min(76, innerWidth * 0.05)) + 20) });
let session = 0, early = null;
function home() {
  session++; Object.assign(G, { net: null, s: null, ready: false, busy: false, skins: {}, online: {}, linked: true }); skinJob++; queue.length = 0; box.close(); document.title = GAME; const c = urlCode(), old = savedLocal();
  G.view.clock.rate = 1; G.view.home(true); frontArea(); G.view.sync({}, () => 0, true); G.view.glow.only([]); G.view.sit([0, 1, 2, 3, 4, 5].map((tok) => ({ id: `d${tok}`, tok, name: '' }))); G.view.restDice([6, 5]); attract();
  front(`<main class="menu"><h1>IFRN <span>Brothers</span></h1><p>Feche o bairro, levante as casas e quebre os amigos. De 2 a 6 jogadores.</p>
  ${hasFirebase ? `<label>Teu nome<input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(store.get('ib-nome'))}"></label>
    ${c ? btn('enter', `Entrar na sala ${esc(c)}`, 'ok big') : btn('create', 'Criar sala', 'ok big')}
    <div class="row"><input type="text" id="code" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Código da sala" aria-label="Código da sala" value="${esc(c)}">${btn('enter', 'Entrar', 'alt')}</div>
    ${c ? '<button class="link" data-a="create">Criar outra sala</button>' : ''}`
    : '<p class="note">O modo online liga quando as chaves do Firebase entram em <b>js/config.js</b>.</p>'}
  ${old ? btn('resume', `Continuar partida <small>rodada ${old.s.round}, ${old.s.players.length} jogadores</small>`, hasFirebase ? 'alt' : 'ok big') : ''}${btn('local', old ? 'Nova partida neste aparelho' : 'Jogar neste aparelho', hasFirebase || old ? 'alt' : 'ok big')}${btn('versus', 'Jogar contra robôs', 'alt')}</main>`);
}
// Enquanto ninguém entra, a mesa joga sozinha.
async function attract() {
  const job = session, pos = [0, 7, 14, 21, 28, 35], here = () => job === session && !G.net, d6 = () => 1 + Math.floor(Math.random() * 6), table = (k, now) => G.view.layout(pos.map((p, tok) => ({ id: `d${tok}`, tok, pos: p })), `d${k}`, now); table(0, true); if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let k = 0; here(); k = (k + 1) % 6) {
    if (document.hidden) { await new Promise((r) => setTimeout(r, 1000)); continue; } // aba escondida não anima: espera de verdade
    table(k); await G.view.wait(1500); if (!here()) return; const id = `d${k}`, d = [d6(), d6()], n = d[0] + d[1]; await G.view.throwDice(id, d); if (!here()) return; await G.view.wait(200); await G.view.walk(id, pos[k], n, 230, (_, i) => { if (here()) G.view.ripple(i, COLORS[k]); }); pos[k] = (pos[k] + n) % 40;
  }
}
async function enter(code, el, silent) {
  const name = ($('#name')?.value ?? store.get('ib-nome')).trim(); if (!name) { $('#name')?.focus(); return toast('Bota teu nome primeiro.'); }
  store.set('ib-nome', name); if (el) el.disabled = true; const job = ++session; early = null; Object.assign(G, { online: {}, linked: true });
  try {
    const net = await openOnline({ code, name, onState: receive, onSkins: gotSkins, onPresence: (o) => { G.online = o; if (!G.busy) render(); }, onLink: (l) => { G.linked = l; if (!G.busy) render(); } });
    if (job !== session) return net.close(); G.net = net; history.replaceState(null, '', `?sala=${net.code}`); store.set('ib-sala', net.code); const skin = store.get('ib-skin'); if (skin) putSkin(net.uid, skin); if (early) receive(early);
  } catch (e) {
    console.error(e); if (job !== session) return; if (el) el.disabled = false; if (silent) { store.set('ib-sala', ''); return home(); }
    toast(/^[A-ZÀ-Ý].*[.?)]$/.test(e.message) && !/firebase/i.test(e.message) ? e.message : 'Não consegui conectar. Confere a internet e a configuração do Firebase.');
  }
}
function local(saved, robots) { session++; early = null; G.net = null; G.net = openLocal({ onState: receive, onSkins: gotSkins, saved, robots }); if (early) receive(early); }

/* ---------- chegada das jogadas ---------- */
const queue = []; let asked = 0;
function receive(s) { if (!G.net) { early = s; return; } early = null; queue.push(s); if (queue.length > 1) G.view.clock.rate = Math.max(G.view.clock.rate, 1.8); if (!G.busy) drain(); }
// ritmo das animações: normal, rápido (opção do menu) e um pouco mais depressa na vez dos robôs
const pace = (s) => (store.get('ib-fast') === '1' ? 1.7 : 1) * (s.phase === 'play' && current(s).bot ? 1.4 : 1);
// Animação nunca pode travar a partida: se uma falhar ou demorar demais, a mesa pula direto pro resultado.
const safely = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 40000))]).catch((e) => console.error(e));
async function drain() {
  const job = session; G.busy = true;
  while (queue.length) {
    const s = queue.shift(), old = G.s; if (old && s.seq < old.seq && s.phase === old.phase) continue; G.s = s;
    if (s.phase === 'lobby') { G.ready = false; continue; }
    if (old?.phase === 'play') G.turn = current(old).id; const flow = old && s.seq === old.seq + 1 && queue.length < 4 && !document.hidden;
    if (!G.ready) { box.close(); G.view.home(false); hud.build(); G.ready = true; G.view.restDice(s.dice); if (flow && old.phase === 'lobby') { await safely(intro()); G.view.warm(); } else { snap(true); G.view.warm(); } }
    else if (flow) { G.view.clock.rate = Math.max(pace(old), queue.length ? 1.8 : 1); hud.hideDock(); box.offer(); if (['trade', 'confirm', 'deed'].includes(box.opened()) && s.ev.some((e) => ['turn', 'scene', 'dice', 'win'].includes(e.t))) box.close(); hud.draw(); await safely(play(s, old)); }
    if (job !== session) return; snap();
  }
  G.busy = false; G.view.clock.rate = 1; render();
}
function render() {
  if (!G.s || !G.net) return; if (G.s.phase === 'lobby') return lobby(); if (!G.ready) return; const s = G.s;
  if (!G.busy) { people(); pieces(); } hud.draw(); box.refresh(); if (box.offer()) sfx.offer(); light();
  const mine = myTurn(); document.title = mine && alone() ? '▶ SUA VEZ! IFRN Brothers' : GAME;
  if (G.busy) return; const key = `${s.round}-${s.turn}`; if (key !== turnKey) { turnKey = key; if (mine && alone()) navigator.vibrate?.([90, 50, 90]); }
  if (s.phase === 'over' && resultOf !== s.seq) { resultOf = s.seq; app.classList.add('over'); box.open('result'); G.view.podium(ranking(s).slice(0, 3).map((p) => ({ tok: p.tok, skin: skinOf(p) }))); }
  robots();
  // nada pra fazer? passa sozinho, se a pessoa ligou essa opção
  clearTimeout(autoT); if (store.get('ib-auto') === '1' && mine && s.step === 'end' && !s.trade && !box.opened() && !ownedBy(s, actor()).some((i) => options(s, actor(), i).up)) autoT = setTimeout(() => { if (myTurn() && G.s.step === 'end' && !G.busy && !box.opened()) send({ t: 'end' }); }, 900);
}
// Robôs: no mesmo aparelho, esta tela joga por eles. No online, só a do dono da sala (ou a do primeiro que estiver conectado).
let botT = 0;
const runsRobots = () => { const l = G.s.players.filter((p) => !p.bot && G.online[p.id]); return G.net.local || (l.find((p) => p.id === G.s.host) || l[0])?.id === G.net.uid; };
function robots() {
  clearTimeout(botT); const s = G.s; if (s.phase !== 'play' || !s.players.some((p) => p.bot) || !runsRobots()) return; const t = s.trade, who = byId(s, t ? t.to : current(s).id), go = (a, id, ms) => { botT = setTimeout(async () => { if (G.s !== s || G.busy || !G.net) return; if (a.t === 'roll') { G.view.shake(id); sfx.rattle(true); } if (!(await G.net.send(a, id).catch(() => false))) { sfx.rattle(false); G.view.letGo(s.dice); botT = setTimeout(render, 1500); } }, ms); };
  if (t && !who.bot) { if (byId(s, t.from).bot) go({ t: 'decline' }, t.from, 30000); return; } // a pessoa não respondeu: ele desiste e segue
  if (who.bot) { const a = think(s, who.id); if (a) go(a, who.id, s.step === 'roll' && !t ? 600 : 480); }
}
let turnKey = '', resultOf = 0, autoT = 0;
// casas acesas: destino do mototáxi, casa à venda, troca em montagem...
function light() {
  const g = G.view.glow, s = G.s; if (!s || !G.ready || G.busy) return; const l = box.lit(); if (l) return g.only(l[0], l[1], 0.95);
  if (s.phase === 'play' && s.step === 'ride' && myTurn() && current(s).cash >= RIDE_FEE) { g.only(TILES.map((_, i) => i).filter((i) => i !== current(s).pos), '#ffe14d', 0.42); if (hud.aimed() !== null) g.set(hud.aimed(), 1, '#ffffff'); return; }
  if (s.phase === 'play' && s.step === 'buy') return g.only([current(s).pos], '#ffe14d', 1); g.only([]);
}
box.setMarks(light);

/* ---------- sala ---------- */
function lobby() {
  const s = G.s, L = G.net.local, host = L || s.host === G.net.uid, mine = byId(s, me()), n = s.players.length; if (G.ready || !app.classList.contains('front')) G.ready = false; G.view.home(true); frontArea(); box.close(); document.title = GAME;
  G.view.sync({}, () => 0, true); G.view.sit(s.players.map((p) => ({ id: p.id, tok: p.tok, name: p.name, out: false, skin: skinOf(p) }))); G.view.layout(s.players.map((p) => ({ id: p.id, tok: p.tok, pos: 0, skin: skinOf(p) })), null, true);
  front(`<main class="menu">${L ? '<h2>Quem vai jogar?</h2>' : `<div class="invite"><div><p class="note">Código da sala</p><p class="code">${G.net.code}</p></div>${btn('share', 'Mandar convite', 'alt')}</div>`}
  <div class="seats">${s.players.map((p) => `<div class="seat">${hud.face(p)}${L && !p.bot ? `<input type="text" data-name="${p.id}" maxlength="14" value="${esc(p.name)}" aria-label="Nome do jogador"><button class="link" data-a="${G.skins[p.id] ? 'noskin' : 'skin'}" data-id="${p.id}">${G.skins[p.id] ? 'Tirar skin' : 'Skin'}</button>` : `<span class="grow">${esc(p.name)}<small>${[p.bot ? 'robô' : p.id === s.host ? 'dono da sala' : '', offline(p) ? 'sem conexão' : ''].filter(Boolean).join(' · ')}</small></span>`}${host && p.id !== s.host ? `<button class="link" data-a="kick" data-id="${esc(p.id)}">Tirar</button>` : ''}</div>`).join('')}</div>
  ${host && n < 6 ? `<div class="row">${L ? btn('add', 'Mais um jogador', 'alt grow') : ''}${btn('robot', L ? 'Mais um robô' : 'Adicionar robô', 'alt grow')}</div>` : ''}
  ${!L && mine ? `<div class="toks">${TOKENS.map((t, i) => `<button data-a="tok" data-i="${i}" title="${t}" aria-label="${t}" aria-pressed="${mine.tok === i}" style="--c:${COLORS[i]}" ${s.players.some((p) => p.tok === i && p !== mine) ? 'disabled' : ''}><img src="${G.thumbs[i]}" alt=""></button>`).join('')}</div>
    <div class="skin">${G.skins[mine.id] ? `<img src="${G.skins[mine.id].body}" alt="Tua skin">` : ''}<div>${btn('skin', G.skins[mine.id] ? 'Trocar skin' : 'Usar minha skin', 'alt', `data-id="${esc(mine.id)}"`)}${G.skins[mine.id] ? `<button class="link" data-a="noskin" data-id="${esc(mine.id)}">Tirar</button>` : ''}<p class="note">PNG de skin do Minecraft. Ela senta na mesa e vira tua peça.</p></div></div>` : ''}
  ${host ? `<label class="inline">Duração<select id="max">${[[0, 'Até sobrar um'], [15, '15 rodadas'], [30, '30 rodadas']].map(([k, t]) => `<option value="${k}" ${s.max === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
  ${host ? btn('start', n < 2 ? 'Falta pelo menos mais um' : 'Começar partida', 'ok big', n < 2 ? 'disabled' : '') : '<p class="note">Esperando o dono da sala começar.</p>'}<button class="link" data-a="quit">Sair</button></main>`);
}

/* ---------- comandos ---------- */
async function send(a, as = me()) {
  if (G.busy || !G.net) return false;
  try { const ok = await G.net.send(a, as); if (!ok) { cancel(); toast('Essa jogada não vale agora.'); } return ok; } catch (e) { console.error(e); cancel(); toast('Não consegui enviar a jogada. Tenta de novo.'); return false; }
}
const cancel = () => { sfx.rattle(false); if (G.ready && !G.busy) { G.view.letGo(G.s.dice); hud.drawDock(); } };
// Os dados começam a balançar no clique, sem esperar a resposta da internet.
function roll() { if (G.busy || G.s.step !== 'roll' || !myTurn()) return; box.close(); hud.hideDock(); if (!document.hidden) { G.view.shake(actor()); sfx.rattle(true); } send({ t: 'roll' }); }
function quit() { G.net?.close(); G.net = null; store.set('ib-sala', ''); history.replaceState(null, '', location.pathname); sfx.rattle(false); home(); }
const go = (a) => { hud.hideDock(); send(a); };
const zoom = () => { if (G.view.playing) return; if (G.view.close) G.view.away(); else G.view.zoomPiece(current(G.s).id); afterZoom(); };
const afterZoom = () => { hud.drawTools(); hud.layout(); };
const deal = (f) => (el) => { if (box.opened() === 'trade') f(el); }; // só vale com a gaveta de troca aberta
const UI = {
  create: (el) => enter(null, el), enter: (el) => enter($('#code').value || urlCode() || '?', el), local: () => local(), versus: () => local(null, ROBOTS.slice(0, 3)), resume: () => local(savedLocal()),
  share: async () => {
    const url = `${location.origin}${location.pathname}?sala=${G.net.code}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: GAME, text: `Bora jogar ${GAME}?`, url }); } catch { /* cancelou */ } return; }
    try { await navigator.clipboard.writeText(url); toast('Link copiado. Manda no grupo!'); } catch { toast(url, 8000); }
  },
  robot: () => send({ t: 'bot', name: ROBOTS.find((n) => !G.s.players.some((p) => p.name === n)) || 'Robô' }),
  add: () => { const n = [2, 3, 4, 5, 6].find((i) => !byId(G.s, `L${i}`)); send({ t: 'join', name: `Jogador ${n}` }, `L${n}`); }, skin: (el) => pickSkin(el.dataset.id), noskin: (el) => putSkin(el.dataset.id, null), tok: (el) => send({ t: 'tok', i: +el.dataset.i }), kick: (el) => { box.close(); send({ t: 'kick', id: el.dataset.id }); }, quit: async () => { if (!G.net.local) await send({ t: 'leave' }); quit(); },
  // partida
  roll, end: () => { box.close(); go({ t: 'end' }); }, buy: () => go({ t: 'buy' }), pass: () => go({ t: 'pass' }), ride: (el) => go({ t: 'ride', i: +el.dataset.i }), autopay: () => { box.close(); go({ t: 'autopay' }); }, settle: () => { box.close(); go({ t: 'settle' }); },
  mine: () => box.toggle('mine'), menu: () => box.toggle('menu'), log: () => box.open('log'), rules: () => box.open('rules'), result: () => box.toggle('result'), close: () => box.close(), who: (el) => box.toggle('who', { id: el.dataset.id }), tile: (el) => box.open('deed', { i: +el.dataset.i }), row: (el) => box.row(+el.dataset.i),
  trade: (el) => { if (box.opened() === 'trade') box.close(); else box.trade(el?.dataset?.id, el?.dataset?.get ? +el.dataset.get : undefined); }, with: deal((el) => box.swapWith(el.dataset.id)), idea: deal((el) => box.useIdea(+el.dataset.n)), pick: deal((el) => box.pick(+el.dataset.i, el.dataset.side)), cash: deal((el) => box.setCash(el.dataset.side, box.cashOf(el.dataset.side) + +el.dataset.n)),
  sendoffer: deal(() => { const p = box.proposal(); box.close(); send({ t: 'offer', ...p }); }), sendcounter: deal(() => { const { to, ...p } = box.proposal(), as = G.s.trade?.to; box.close(); if (as) send({ t: 'counter', ...p }, as); }), counter: () => { if (!G.s.trade) return; box.counter(); box.offer(); }, accept: () => { box.close(); send({ t: 'accept' }); }, decline: () => { const t = G.s.trade; if (t) send({ t: 'decline' }, G.net.local ? t.to : G.net.uid); },
  askbust: () => box.open('confirm', { text: 'Declarar falência?', note: 'Tu sai do jogo e tuas propriedades voltam pro banco.', a: 'bust', label: 'Quebrar de vez' }), bust: () => { box.close(); go({ t: 'bust' }); }, again: () => send({ t: 'again' }, G.net.local ? G.s.host : G.net.uid),
  askquit: () => (G.s.phase === 'over' ? quit() : box.open('confirm', { text: 'Sair da partida?', note: G.net.local ? 'A partida fica guardada neste aparelho pra continuar depois.' : 'Tu quebra e tuas propriedades voltam pro banco.', a: G.net.local ? 'quitover' : 'quit', label: 'Sair' })), quitover: quit,
  // mesa
  zoom, mute: () => { setMuted(!muted()); hud.drawTools(); box.refresh(); if (!muted()) sfx.good(); }, turn: () => { if (G.view.playing) return; G.view.turnTable(); if (!G.busy) G.view.restDice(G.s.dice); hud.place(); }, flat: () => { G.view.fromTop(); afterZoom(); box.refresh(); }, fps: () => { hud.showFps(store.get('ib-fps') !== '1'); box.refresh(); }, fast: () => { store.set('ib-fast', store.get('ib-fast') === '1' ? '' : '1'); box.refresh(); }, autopass: () => { store.set('ib-auto', store.get('ib-auto') === '1' ? '' : '1'); box.refresh(); },
  full: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; const a = el.dataset.a; sfx.tick(); if (UI[a]) return UI[a](el);
  const act = { t: a }; if (el.dataset.i) act.i = +el.dataset.i; send(act); // construir, vender, penhorar, resgatar...
});
document.addEventListener('input', (e) => { const k = e.target.dataset?.cash; if (k && box.opened() === 'trade') box.setCash(k, +e.target.value, true); });
document.addEventListener('change', (e) => { const t = e.target; if (t.id === 'max') send({ t: 'max', n: +t.value }); if (t.dataset?.cash) box.refresh(); if (t.dataset?.name) send({ t: 'join', name: t.value }, t.dataset.name); });
document.addEventListener('fullscreenchange', () => box.refresh());
// passar o mouse num nome acende tudo que é dele no tabuleiro
document.addEventListener('pointerover', (e) => { const p = e.pointerType === 'mouse' && e.target.closest?.('.plate'); if (p && G.ready && !G.busy) G.view.glow.only(Object.keys(G.own).map(Number).filter((i) => G.own[i].o === p.dataset.id), COLORS[byId(G.s, p.dataset.id).tok], 1); });
document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && e.target.closest?.('.plate') && !e.relatedTarget?.closest?.('.plate')) light(); });

/* teclado */
const KEYS = { c: 'buy', x: 'pass', p: 'mine', t: 'trade', z: 'zoom', m: 'mute', f: 'full' };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && ['name', 'code'].includes(e.target.id)) return $('.menu .btn').click();
  if (!G.s || !G.ready || e.ctrlKey || e.metaKey || e.altKey || (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range')) return;
  const k = e.key.toLowerCase(), can = (a) => $(`#acts [data-a=${a}]:not([disabled])`) && !$('#dock').classList.contains('off');
  if (e.key === 'Escape') { if (box.opened()) box.close(); else if (G.view.close) zoom(); return; }
  if (e.code === 'Space') {
    if (e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible')) return; e.preventDefault(); document.activeElement?.blur();
    if (G.busy) { hurry(); return; } if (e.repeat || !G.linked || !myTurn()) return; const a = ['roll', 'end', 'settle'].find(can) || (G.s.step === 'ride' && current(G.s).cash < RIDE_FEE ? 'pass' : ''); if (a) UI[a](); return;
  }
  if (e.repeat || !KEYS[k]) return; const a = KEYS[k]; if (a === 'buy' || a === 'pass') { if (can(a)) UI[a](); } else if (a === 'trade' || a === 'mine') { if (box.opened() === a || can(a)) UI[a](); } else UI[a]();
});
// espaço ou toque durante a animação: passa depressa até o fim dela
const hurry = () => { G.view.clock.rate = 3.4; };

/* toque no tabuleiro: o primeiro aproxima; de perto, a casa abre os detalhes e o miolo afasta */
function tap(i, x, z, inside) {
  if (!G.s || !G.ready || G.s.phase === 'lobby') return; if (G.busy) return hurry(); const s = G.s;
  if (box.opened() === 'trade' && i >= 0) { if (box.pick(i)) sfx.tick(); return; }
  if (i >= 0 && s.step === 'ride' && myTurn() && i !== current(s).pos && current(s).cash >= RIDE_FEE) { if (!matchMedia('(pointer: coarse)').matches || hud.aimed() === i) go({ t: 'ride', i }); else { sfx.tick(); hud.aimAt(i); light(); } return; }
  if (box.opened() && hud.mode() !== 'wide') return box.close();
  if (!G.view.close) { if (inside) G.view.zoomAt(x, z); else return box.close(); } else if (i >= 0) { sfx.tick(); box.open('deed', { i }); } else { box.close(); G.view.away(); }
  afterZoom();
}

/* ---------- relógio de 90 segundos ---------- */
setInterval(() => {
  const s = G.s; if (!s || !G.net?.send || s.phase !== 'play' || !G.ready) return; hud.clock();
  // quem está na vez encerra na hora; os outros só entram se ele sumiu
  const late = G.net.now() - s.until; if (G.busy || !s.until || late < (myTurn() ? 0 : 3000) || asked === s.seq) return; asked = s.seq; box.close();
  G.net.send({ t: 'timeout', until: s.until }, actor()).then((ok) => { if (!ok) setTimeout(() => { asked = 0; }, 2000); }).catch(() => { asked = 0; });
}, 250);

/* ---------- liga tudo ---------- */
try {
  G.view = await createWorld($('#stage'), { tap, hover: (i, x, y) => { if (G.ready) hud.tip(i, x, y); }, camera: hud.place, zoom: afterZoom, thud: (b) => sfx.build(b), resize: () => { if (G.ready) hud.layout(); else if (G.view) frontArea(); } });
  G.thumbs = G.view.thumbs(); $('#load').remove(); home(); if (urlCode() && urlCode() === store.get('ib-sala') && store.get('ib-nome')) enter(urlCode(), null, true);
  if (G.view.software) toast('Teu navegador tá sem placa de vídeo. Ative a aceleração de hardware nas configurações dele.', 8000);
} catch (e) { console.error(e); $('#load p').textContent = 'Não consegui abrir o 3D. Ative a aceleração de hardware do navegador ou tente em outro aparelho.'; }
