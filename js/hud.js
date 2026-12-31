// O painel da partida: a placa da vez, os nomes na mesa, os botões grandes e a linha de texto no alto.
import { TILES, COLORS, TURN_MS, MUD_FEE, RIDE_FEE, LAP_BONUS, EST_RENT } from './data.js';
import { byId, current, ownedBy, options, groupOf, hasSet, rentAt, rentOf, coverPlan } from './engine.js';
import { G, $, esc, store, actor, alone, myTurn, isMe, offline, skinOf, colorOf } from './state.js';
import { muted, sfx } from './sound.js';

const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
export const IC = {
  roll: ico('<rect x="2.500" y="8" width="13" height="13" rx="3"/><path d="M8 5l2.500-2.500a2 2 0 0 1 2.800 0l8 8a2 2 0 0 1 0 2.800L18.500 16"/><path stroke-width="3" d="M6.500 12h.01M11.500 17h.01M11.500 12h.01M6.500 17h.01"/>'),
  mine: ico('<path d="M3 11l6-5 6 5v9H3z"/><path d="M7.500 20v-5h3v5"/><path d="M12 5l3-2.500 6 5V20h-6"/>'), trade: ico('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), end: ico('<path d="M4 12h14M13 6l6 6-6 6"/>'), buy: ico('<path d="M3 12V4h8l10 10-8 7z"/><path stroke-width="3" d="M7.500 8.500h.01"/>'),
  pass: ico('<path d="M6 6l12 12M18 6L6 18"/>'), ok: ico('<path d="M4 13l5 5L20 6"/>'), settle: ico('<rect x="2.500" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>'), unstick: ico('<path d="M3 16h12l3-6h-6l-2-4H6v10"/><circle cx="7" cy="18" r="3"/><circle cx="17" cy="18" r="3"/>'), bust: ico('<path d="M6 21V4h11l-2 4 2 4H6"/>'),
  go: ico('<path d="M12 21s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>'), near: ico('<circle cx="10.500" cy="10.500" r="7"/><path d="M16 16l5 5M10.500 7.500v6M7.500 10.500h6"/>'), far: ico('<circle cx="10.500" cy="10.500" r="7"/><path d="M16 16l5 5M7.500 10.500h6"/>'),
  sound: ico('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>'), mute: ico('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.500l5 5M22 9.500l-5 5"/>'), menu: ico('<path d="M4 7h16M4 12h16M4 17h16"/>'), up: ico('<path d="M4 20h16M6 20v-7l6-5 6 5v7M12 8V3M9.500 5L12 2.500 14.500 5"/>'),
};
const put = (el, html) => { if (!el || el._h === html) return false; el._h = html; el.innerHTML = html; return true; };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const listOf = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
export const nameOf = (i) => TILES[i].name;
export const face = (p) => { const k = skinOf(p); return `<img class="face ${k ? 'px' : ''}" src="${k ? k.face : G.thumbs[p.tok]}" alt="" style="--c:${COLORS[p.tok]}">`; };
export const monopolyName = (i) => (TILES[i].type === 'lot' ? TILES[i].short : groupOf(i).map(nameOf).join(' + '));

/* ---------- montagem ---------- */
export function build() {
  $('#app').className = 'game'; delete $('#app')._h;
  $('#app').innerHTML = `<div id="aura"></div>
  <div id="plates"></div><p id="round"></p>
  <header id="turn"><span class="mug"></span><div><h2></h2><p></p></div><b id="clock" role="timer"></b><i id="bar"></i></header>
  <div id="feed" aria-live="polite"></div><div id="sum" aria-hidden="true"></div>
  <footer id="dock" class="off"><p id="hint"></p><div id="acts"></div></footer>
  <div id="offer"></div>
  <nav id="tools"><button data-a="mute"></button><button data-a="zoom"></button><button data-a="menu" aria-label="Menu" title="Menu">${IC.menu}</button></nav>
  <aside id="drawer" aria-label="Painel"></aside><div id="tip"></div><p id="fps" hidden></p>`;
  lastArea = ''; plateKey = ''; layout(); showFps(store.get('ib-fps') === '1');
}

/* ---------- onde cada coisa fica, conforme a tela ---------- */
export const mode = () => (innerWidth >= 900 && innerHeight >= 480 ? 'wide' : innerWidth / innerHeight < 0.9 ? 'tall' : 'short');
let lastArea = '', edge = 0;
export function layout() {
  const app = $('#app'), m = mode(), d = $('#drawer'); app.dataset.mode = m; if (!d) return; const open = d.classList.contains('on'); app.classList.toggle('open', open); const low = innerHeight < 700; let a;
  if (m === 'wide') a = { t: low ? 88 : 97, b: low ? 99 : 110, l: 14, r: open ? d.offsetWidth + 24 : 14, people: true };
  else if (m === 'tall') a = { t: open ? 78 : 74 + ($('#plates').offsetHeight || 46) + 26, b: open ? d.offsetHeight + 8 : 158, l: 7, r: 7 };
  else a = { t: 54, b: 74, l: 142, r: open ? d.offsetWidth + 16 : 62 };
  app.style.setProperty('--say', `${m === 'tall' ? (open ? 72 : 74 + ($('#plates').offsetHeight || 46)) : m === 'short' ? 48 : low ? 64 : 74}px`); app.style.setProperty('--shift', `${m === 'tall' ? 0 : (a.l - a.r) / 2 - (m === 'short' ? (142 - 62) / 2 : 0)}px`); edge = open && m === 'wide' ? innerWidth - d.offsetWidth - 14 : innerWidth;
  const k = JSON.stringify(a); if (k !== lastArea) { lastArea = k; G.view.area(a); } place();
}
// Na visão geral os nomes ficam na frente de cada um. De perto ou no celular, viram uma fileira.
export function place() {
  const box = $('#plates'); if (!box) return; const seat = mode() === 'wide' && !G.view.close; box.classList.toggle('seat', seat);
  for (const el of box.children) {
    if (!seat) { if (el._t) el.style.transform = el._t = ''; el.hidden = false; continue; }
    const p = G.view.seatAt(el.dataset.id, -2.5); el.hidden = !p; if (!p) continue; const x = Math.min(edge - 92, Math.max(92, p[0])), y = Math.min(innerHeight - 56, Math.max(8, p[1])), t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`; if (t !== el._t) el.style.transform = el._t = t;
  }
}

/* ---------- a linha discreta do alto ---------- */
export function feed(text, kind = '') {
  const box = $('#feed'); if (!box) return; const n = document.createElement('p'); n.textContent = text; if (kind) n.className = kind; box.replaceChildren(n);
  const ms = kind === 'cena' ? 6500 : 5200; setTimeout(() => n.classList.add('bye'), ms); setTimeout(() => n.remove(), ms + 500);
}
let toastT = 0;
export function toast(m, ms = 3200) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

/* ---------- placa da vez ---------- */
// propus uma troca e estou esperando a resposta
const waiting = () => G.s.trade?.from === actor() && (alone() || byId(G.s, G.s.trade.to).bot);
function doing() {
  const s = G.s, p = current(s), t = TILES[p.pos]; if (G.busy) return 'Jogando…';
  if (s.phase === 'over') return `${esc(byId(s, s.winner).name)} é o dono de Assú!`;
  if (!G.linked) return 'Sem conexão. Tentando voltar…';
  if (p.bot) return 'Pensando…';
  if (!myTurn()) return offline(p) ? 'Caiu a conexão dele.' : { roll: 'Vai jogar os dados.', buy: `Tá pensando em comprar ${t.name}.`, ride: 'Tá escolhendo onde o mototáxi para.', debt: 'Tá negativado e se virando.', end: s.trade ? 'Tá negociando uma troca.' : 'Tá fechando a vez.' }[s.step];
  if (waiting()) return `Esperando ${esc(byId(s, s.trade.to).name)} responder a troca.`;
  if (s.step === 'roll') return p.stuck ? 'Tu tá atolado: tire 7 ou mais.' : s.again ? 'Dados iguais! Joga de novo.' : 'Jogue os dados.';
  if (s.step === 'buy') return `Quer comprar ${t.name}?`;
  if (s.step === 'ride') return p.cash < RIDE_FEE ? 'Sem dinheiro pro mototáxi.' : 'Toque na casa onde tu quer descer.';
  if (s.step === 'debt') return p.cash >= s.debt.amt ? 'Já dá pra quitar a dívida.' : `Faltam ${s.debt.amt - p.cash} pra quitar a dívida.`;
  return 'Negocie, construa ou passe a vez.';
}
function drawTurn() {
  const s = G.s, over = s.phase === 'over' && !G.busy, p = over ? byId(s, s.winner) : byId(s, G.turn) || current(s), mine = !over && !p.bot && p.id === (alone() ? actor() : p.id), you = mine && alone(), el = $('#turn');
  el.classList.toggle('mine', mine); el.style.setProperty('--c', COLORS[p.tok]); put($('.mug', el), face(p)); put($('h2', el), over ? 'Fim de jogo' : you ? 'SUA VEZ!' : `Vez de ${esc(p.name)}`); el.classList.toggle('me', you); put($('p', el), doing());
}
// chegou a vez: a placa pula e a borda da tela acende uma vez
export function newTurn() {
  drawTurn(); drawPlates(); const mine = !byId(G.s, G.turn)?.bot && (!alone() || isMe(G.turn)), el = $('#turn'), aura = $('#aura');
  el.animate([{ scale: 0.86 }, { scale: 1.09, offset: 0.45 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  if (mine) aura.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' });
}
/* relógio: o número muda uma vez por segundo, e a barra anda sozinha na placa de vídeo */
let barKey = '', lastBeep = 0;
export function clock() {
  const s = G.s, c = $('#clock'), b = $('#bar'); if (!c || !s) return; const on = s.phase === 'play' && s.until, left = on ? Math.max(0, Math.min(TURN_MS, s.until - G.net.now())) : 0, sec = Math.ceil(left / 1000), txt = on ? String(sec) : '';
  if (c.textContent !== txt) { c.textContent = txt; const low = on && sec <= 15; c.classList.toggle('low', low); b.classList.toggle('low', low); }
  const k = `${on ? s.until : 0}|${G.busy}`; if (k !== barKey) { barKey = k; b.style.transition = 'none'; b.style.transform = `scaleX(${left / TURN_MS})`; if (on && !G.busy) { b.getBoundingClientRect(); b.style.transition = `transform ${left}ms linear`; b.style.transform = 'scaleX(0)'; } }
  if (on && sec <= 10 && sec > 0 && sec !== lastBeep && !G.busy && myTurn()) { lastBeep = sec; sfx.late(); }
}

/* ---------- nome, dinheiro e propriedades de cada um ---------- */
let plateKey = '';
const plate = (id) => $(`.plate[data-id="${CSS.escape(id)}"]`);
export function drawPlates() {
  const s = G.s, box = $('#plates'); if (!box) return; const now = G.turn;
  const html = s.players.map((p) => {
    const l = Object.keys(G.own).map(Number).filter((i) => G.own[i].o === p.id).sort((a, b) => TILES[a].price - TILES[b].price || (TILES[a].group > TILES[b].group ? 1 : -1)), out = G.shown[p.id]?.out;
    return `<button class="plate ${p.id === now ? 'now' : ''} ${out ? 'out' : ''} ${l.length || out || offline(p) ? '' : 'bare'}" data-a="who" data-id="${esc(p.id)}" style="--c:${COLORS[p.tok]}" aria-label="Ver as propriedades de ${esc(p.name)}">${face(p)}<span class="nm">${esc(p.name)}${isMe(p.id) && p.name !== 'Tu' ? '<i> (tu)</i>' : ''}</span><b class="cash"></b><span class="pips">${out ? 'quebrou' : offline(p) ? 'sem conexão' : l.map((i) => `<i class="${hasSet({ own: G.own }, i) ? 'full' : ''}" style="--k:${TILES[i].color}"></i>`).join('')}</span></button>`;
  }).join('');
  if (html === plateKey) return s.players.forEach((p) => showCash(p.id)); const old = Object.fromEntries([...box.children].map((e) => [e.dataset.id, e._v])); plateKey = html; box.innerHTML = html;
  s.players.forEach((p) => { const e = plate(p.id); if (old[p.id] !== undefined) e._v = old[p.id]; showCash(p.id); }); layout();
}
// quem está devendo aparece no negativo, em vermelho
function showCash(id) {
  const s = G.s, p = byId(s, id), e = plate(id); if (!e) return; const v = (G.shown[id]?.cash ?? p.cash) - (s.debt && !G.busy && p === current(s) ? s.debt.amt : 0), c = $('.cash', e), draw = (n) => { e._v = n; c.textContent = n; c.classList.toggle('neg', n < 0); };
  if (e._v === undefined || document.hidden) return draw(v); if (e._to === v && e._run) return; e._to = v; const from = e._v, t0 = performance.now(); if (from === v) return draw(v); e._run = true;
  const tick = (t) => { if (e._to !== v || !e.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / 460)); draw(Math.round(from + (v - from) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(tick); else e._run = false; }; requestAnimationFrame(tick);
}
export function cash(id, d) {
  showCash(id); const e = plate(id); if (!e || document.hidden) return; const f = document.createElement('span'); f.className = `float ${d > 0 ? 'up' : 'dn'}`; f.textContent = (d > 0 ? '+' : '−') + Math.abs(d); e.append(f);
  f.animate([{ transform: 'translateY(6px) scale(.7)', opacity: 0 }, { transform: 'translateY(-10px) scale(1.12)', opacity: 1, offset: 0.2 }, { transform: 'translateY(-14px)', opacity: 1, offset: 0.65 }, { transform: 'translateY(-34px)', opacity: 0 }], { duration: 1500, easing: 'ease-out' }).onfinish = () => f.remove();
  e.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)', offset: 0.25 }, { filter: 'brightness(1)' }], { duration: 420 });
}

/* ---------- botões da vez ---------- */
export function buyHint(i, id = actor()) {
  const s = G.s, t = TILES[i], g = groupOf(i), have = g.filter((j) => s.own[j]?.o === id).length, rival = s.players.find((p) => p.id !== id && !p.out && g.filter((j) => s.own[j]?.o === p.id).length === g.length - 1);
  if (have === g.length - 1) return `<b>Com essa tu fecha ${t.type === 'lot' ? `o bairro ${t.short}` : 'o monopólio'}!</b>`;
  if (rival) return `Cuidado: ${esc(rival.name)} tá a uma casa de fechar ${t.type === 'lot' ? t.short : 'esse monopólio'}.`;
  return `${t.type === 'lot' ? `Aluguel ${t.rent}` : `Aluguel: dados × ${EST_RENT[t.group][have]}`} · tu tem ${have} de ${g.length}${t.type === 'lot' ? ` em ${t.short}` : ''}`;
}
// bairro mais valioso onde dá pra subir obra agora
export function bestBuild(id = actor()) {
  const s = G.s, l = ownedBy(s, id).filter((i) => options(s, id, i).up); if (!l.length) return null; const i = l.sort((a, b) => TILES[b].price - TILES[a].price)[0], low = Math.min(...groupOf(i).map((j) => s.own[j].lv)), can = groupOf(i).filter((j) => s.own[j].lv === low), n = Math.min(can.length, Math.floor(byId(s, id).cash / TILES[i].up));
  return { i, n, cost: n * TILES[i].up, name: TILES[i].short, gain: can.slice(0, n).reduce((a, j) => a + rentAt(j, low + 1) - rentAt(j, low, true), 0) };
}
// pra onde vale a pena ir de mototáxi
function rideIdeas(p) {
  const s = G.s, free = TILES.map((t, i) => i).filter((i) => TILES[i].price && !s.own[i] && i !== p.pos && p.cash - RIDE_FEE + (i < p.pos ? LAP_BONUS : 0) >= TILES[i].price), score = (i) => { const g = groupOf(i), n = g.filter((j) => s.own[j]?.o === p.id).length; return (n === g.length - 1 ? 1e4 : n * 900) + TILES[i].price; };
  const best = free.sort((a, b) => score(b) - score(a))[0], l = []; if (best !== undefined) l.push({ i: best, label: nameOf(best), sub: groupOf(best).filter((j) => s.own[j]?.o === p.id).length === groupOf(best).length - 1 ? 'fecha o monopólio' : `à venda por ${TILES[best].price}` }); l.push({ i: 0, label: 'Feira', sub: `ganha ${LAP_BONUS}` }); return l;
}
function plan() {
  const s = G.s; if (s.phase === 'over') return { acts: [{ a: 'result', ic: IC.settle, label: 'Ver resultado', c: 'go' }] }; const p = current(s), t = TILES[p.pos];
  if (G.busy || !G.linked || (!alone() && s.trade && !byId(s, s.trade.to).bot)) return { acts: [] };
  if (!myTurn()) return { acts: offline(p) ? [{ a: 'skip', ic: IC.end, label: 'Pular a vez dele', c: 'alt' }] : [] };
  const mine = { a: 'mine', ic: IC.mine, label: 'Propriedades', c: 'alt' }, trade = waiting() ? { a: 'decline', ic: IC.pass, label: 'Cancelar troca', c: 'alt' } : { a: 'trade', ic: IC.trade, label: 'Trocar', c: 'alt' }, space = 'espaço';
  if (s.step === 'roll') return p.stuck ? { hint: 'Na terceira tentativa tu sai de qualquer jeito.', acts: [mine, { a: 'roll', ic: IC.roll, label: 'Tentar a sorte', c: 'go', key: space }, { a: 'unstick', ic: IC.unstick, label: `Trator (${MUD_FEE})`, c: 'alt', off: p.cash < MUD_FEE }] } : { acts: [mine, { a: 'roll', ic: IC.roll, label: 'Jogar dados', c: 'go', key: space }, trade] };
  if (s.step === 'buy') { const no = p.cash < t.price; return { hint: no ? `Tu tem ${p.cash}. Venda ou penhore alguma coisa pra completar.` : buyHint(p.pos), acts: [mine, { a: 'buy', ic: IC.buy, label: `Comprar por ${t.price}`, c: 'ok', off: no, key: 'C' }, { a: 'pass', ic: IC.pass, label: 'Deixar', c: 'alt', key: 'X' }] }; }
  if (s.step === 'ride') { if (p.cash < RIDE_FEE) return { acts: [{ a: 'pass', ic: IC.end, label: 'Seguir', c: 'ok', key: space }] }; if (aim !== null) return { hint: aim === 0 || aim < p.pos ? `Passando na Feira tu ainda ganha ${LAP_BONUS}.` : '', acts: [{ a: 'ride', i: aim, ic: IC.go, label: `Ir pra ${nameOf(aim)} (${RIDE_FEE})`, c: 'ok' }, { a: 'pass', ic: IC.pass, label: 'Ficar aqui', c: 'alt', key: 'X' }] }; return { hint: `A corrida custa ${RIDE_FEE}.`, acts: [...rideIdeas(p).map((o) => ({ a: 'ride', i: o.i, ic: IC.go, label: o.label, sub: o.sub, c: 'ok half' })), { a: 'pass', ic: IC.pass, label: 'Ficar aqui', c: 'alt', key: 'X' }] }; }
  if (s.step === 'debt') {
    if (p.cash >= s.debt.amt) return { acts: [mine, { a: 'settle', ic: IC.ok, label: `Pagar ${s.debt.amt}`, c: 'ok', key: space }, trade] }; const c = coverPlan(s, p.id); if (!c) return { hint: 'Nem vendendo tudo dá pra pagar. Só uma troca salva.', acts: [mine, trade, { a: 'askbust', ic: IC.bust, label: 'Declarar falência', c: 'bad' }] };
    return { hint: [c.pawn.length ? `penhora ${listOf(c.pawn.map(nameOf))}` : '', c.down.length ? `vende ${plural(c.down.length, 'casa', 'casas')} em ${listOf([...new Set(c.down.map((i) => TILES[i].short))])}` : ''].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()), acts: [mine, { a: 'autopay', ic: IC.ok, label: `Quitar ${s.debt.amt}`, sub: 'vende só o necessário', c: 'ok' }, trade] };
  }
  const b = bestBuild(); return { hint: b ? `<button class="tiplink" data-a="upall" data-i="${b.i}">${IC.up}Construir ${b.n > 1 ? `${b.n}× ` : ''}no ${b.name} por ${b.cost} <i>aluguel +${b.gain}</i></button>` : '', acts: [mine, { a: 'end', ic: IC.end, label: 'Passar a vez', c: 'ok', key: space }, trade] };
}
let aim = null; // casa escolhida pro mototáxi no celular, esperando confirmar
export const aimAt = (i) => { aim = i; drawDock(); }; export const aimed = () => aim;
export function drawDock() {
  const el = $('#dock'); if (!el) return; if (G.s.step !== 'ride') aim = null; const p = plan(); el.classList.toggle('off', !p.acts.length); if (!p.acts.length) return;
  put($('#hint'), p.hint || ''); el.dataset.n = p.acts.length;
  put($('#acts'), p.acts.map((b) => `<button class="act ${b.c}" data-a="${b.a}" ${b.i !== undefined ? `data-i="${b.i}"` : ''} ${b.off ? 'disabled' : ''}>${b.ic}<span>${b.label}${b.sub ? `<small>${b.sub}</small>` : ''}</span>${b.key ? `<kbd>${b.key}</kbd>` : ''}</button>`).join(''));
}
export const hideDock = () => $('#dock')?.classList.add('off');
export const stopWait = hideDock;

/* ---------- miudezas ---------- */
// soma dos dados, do lado deles
export function sum([a, b]) {
  const el = $('#sum'); if (!el || document.hidden) return; const p = G.view.diceSpot(), [x, y] = G.view.project(p.x, 1.5, p.z); el.innerHTML = `${a + b}${a === b ? '<small>iguais!</small>' : ''}`; el.style.left = `${x}px`; el.style.top = `${y}px`;
  el.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-70%) scale(1.2)', opacity: 1, offset: 0.16 }, { transform: 'translate(-50%,-70%) scale(1)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-120%) scale(.9)', opacity: 0 }], { duration: 1350, easing: 'ease-out' });
}
export const cinema = (on) => $('#app').classList.toggle('cinema', on);
export function tip(i, x, y) {
  const el = $('#tip'); if (!el) return; if (i < 0 || G.view.playing) { G.view.glow.hover(-1); el.classList.remove('on'); return; } G.view.glow.hover(i); const t = TILES[i], o = G.own[i], s = { ...G.s, own: G.own };
  put(el, `<b>${t.name}</b> ${o ? `<i style="--c:${colorOf(o.o)}"></i>${esc(byId(G.s, o.o).name)} · ${o.pawn ? 'penhorado' : t.type === 'est' ? `dados × ${rentOf(s, i) / (G.s.dice[0] + G.s.dice[1])}` : `aluguel ${rentOf(s, i)}`}` : t.price ? `à venda por ${t.price}` : t.amount ? `paga ${t.amount}` : t.tag}`);
  const w = el.offsetWidth, l = Math.min(innerWidth - w - 8, Math.max(8, x + 16)), q = y > innerHeight - 90 ? y - 46 : y + 20; el.style.transform = `translate(${l}px,${q}px)`; el.classList.add('on');
}
export function drawTools() {
  const s = $('#tools [data-a=mute]'), z = $('#tools [data-a=zoom]'); if (!s) return; put(s, muted() ? IC.mute : IC.sound); s.title = muted() ? 'Ligar o som (M)' : 'Desligar o som (M)'; s.setAttribute('aria-label', s.title); s.classList.toggle('no', muted());
  put(z, G.view.close ? IC.far : IC.near); z.title = G.view.close ? 'Afastar (Z)' : 'Ver de perto (Z)'; z.setAttribute('aria-label', z.title); z.classList.toggle('on', G.view.close);
}
let fpsT = 0;
export function showFps(on) { store.set('ib-fps', on ? '1' : ''); clearInterval(fpsT); const el = $('#fps'); if (!el) return; el.hidden = !on; if (on) fpsT = setInterval(() => { if (G.view) el.textContent = `${G.view.meter.fps} fps · ${G.view.meter.cpu.toFixed(1)} ms · ${G.view.quality}`; }, 500); }
export function draw() {
  const s = G.s, el = $('#round'); if (!el) return; el.textContent = `Rodada ${Math.min(s.round, s.max || Infinity)}${s.max ? ` de ${s.max}` : ''}${G.net.local ? '' : ` · sala ${G.net.code}`}`; $('#app').classList.toggle('yours', myTurn());
  drawTurn(); drawPlates(); drawDock(); drawTools(); clock();
}
