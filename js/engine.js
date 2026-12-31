// Regras do jogo. Função pura: act(estado, jogador, ação) -> novo estado, ou null se a jogada não vale.
import { TILES, CARDS, START_CASH, LAP_BONUS, MUD, MUD_FEE, RIDE_FEE, TOKENS, COLORS, RENT_X, MAX_LV, EST_RENT, SELL, TURN_MS } from './data.js';

const N = TILES.length;
export const newRoom = (hostId) => ({
  v: 4, until: 0, seq: 0, phase: 'lobby', host: hostId, max: 0, round: 1, players: [], turn: 0, step: 'roll',
  dice: [1, 1], again: false, streak: 0, own: {}, deck: [], debt: null, trade: null, winner: null, log: [], ev: [],
});

export const byId = (s, id) => s.players.find((p) => p.id === id);
export const current = (s) => s.players[s.turn];
export const ownedBy = (s, id) => Object.keys(s.own).map(Number).filter((i) => s.own[i].o === id).sort((a, b) => a - b);
export const groupOf = (i) => TILES.map((t, j) => j).filter((j) => TILES[i].group && TILES[j].group === TILES[i].group);
// Dono do monopólio inteiro (bairro ou grupo de estabelecimentos)?
export const hasSet = (s, i) => !!TILES[i].group && !!s.own[i] && groupOf(i).every((j) => s.own[j]?.o === s.own[i].o);
export const pawnValue = (i) => TILES[i].price / 2;
export const sellValue = (s, i) => Math.round(TILES[i].price * SELL) - (s.own[i].pawn ? pawnValue(i) : 0);
export const redeemCost = (i) => Math.round(TILES[i].price * 0.6);

export function rentAt(i, lv, set) {
  const r = TILES[i].rent;
  return lv ? r * RENT_X[lv] : set ? r * 2 : r;
}
export function rentOf(s, i) {
  const o = s.own[i];
  if (!o || o.pawn) return 0;
  if (TILES[i].type === 'est') {
    const count = groupOf(i).filter((j) => s.own[j]?.o === o.o).length;
    return (s.dice[0] + s.dice[1]) * EST_RENT[TILES[i].group][count - 1];
  }
  return rentAt(i, o.lv, hasSet(s, i));
}
export function worth(s, id) {
  return byId(s, id).cash + ownedBy(s, id).reduce((sum, i) => {
    const o = s.own[i];
    return sum + (o.pawn ? pawnValue(i) : TILES[i].price) + (o.lv ? o.lv * TILES[i].up : 0);
  }, 0);
}
const locked = (s, i) => TILES[i].type === 'lot' && TILES[i].type === 'lot' && hasSet(s, i) && groupOf(i).some((j) => s.own[j].lv > 0);
export const tradable = (s, id) => ownedBy(s, id).filter((i) => !locked(s, i));

// O que dá pra fazer com uma propriedade tua agora (a interface usa isto pra montar os botões).
export function options(s, id, i) {
  const o = s.own[i], p = byId(s, id);
  if (!o || o.o !== id || s.phase !== 'play' || current(s).id !== id) return {};
  const t = TILES[i], set = hasSet(s, i), all = set ? groupOf(i).map((j) => s.own[j]) : [];
  return {
    up: t.type === 'lot' && set && s.step !== 'debt' && all.every((q) => !q.pawn && o.lv <= q.lv) && o.lv < MAX_LV && p.cash >= t.up,
    down: o.lv > 0 && all.every((q) => o.lv >= q.lv),
    pawn: !o.pawn && !locked(s, i),
    sell: !locked(s, i),
    redeem: o.pawn && s.step !== 'debt' && p.cash >= redeemCost(i),
  };
}

const log = (s, m) => { s.log.push(m); if (s.log.length > 40) s.log.shift(); };
const cash = (s, p, d) => { if (d) { p.cash += d; s.ev.push({ t: 'cash', p: p.id, d }); } };
// Registra no histórico e mostra um cartãozinho na tela de todo mundo.
const note = (s, p, m, i, k = 'info', h = '', v = 0, to = null) => { log(s, m); s.ev.push({ t: 'note', p: p.id, x: m, i, k, h, v, to }); };
const alive = (s) => s.players.filter((p) => !p.out);
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const settle = (s) => { s.step = s.again && !current(s).stuck ? 'roll' : 'end'; };

function pay(s, p, amt, to, why) {
  const can = p.cash >= amt, m = `${p.name} ${can ? 'pagou' : 'deve'} ${amt} ${why}.`;
  log(s, m);
  // aluguel e imposto têm ceninha própria
  if (to || why === 'de imposto') s.ev.push({ t: 'scene', p: p.id, to: to || null, i: p.pos, v: amt, debt: !can });
  else if (!can) s.ev.push({ t: 'note', p: p.id, x: `${m} Precisa vender ou penhorar alguma coisa.`, k: 'bad', h: 'NEGATIVADO!', v: -amt, to: null });
  if (p.cash >= amt) { cash(s, p, -amt); if (to) cash(s, byId(s, to), amt); } else { s.debt = { amt, to: to || null }; s.step = 'debt'; }
}
function collect(s, p, amt) {
  let sum = 0;
  for (const q of alive(s)) if (q !== p) { const d = Math.min(q.cash, amt); cash(s, q, -d); sum += d; }
  cash(s, p, sum);
}
function move(s, p, n) {
  const from = p.pos, raw = from + n;
  p.pos = ((raw % N) + N) % N;
  s.ev.push({ t: 'move', p: p.id, from, n });
  if (raw >= N) { cash(s, p, LAP_BONUS); log(s, `${p.name} passou na Feira e ganhou ${LAP_BONUS}.`); }
}
function toMud(s, p) {
  s.ev.push({ t: 'jump', p: p.id, to: MUD });
  p.pos = MUD; p.stuck = 1; note(s, p, `${p.name} caiu no Atoleiro e ficou preso.`, MUD, 'bad', 'ATOLOU!'); settle(s);
}

function land(s, p, rnd) {
  const i = p.pos, t = TILES[i], o = s.own[i];
  settle(s);
  s.ev.push({ t: 'land', i });
  if (t.type === 'lot' || t.type === 'est') {
    if (!o) s.step = 'buy';
    else if (o.o !== p.id && !o.pawn) pay(s, p, rentOf(s, i), o.o, `de aluguel em ${t.name} pra ${byId(s, o.o).name}`);
  } else if (t.type === 'tax') pay(s, p, t.amount, null, 'de imposto');
  else if (t.type === 'rest') { note(s, p, `${p.name} descansou na rede e ganhou 60.`, p.pos, 'good', 'SOMBRA E ÁGUA FRESCA', 60); cash(s, p, 60); }
  else if (t.type === 'ride') s.step = 'ride';
  else if (t.type === 'mud') { p.stuck = 1; note(s, p, `${p.name} caiu no Atoleiro e ficou preso.`, MUD, 'bad', 'ATOLOU!'); settle(s); }
  else if (t.type === 'card') {
    if (!s.deck.length) s.deck = shuffle(CARDS.map((_, j) => j), rnd);
    const c = CARDS[s.deck.pop()], houses = ownedBy(s, p.id).reduce((a, j) => a + (s.own[j].lv || 0), 0);
    const rich = c.each ? alive(s).reduce((a, q) => a + (q === p ? 0 : Math.min(q.cash, c.each)), 0) : 0;
    const dest = c.goto !== undefined ? c.goto : c.move ? (p.pos + c.move + N) % N : -1, lap = c.goto !== undefined ? c.goto <= p.pos : p.pos + (c.move || 0) >= N;
    // efeito exato da carta, com nome e valor
    const fx = c.cash ? `${p.name} ${c.cash > 0 ? 'ganha' : 'perde'} ${Math.abs(c.cash)}` : c.each ? `${p.name} ganha ${rich} (${c.each} de cada jogador)`
      : c.repair ? (houses ? `${p.name} perde ${houses * c.repair} (${houses} × ${c.repair})` : `${p.name} não tem casa construída e não paga nada`)
      : c.mud ? `${p.name} vai pro Atoleiro e fica preso` : `${p.name} ${c.move < 0 ? `volta ${-c.move} casas` : c.move ? `anda ${c.move} casas` : 'vai'} até ${TILES[dest].name}${lap ? ` e ganha ${LAP_BONUS} na Feira` : ''}`;
    const good = c.cash > 0 || c.each ? 'good' : c.cash < 0 || c.mud || (c.repair && houses) ? 'bad' : 'info';
    s.ev.push({ t: 'card', x: c.x, fx, k: good });
    log(s, `Matutage: ${c.x} ${fx}.`);
    if (c.cash > 0) cash(s, p, c.cash);
    if (c.cash < 0) pay(s, p, -c.cash, null, 'pela Matutage');
    if (c.each) collect(s, p, c.each);
    if (c.repair) {
      const n = houses;
      if (n) pay(s, p, n * c.repair, null, 'ao pedreiro');
    }
    if (c.mud) toMud(s, p);
    if (c.move) { move(s, p, c.move); land(s, p, rnd); }
    if (c.goto !== undefined) { move(s, p, (c.goto - p.pos + N) % N); land(s, p, rnd); }
  }
}

function finish(s, id) {
  s.phase = 'over'; s.winner = id; s.trade = null; s.debt = null;
  s.ev.push({ t: 'win', p: id }); log(s, `${byId(s, id).name} é o novo dono de Assú!`);
}
const clock = (s, now, extra = 0) => { s.until = now + TURN_MS + extra; };
function next(s) {
  const left = alive(s);
  if (left.length === 1) return finish(s, left[0].id);
  do {
    s.turn = (s.turn + 1) % s.players.length;
    if (s.turn === 0) s.round++;
  } while (s.players[s.turn].out);
  if (s.max && s.round > s.max) {
    return finish(s, left.slice().sort((a, b) => worth(s, b.id) - worth(s, a.id))[0].id);
  }
  Object.assign(s, { step: 'roll', again: false, streak: 0, debt: null, trade: null });
  s.ev.push({ t: 'turn', p: current(s).id });
}
// Acabou o tempo com dívida: vende e penhora sozinho até dar; se não der, quebra.
function forcePay(s, p) {
  while (p.cash < s.debt.amt) {
    const l = ownedBy(s, p.id), can = (k) => l.find((i) => options(s, p.id, i)[k]);
    const d = can('down'), w = can('pawn');
    if (d !== undefined) { s.own[d].lv--; cash(s, p, TILES[d].up / 2); } else if (w !== undefined) { s.own[w].pawn = true; cash(s, p, pawnValue(w)); } else break;
  }
  if (p.cash < s.debt.amt) return bust(s, p, s.debt.to);
  const { amt, to } = s.debt; cash(s, p, -amt); if (to) cash(s, byId(s, to), amt);
  log(s, `${p.name} pagou a dívida no aperto.`);
}
function bust(s, p, toId) {
  const to = toId && !byId(s, toId).out ? byId(s, toId) : null, money = p.cash;
  cash(s, p, -money); if (to) cash(s, to, money);
  const lost = ownedBy(s, p.id); for (const i of lost) delete s.own[i]; // tudo volta pro banco, sem dono
  p.out = true; note(s, p, `${p.name} quebrou e saiu do jogo.${lost.length ? ' As propriedades dele voltaram pro banco e estão à venda.' : ''}`, undefined, 'bad', 'QUEBROU!');
}
function validTrade(s, t) {
  const a = byId(s, t.from), b = byId(s, t.to);
  if (!a || !b || a === b || a.out || b.out) return false;
  const inOrder = (v) => Number.isInteger(v) && v >= 0;
  return inOrder(t.pay) && inOrder(t.ask) && a.cash >= t.pay && b.cash >= t.ask
    && t.give.every((i) => tradable(s, a.id).includes(i)) && t.get.every((i) => tradable(s, b.id).includes(i))
    && (t.give.length + t.get.length > 0);
}

function lobby(s, uid, a, rnd) {
  const p = byId(s, uid);
  if (a.t === 'join') {
    if (p) { p.name = clean(a.name); return true; }
    if (s.players.length >= 6) return false;
    const used = s.players.map((q) => q.tok), tok = [0, 1, 2, 3, 4, 5].find((i) => !used.includes(i));
    s.players.push({ id: uid, name: clean(a.name), tok, cash: START_CASH, pos: 0, stuck: 0, out: false });
  } else if (a.t === 'tok') {
    if (!p || !TOKENS[a.i] || s.players.some((q) => q.tok === a.i)) return false;
    p.tok = a.i;
  } else if (a.t === 'max' && uid === s.host) s.max = [0, 15, 30].includes(a.n) ? a.n : 0;
  else if (a.t === 'leave' || (a.t === 'kick' && uid === s.host)) {
    const id = a.t === 'kick' ? a.id : uid;
    s.players = s.players.filter((q) => q.id !== id);
    if (s.host === id && s.players[0]) s.host = s.players[0].id;
  } else if (a.t === 'start' && uid === s.host && s.players.length > 1) {
    shuffle(s.players, rnd);
    s.phase = 'play'; log(s, `Começou! ${current(s).name} joga primeiro.`);
    s.ev.push({ t: 'turn', p: current(s).id });
  } else return false;
  return true;
}
const clean = (n) => String(n || '').trim().slice(0, 14) || 'Sem nome';

function step(s, uid, a, rnd, now) {
  if (s.phase === 'lobby') return lobby(s, uid, a, rnd);
  const me = byId(s, uid);
  if (!me) return false;
  if (a.t === 'again' && s.phase === 'over') {
    const old = JSON.parse(JSON.stringify(s));
    Object.assign(s, newRoom(old.host), { seq: old.seq, max: old.max });
    s.players = old.players.map((p) => ({ id: p.id, name: p.name, tok: p.tok, cash: START_CASH, pos: 0, stuck: 0, out: false }));
    return true;
  }
  if (s.phase !== 'play') return false;
  const p = current(s);

  // Ações que não dependem de ser a tua vez
  if (a.t === 'accept' || a.t === 'decline') {
    const t = s.trade;
    if (!t || (a.t === 'accept' ? uid !== t.to : uid !== t.to && uid !== t.from)) return false;
    s.trade = null;
    if (a.t === 'decline') { log(s, 'A troca não rolou.'); return true; }
    if (!validTrade(s, t)) { log(s, 'A troca caiu: alguma coisa mudou.'); return true; }
    const A = byId(s, t.from), B = byId(s, t.to);
    cash(s, A, t.ask - t.pay); cash(s, B, t.pay - t.ask);
    t.give.forEach((i) => { s.own[i].o = B.id; }); t.get.forEach((i) => { s.own[i].o = A.id; });
    const list = (l, m) => [...l.map((i) => TILES[i].name), m ? `${m} em dinheiro` : ''].filter(Boolean).join(', ') || 'nada';
    note(s, A, `Troca fechada! ${A.name} deu ${list(t.give, t.pay)}. ${B.name} deu ${list(t.get, t.ask)}.`, undefined, 'good', 'TROCA FECHADA!', 0, B.id);
    return true;
  }
  if (a.t === 'leave' || a.t === 'kick') {
    const q = a.t === 'kick' ? byId(s, a.id) : me;
    if (!q || q.out) return false;
    const turn = q === p;
    bust(s, q, turn && s.debt ? s.debt.to : null);
    if (s.trade && [s.trade.from, s.trade.to].includes(q.id)) s.trade = null;
    if (s.debt?.to === q.id) s.debt.to = null;
    if (s.host === q.id) s.host = alive(s)[0].id;
    if (turn || alive(s).length === 1) next(s);
    return true;
  }
  if (a.t === 'skip') {
    if (s.step === 'debt') bust(s, p, s.debt.to); else log(s, `A vez de ${p.name} foi pulada.`);
    next(s); return true;
  }

  if (a.t === 'timeout') {
    if (a.until !== s.until || now < s.until) return false;
    note(s, p, `Acabou o tempo de ${p.name}. A vez passou.`, undefined, 'bad', 'TEMPO ESGOTADO!');
    if (s.step === 'debt') forcePay(s, p);
    next(s); return true;
  }

  if (uid !== p.id) return false;
  const i = a.i, can = options(s, uid, i);
  switch (a.t) {
    case 'roll': {
      if (s.step !== 'roll') return false;
      const d = [1 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 6)], sum = d[0] + d[1];
      s.dice = d; s.ev.push({ t: 'dice', d }); s.trade = null;
      log(s, `${p.name} tirou ${d[0]} e ${d[1]}.`);
      if (p.stuck) {
        if (sum < 7 && p.stuck < 3) { p.stuck++; s.again = false; s.step = 'end'; note(s, p, `${p.name} não conseguiu sair do Atoleiro.`, MUD, 'bad', 'CONTINUA ATOLADO'); return true; }
        p.stuck = 0; s.again = false; note(s, p, `${p.name} saiu do Atoleiro!`, MUD, 'good', 'DESATOLOU!');
      } else {
        s.again = d[0] === d[1] && s.streak < 2;
        if (s.again) s.streak++;
      }
      move(s, p, sum); land(s, p, rnd); return true;
    }
    case 'unstick':
      if (s.step !== 'roll' || !p.stuck || p.cash < MUD_FEE) return false;
      cash(s, p, -MUD_FEE); p.stuck = 0; log(s, `${p.name} pagou um trator pra desatolar.`); return true;
    case 'buy': {
      const t = TILES[p.pos];
      if (s.step !== 'buy' || p.cash < t.price) return false;
      cash(s, p, -t.price); s.own[p.pos] = { o: p.id, lv: 0, pawn: false };
      s.ev.push({ t: 'buy', p: p.id, i: p.pos }); note(s, p, `${p.name} comprou ${t.name} por ${t.price}.`, p.pos, 'good', 'COMPROU!', -t.price);
      settle(s); return true;
    }
    case 'pass':
      if (s.step !== 'buy' && s.step !== 'ride') return false;
      settle(s); return true;
    case 'ride':
      if (s.step !== 'ride' || p.cash < RIDE_FEE || !TILES[i] || i === p.pos) return false;
      cash(s, p, -RIDE_FEE); log(s, `${p.name} foi de mototáxi pra ${TILES[i].name}.`);
      move(s, p, (i - p.pos + N) % N); land(s, p, rnd); return true;
    case 'up': if (!can.up) return false;
      cash(s, p, -TILES[i].up); s.own[i].lv++; s.ev.push({ t: 'build', i }); note(s, p, `${p.name} construiu em ${TILES[i].name}.`, i, 'good', 'CONSTRUIU!', -TILES[i].up); return true;
    case 'down': if (!can.down) return false;
      s.own[i].lv--; cash(s, p, TILES[i].up / 2); note(s, p, `${p.name} vendeu uma construção em ${TILES[i].name}.`, i, 'info', 'VENDEU UMA CASA', TILES[i].up / 2); return true;
    case 'pawn': if (!can.pawn) return false;
      s.own[i].pawn = true; cash(s, p, pawnValue(i)); note(s, p, `${p.name} penhorou ${TILES[i].name}.`, i, 'info', 'PENHOROU', pawnValue(i)); return true;
    case 'sell': {
      if (!can.sell) return false;
      const v = sellValue(s, i); delete s.own[i]; cash(s, p, v); note(s, p, `${p.name} vendeu ${TILES[i].name} pro banco por ${v}.`, i, 'info', 'VENDEU!', v); return true;
    }
    case 'redeem': if (!can.redeem) return false;
      s.own[i].pawn = false; cash(s, p, -redeemCost(i)); note(s, p, `${p.name} resgatou ${TILES[i].name}.`, i, 'good', 'RESGATOU!', -redeemCost(i)); return true;
    case 'settle': {
      if (s.step !== 'debt' || p.cash < s.debt.amt) return false;
      const { amt, to } = s.debt; s.debt = null;
      cash(s, p, -amt); if (to) cash(s, byId(s, to), amt);
      log(s, `${p.name} quitou a dívida.`); settle(s); return true;
    }
    case 'bust': if (s.step !== 'debt') return false;
      bust(s, p, s.debt.to); next(s); return true;
    case 'offer': {
      const t = { from: uid, to: a.to, give: a.give || [], get: a.get || [], pay: a.pay || 0, ask: a.ask || 0 };
      if (!validTrade(s, t)) return false;
      s.trade = t; log(s, `${p.name} propôs uma troca pra ${byId(s, a.to).name}.`); return true;
    }
    case 'end': if (s.step !== 'end') return false;
      next(s); return true;
    default: return false;
  }
}

export const SHOW = { dice: 3300, land: 1100, card: 6000, note: 4300, scene: 7600, cash: 500 };
export function act(prev, uid, a, rnd = Math.random, now = Date.now()) {
  const s = JSON.parse(JSON.stringify(prev));
  s.ev = [];
  const { turn, round, phase } = s;
  if (step(s, uid, a, rnd, now) === false) return null;
  // O relógio volta pra 90s na vez nova e depois de cada lance de dados (com folga pra animação).
  if (s.phase === 'play' && (phase !== 'play' || s.turn !== turn || s.round !== round)) clock(s, now, 2500 + s.ev.reduce((t, e) => t + (SHOW[e.t] || 0), 0));
  else if (s.phase === 'play') {
    // o tempo das animações e dos cartões não sai dos 90 segundos do jogador
    const show = s.ev.reduce((t, e) => t + (SHOW[e.t] || 0) + (e.t === 'move' ? Math.abs(e.n) * 280 : 0), 0);
    if (a.t === 'roll' || a.t === 'ride') clock(s, now, show); else if (show) s.until = Math.min(now + TURN_MS, s.until + show);
  }
  s.seq++;
  return s;
}
export const colorOf = (p) => COLORS[p.tok];
