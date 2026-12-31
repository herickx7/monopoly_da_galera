// Regras do jogo. Função pura: act(estado, jogador, ação) -> novo estado, ou null se a jogada não vale.
import { TILES, CARDS, START_CASH, LAP_BONUS, MUD, MUD_FEE, RIDE_FEE, TOKENS, COLORS, RENT_X, MAX_LV, EST_RENT, SELL, TURN_MS } from './data.js';

const N = TILES.length;
export const newRoom = (hostId) => ({
  v: 5, until: 0, seq: 0, phase: 'lobby', host: hostId, max: 0, round: 1, players: [], turn: 0, step: 'roll',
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
// classificação: o vencedor, depois quem ainda tá de pé por patrimônio, depois quem quebrou
export const ranking = (s) => s.players.slice().sort((a, b) => (b.id === s.winner) - (a.id === s.winner) || a.out - b.out || worth(s, b.id) - worth(s, a.id));
const locked = (s, i) => TILES[i].type === 'lot' && hasSet(s, i) && groupOf(i).some((j) => s.own[j].lv > 0);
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

const log = (s, m) => { s.log.push(m); if (s.log.length > 60) s.log.shift(); };
// Conta em texto o que aconteceu: vai pro histórico e pra linha discreta no alto da tela.
const say = (s, m, k = 'info') => { log(s, m); s.ev.push({ t: 'say', x: m, k }); };
// Todo dinheiro passa por aqui. a paga, b recebe; null é o banco, e i é a casa envolvida (pra animação das moedas).
const give = (s, a, b, v, i) => { if (!v) return; if (a) a.cash -= v; if (b) b.cash += v; s.ev.push({ t: 'pay', a: a ? a.id : null, b: b ? b.id : null, v, i }); };
const stat = (p, k, v = 1) => { (p.st ||= {})[k] = (p.st[k] || 0) + v; };
// fechou o monopólio agora?
const checkSet = (s, p, i) => { if (hasSet(s, i) && s.own[i].o === p.id) { s.ev.push({ t: 'set', p: p.id, i }); say(s, `${p.name} fechou o monopólio de ${TILES[i].type === 'lot' ? TILES[i].short : groupOf(i).map((j) => TILES[j].name).join(' + ')}!`, 'good'); } };
const alive = (s) => s.players.filter((p) => !p.out);
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const settle = (s) => { s.step = s.again && !current(s).stuck ? 'roll' : 'end'; };

function pay(s, p, amt, to, why, i) {
  const can = p.cash >= amt, q = to ? byId(s, to) : null;
  say(s, can ? `${p.name} pagou ${amt} ${why}.` : `${p.name} deve ${amt} ${why} e só tem ${p.cash}.`, 'bad');
  if (i !== undefined && TILES[i].cena) s.ev.push({ t: 'scene', p: p.id, i });
  if (!can) { s.debt = { amt, to: to || null, i }; s.step = 'debt'; s.ev.push({ t: 'debt', p: p.id }); return; }
  give(s, p, q, amt, i); if (q) { stat(p, 'paid', amt); stat(q, 'got', amt); } else if (i !== undefined) stat(p, 'tax', amt);
}
function collect(s, p, amt) { for (const q of alive(s)) if (q !== p) give(s, q, p, Math.min(q.cash, amt)); }
function move(s, p, n) {
  const from = p.pos, raw = from + n;
  p.pos = ((raw % N) + N) % N;
  s.ev.push({ t: 'move', p: p.id, from, n });
  if (raw >= N) { s.ev.push({ t: 'lap', p: p.id }); stat(p, 'laps'); say(s, `${p.name} passou na Feira e ganhou ${LAP_BONUS}.`, 'good'); give(s, null, p, LAP_BONUS, 0); }
}
const stick = (s, p) => { p.stuck = 1; say(s, `${p.name} atolou e ficou preso.`, 'bad'); s.ev.push({ t: 'mud', p: p.id }); settle(s); };
function toMud(s, p) {
  s.ev.push({ t: 'jump', p: p.id, to: MUD });
  p.pos = MUD; stick(s, p);
}

function land(s, p, rnd) {
  const i = p.pos, t = TILES[i], o = s.own[i];
  settle(s);
  s.ev.push({ t: 'land', i });
  if (t.type === 'lot' || t.type === 'est') {
    if (!o) s.step = 'buy';
    else if (o.o !== p.id) { if (o.pawn) say(s, `${t.name} tá penhorado: ${p.name} não paga nada.`); else pay(s, p, rentOf(s, i), o.o, `de aluguel em ${t.name} pra ${byId(s, o.o).name}`, i); }
  } else if (t.type === 'tax') pay(s, p, t.amount, null, `de imposto pro ${t.name}`, i);
  else if (t.type === 'rest') { s.ev.push({ t: 'rest', p: p.id }); say(s, `${p.name} descansou na rede e ganhou 60.`, 'good'); give(s, null, p, 60, i); }
  else if (t.type === 'ride') s.step = 'ride';
  else if (t.type === 'mud') stick(s, p);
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
    // letreiro curto que aparece na carta
    const big = c.cash ? `${c.cash > 0 ? '+' : '−'}${Math.abs(c.cash)}` : c.each ? `+${rich}` : c.repair ? (houses ? `−${houses * c.repair}` : '0') : c.mud ? 'ATOLOU' : c.move ? `${c.move > 0 ? '+' : '−'}${Math.abs(c.move)} casas` : TILES[dest].short || TILES[dest].name;
    say(s, `Matutage: ${c.x} ${fx}.`, good); s.ev.push({ t: 'card', p: p.id, big, small: c.mud ? 'direto pro barro' : c.repair ? `${houses} × ${c.repair}` : c.each ? `${c.each} de cada um` : dest >= 0 ? `até ${TILES[dest].name}` : c.cash > 0 ? 'entrou no bolso' : 'saiu do bolso', k: good });
    if (c.cash > 0) give(s, null, p, c.cash);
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
  s.ev.push({ t: 'win', p: id }); say(s, `${byId(s, id).name} é o novo dono de Assú!`, 'win');
}
const clock = (s, now, extra = 0) => { s.until = now + TURN_MS + extra; };
function next(s) {
  const left = alive(s), rich = (l) => l.slice().sort((a, b) => worth(s, b.id) - worth(s, a.id))[0].id;
  if (left.length === 1) return finish(s, left[0].id);
  if (s.players.some((p) => !p.bot) && left.every((p) => p.bot)) return finish(s, rich(left)); // só sobrou robô: acaba aqui
  do {
    s.turn = (s.turn + 1) % s.players.length;
    if (s.turn === 0) s.round++;
  } while (s.players[s.turn].out);
  if (s.max && s.round > s.max) {
    return finish(s, rich(left));
  }
  Object.assign(s, { step: 'roll', again: false, streak: 0, debt: null, trade: null });
  s.ev.push({ t: 'turn', p: current(s).id });
}
// Junta dinheiro sozinho pra quitar a dívida, mexendo primeiro no que faz menos falta:
// penhora terreno solto, depois vende casa construída, e só por último penhora dentro de monopólio.
function raiseCash(s, p) {
  while (s.debt && p.cash < s.debt.amt) {
    const l = ownedBy(s, p.id).sort((a, b) => TILES[a].price - TILES[b].price), can = (k, ok = () => true) => l.find((i) => options(s, p.id, i)[k] && ok(i));
    const loose = l.filter((i) => options(s, p.id, i).pawn && !hasSet(s, i)), enough = loose.find((i) => p.cash + pawnValue(i) >= s.debt.amt), a = enough ?? loose.at(-1), b = can('down'), c = can('pawn');
    if (a !== undefined) mortgage(s, p, a); else if (b !== undefined) { s.own[b].lv--; s.ev.push({ t: 'raze', i: b, lv: s.own[b].lv }); give(s, null, p, TILES[b].up / 2, b); } else if (c !== undefined) mortgage(s, p, c); else return false;
  }
  return true;
}
function mortgage(s, p, i) { s.own[i].pawn = true; s.ev.push({ t: 'pawn', i }); give(s, null, p, pawnValue(i), i); }
function clearDebt(s, p, text) {
  const { amt, to, i } = s.debt, q = to ? byId(s, to) : null; s.debt = null; give(s, p, q, amt, i); if (q) { stat(p, 'paid', amt); stat(q, 'got', amt); } else stat(p, 'tax', amt); say(s, text, 'info');
}
// O que o "quitar sozinho" vai mexer: { pawn: [casas], down: [casas] }. Devolve null se nem vendendo tudo dá. Confere numa cópia.
export function coverPlan(s, id) {
  const c = JSON.parse(JSON.stringify(s)); c.ev = []; if (!raiseCash(c, byId(c, id))) return null;
  return { pawn: c.ev.filter((e) => e.t === 'pawn').map((e) => e.i), down: c.ev.filter((e) => e.t === 'raze').map((e) => e.i) };
}
function bust(s, p, toId) {
  const to = toId && !byId(s, toId).out ? byId(s, toId) : null; give(s, p, to, p.cash);
  const lost = ownedBy(s, p.id); for (const i of lost) delete s.own[i]; // tudo volta pro banco, sem dono
  p.out = true; say(s, `${p.name} quebrou e saiu do jogo.${lost.length ? ' As propriedades dele voltaram pro banco.' : ''}`, 'bad'); s.ev.push({ t: 'bust', p: p.id });
}
// paga tudo de uma vez e depois as obras sobem em sequência
const build = (s, p, l) => { give(s, p, null, l.length * TILES[l[0]].up, l[0]); for (const i of l) { s.own[i].lv++; stat(p, 'built'); s.ev.push({ t: 'build', i, lv: s.own[i].lv }); } };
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
  } else if (a.t === 'bot') { // o dono da sala põe um robô na mesa
    if (uid !== s.host || s.players.length >= 6) return false; const n = [1, 2, 3, 4, 5].find((k) => !byId(s, `bot${k}`)), used = s.players.map((q) => q.tok), tok = [0, 1, 2, 3, 4, 5].filter((i) => !used.includes(i)).at(-1);
    s.players.push({ id: `bot${n}`, name: clean(a.name), tok, bot: true, cash: START_CASH, pos: 0, stuck: 0, out: false });
  } else if (a.t === 'tok') {
    if (!p || !TOKENS[a.i] || s.players.some((q) => q.tok === a.i)) return false;
    p.tok = a.i;
  } else if (a.t === 'max' && uid === s.host) s.max = [0, 15, 30].includes(a.n) ? a.n : 0;
  else if (a.t === 'leave' || (a.t === 'kick' && uid === s.host)) {
    const id = a.t === 'kick' ? a.id : uid;
    s.players = s.players.filter((q) => q.id !== id);
    if (s.host === id) s.host = (s.players.find((q) => !q.bot) || s.players[0] || {}).id || s.host;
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
    s.players = old.players.map((p) => ({ id: p.id, name: p.name, tok: p.tok, ...(p.bot && { bot: true }), cash: START_CASH, pos: 0, stuck: 0, out: false }));
    return true;
  }
  if (s.phase !== 'play') return false;
  const p = current(s);

  // Ações que não dependem de ser a tua vez
  if (a.t === 'accept' || a.t === 'decline') {
    const t = s.trade;
    if (!t || (a.t === 'accept' ? uid !== t.to : uid !== t.to && uid !== t.from)) return false;
    s.trade = null;
    if (a.t === 'decline') { say(s, uid === t.from ? `${byId(s, uid).name} desistiu da troca.` : `${byId(s, uid).name} recusou a troca.`); return true; }
    if (!validTrade(s, t)) { say(s, 'A troca caiu: alguma coisa mudou.'); return true; }
    const A = byId(s, t.from), B = byId(s, t.to);
    const list = (l, m) => [...l.map((i) => TILES[i].name), m ? `${m} em dinheiro` : ''].filter(Boolean).join(', ') || 'nada';
    s.ev.push({ t: 'trade', a: A.id, b: B.id, give: t.give, get: t.get }); say(s, `Troca fechada! ${A.name} deu ${list(t.give, t.pay)}. ${B.name} deu ${list(t.get, t.ask)}.`, 'good');
    t.give.forEach((i) => { s.own[i].o = B.id; }); t.get.forEach((i) => { s.own[i].o = A.id; }); give(s, A, B, t.pay); give(s, B, A, t.ask);
    for (const [p, l] of [[B, t.give], [A, t.get]]) for (const i of l.filter((x, n) => l.findIndex((y) => TILES[y].group === TILES[x].group) === n)) checkSet(s, p, i);
    return true;
  }
  // quem recebeu a proposta muda os valores e devolve
  if (a.t === 'counter') {
    if (!s.trade || uid !== s.trade.to) return false;
    const t = { from: uid, to: s.trade.from, give: a.give || [], get: a.get || [], pay: a.pay || 0, ask: a.ask || 0 };
    if (!validTrade(s, t)) return false;
    s.trade = t; say(s, `${me.name} mandou uma contraproposta pra ${byId(s, t.to).name}.`); return true;
  }
  if (a.t === 'leave' || a.t === 'kick') {
    const q = a.t === 'kick' ? byId(s, a.id) : me;
    if (!q || q.out) return false;
    const turn = q === p;
    bust(s, q, turn && s.debt ? s.debt.to : null);
    if (s.trade && [s.trade.from, s.trade.to].includes(q.id)) s.trade = null;
    if (s.debt?.to === q.id) s.debt.to = null;
    if (s.host === q.id) s.host = (alive(s).find((x) => !x.bot) || alive(s)[0]).id;
    if (turn || alive(s).length === 1) next(s);
    return true;
  }
  if (a.t === 'skip') {
    if (s.step === 'debt') bust(s, p, s.debt.to); else say(s, `A vez de ${p.name} foi pulada.`);
    next(s); return true;
  }

  if (a.t === 'timeout') {
    if (a.until !== s.until || now < s.until) return false;
    say(s, `Acabou o tempo de ${p.name}.`, 'bad');
    if (s.step === 'debt') { if (raiseCash(s, p)) clearDebt(s, p, `${p.name} pagou a dívida no aperto.`); else bust(s, p, s.debt.to); }
    next(s); return true;
  }

  if (uid !== p.id) return false;
  const i = a.i, can = options(s, uid, i);
  switch (a.t) {
    case 'roll': {
      if (s.step !== 'roll') return false;
      const d = [1 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 6)], sum = d[0] + d[1];
      s.dice = d; s.ev.push({ t: 'dice', d }); s.trade = null;
      say(s, `${p.name} tirou ${sum}${d[0] === d[1] ? ', dados iguais!' : '.'}`);
      if (p.stuck) {
        if (sum < 7 && p.stuck < 3) { p.stuck++; s.again = false; s.step = 'end'; say(s, `${p.name} continua atolado.`, 'bad'); s.ev.push({ t: 'mud', p: p.id, still: true }); return true; }
        p.stuck = 0; s.again = false; s.ev.push({ t: 'free', p: p.id }); say(s, `${p.name} desatolou!`, 'good');
      } else {
        s.again = d[0] === d[1] && s.streak < 2;
        if (s.again) s.streak++;
      }
      move(s, p, sum); land(s, p, rnd); return true;
    }
    case 'unstick':
      if (s.step !== 'roll' || !p.stuck || p.cash < MUD_FEE) return false;
      give(s, p, null, MUD_FEE, MUD); p.stuck = 0; s.ev.push({ t: 'free', p: p.id }); say(s, `${p.name} pagou ${MUD_FEE} no trator e desatolou.`); return true;
    case 'buy': {
      const t = TILES[p.pos];
      if (s.step !== 'buy' || p.cash < t.price) return false;
      say(s, `${p.name} comprou ${t.name} por ${t.price}.`, 'good'); give(s, p, null, t.price, p.pos); s.own[p.pos] = { o: p.id, lv: 0, pawn: false };
      s.ev.push({ t: 'buy', p: p.id, i: p.pos }); checkSet(s, p, p.pos);
      settle(s); return true;
    }
    case 'pass':
      if (s.step !== 'buy' && s.step !== 'ride') return false;
      settle(s); return true;
    case 'ride':
      if (s.step !== 'ride' || p.cash < RIDE_FEE || !TILES[i] || i === p.pos) return false;
      say(s, `${p.name} foi de mototáxi pra ${TILES[i].name}.`); give(s, p, null, RIDE_FEE, p.pos);
      move(s, p, (i - p.pos + N) % N); s.ev.findLast((e) => e.t === 'move').ride = true; land(s, p, rnd); return true;
    case 'up': if (!can.up) return false;
      say(s, `${p.name} construiu em ${TILES[i].name}.`, 'good'); build(s, p, [i]); return true;
    // sobe um andar em cada terreno do bairro, enquanto der
    case 'upall': {
      if (!TILES[i]?.group) return false; const l = groupOf(i).filter((j) => options(s, uid, j).up).slice(0, Math.floor(p.cash / TILES[i].up)); if (!l.length) return false;
      say(s, `${p.name} construiu ${l.length > 1 ? `em ${l.length} terrenos ` : ''}no ${TILES[i].short}.`, 'good'); build(s, p, l); return true;
    }
    case 'down': if (!can.down) return false;
      s.own[i].lv--; s.ev.push({ t: 'raze', i, lv: s.own[i].lv }); say(s, `${p.name} vendeu uma construção em ${TILES[i].name}.`); give(s, null, p, TILES[i].up / 2, i); return true;
    case 'pawn': if (!can.pawn) return false;
      say(s, `${p.name} penhorou ${TILES[i].name}.`); mortgage(s, p, i); return true;
    case 'sell': {
      if (!can.sell) return false;
      const v = sellValue(s, i); delete s.own[i]; s.ev.push({ t: 'sell', i }); say(s, `${p.name} vendeu ${TILES[i].name} pro banco por ${v}.`); give(s, null, p, v, i); return true;
    }
    case 'redeem': if (!can.redeem) return false;
      say(s, `${p.name} resgatou ${TILES[i].name}.`, 'good'); give(s, p, null, redeemCost(i), i); s.own[i].pawn = false; s.ev.push({ t: 'redeem', i }); return true;
    case 'settle': {
      if (s.step !== 'debt' || p.cash < s.debt.amt) return false;
      clearDebt(s, p, `${p.name} quitou a dívida.`); settle(s); return true;
    }
    // vende e penhora o necessário e já paga
    case 'autopay': {
      if (s.step !== 'debt' || !coverPlan(s, uid)) return false;
      raiseCash(s, p); clearDebt(s, p, `${p.name} se virou e quitou a dívida.`); settle(s); return true;
    }
    case 'bust': if (s.step !== 'debt') return false;
      bust(s, p, s.debt.to); next(s); return true;
    case 'offer': {
      const t = { from: uid, to: a.to, give: a.give || [], get: a.get || [], pay: a.pay || 0, ask: a.ask || 0 };
      if (!validTrade(s, t)) return false;
      s.trade = t; say(s, `${p.name} propôs uma troca pra ${byId(s, a.to).name}.`); return true;
    }
    case 'end': if (s.step !== 'end') return false;
      next(s); return true;
    default: return false;
  }
}

// Quanto tempo a tela leva pra mostrar cada coisa. Esse tempo não sai dos 90 segundos do jogador.
const SHOW = { dice: 3000, land: 400, card: 2700, scene: 4600, buy: 500, set: 700, trade: 1100, mud: 700, bust: 1300, build: 250, turn: 400, debt: 500 };
const showTime = (ev) => ev.reduce((t, e, i) => t + (e.t === 'move' ? (Math.abs(e.n) > 12 ? 600 + Math.abs(e.n) * 40 : Math.abs(e.n) * 260) : e.t === 'pay' ? (ev[i - 1]?.t === 'pay' ? 0 : 800) : SHOW[e.t] || 0), 0);
export function act(prev, uid, a, rnd = Math.random, now = Date.now()) {
  const s = JSON.parse(JSON.stringify(prev));
  s.ev = [];
  const { turn, round, phase } = s;
  if (step(s, uid, a, rnd, now) === false) return null;
  // O relógio volta pra 90s na vez nova e depois de cada lance de dados (com folga pra animação).
  if (s.phase === 'play' && (phase !== 'play' || s.turn !== turn || s.round !== round)) clock(s, now, 1200 + showTime(s.ev));
  else if (s.phase === 'play') {
    // o tempo das animações não sai dos 90 segundos do jogador
    const show = showTime(s.ev);
    if (a.t === 'roll' || a.t === 'ride') clock(s, now, show); else if (show) s.until = Math.min(now + TURN_MS, s.until + show);
  }
  s.seq++;
  return s;
}
export const colorOf = (p) => COLORS[p.tok];
