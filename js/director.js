// O diretor: pega a lista do que aconteceu numa jogada e transforma em animação, som e texto, na ordem certa.
import { TILES } from './data.js';
import { byId, current, groupOf } from './engine.js';
import { G, isMe, skinOf, tokOf, colorOf } from './state.js';
import { sfx } from './sound.js';
import * as hud from './hud.js';

const STEP = 225; // velocidade do boneco: milissegundos por casa
const copy = (o) => JSON.parse(JSON.stringify(o));
const gap = (ms) => G.view.wait(ms);
const mood = (id, name, ms) => G.view.mood(id, name, ms);

// Mostra na mesa exatamente o que está no estado, sem animar.
export function snap(instant = false) {
  const s = G.s; G.shown = Object.fromEntries(s.players.map((p) => [p.id, { pos: p.pos, cash: p.cash, out: p.out, stuck: p.stuck }])); G.own = copy(s.own);
  G.turn = s.phase === 'play' ? current(s).id : s.winner; owners(instant); people(); pieces(instant);
}
const owners = (instant) => G.view.sync(G.own, tokOf, instant);
export const people = () => G.view.sit(G.s.players.map((p) => ({ id: p.id, tok: p.tok, name: p.name, out: G.shown[p.id]?.out ?? p.out, skin: skinOf(p) })));
export const pieces = (instant) => G.view.layout(G.s.players.map((p) => ({ id: p.id, tok: p.tok, skin: skinOf(p), pos: G.shown[p.id].pos, out: G.shown[p.id].out, stuck: G.shown[p.id].stuck })), G.turn, instant);
const others = (id, f) => G.s.players.forEach((p) => { if (p.id !== id && !G.shown[p.id].out) f(p.id); });

// dinheiro: sai de um lado, voa em moedas e só entra no outro quando chega
async function money(e) {
  const from = G.shown[e.a], to = G.shown[e.b], tile = e.i === undefined ? null : { tile: e.i }; let n = 0;
  if (e.a && e.b && tile) G.view.nudge(e.i);
  if (from) { from.cash -= e.v; hud.cash(e.a, -e.v); if (e.v >= 90) mood(e.a, 'sad', 1000); }
  await G.view.pay(e.a ? { id: e.a } : tile, e.b ? { id: e.b } : tile, e.v, () => sfx.coin(n++));
  if (to) { to.cash += e.v; hud.cash(e.b, e.v); mood(e.b, 'happy', 650); }
}

const DO = {
  say: (e, next) => { if (next?.t !== 'scene' && e.k !== 'win') hud.feed(e.x, e.k); },

  async dice(e) {
    const id = G.turn; sfx.rattle(false); hud.stopWait();
    await G.view.throwDice(id, e.d, sfx.tock); hud.sum(e.d); if (e.d[0] === e.d[1]) mood(id, 'hop', 500); await gap(360);
  },
  async move(e) {
    const color = colorOf(e.p), dest = (e.from + e.n + 80) % 40, n = Math.abs(e.n), me = G.shown[e.p]; me.stuck = 0;
    G.view.glow.only([dest], color); G.view.follow(e.p); let k0 = 0;
    if (e.ride || n > 12) { if (e.ride) sfx.motor(); else sfx.leap(); await G.view.glide(e.p, e.from, e.n); }
    else await G.view.walk(e.p, e.from, e.n, STEP, (k, i) => { if (k === k0) return; k0 = k; me.pos = i; sfx.step(k); if (k < n) G.view.ripple(i, color); });
    me.pos = dest; G.view.glow.only([]);
  },
  async land(e) { sfx.land(); G.view.ripple(e.i, '#ffffff'); pieces(); await gap(180); },
  lap: (e) => { sfx.lap(); G.view.burst(0, 16, '#ffd34d'); mood(e.p, 'hop', 500); },
  rest: (e) => { G.view.burst(20, 10, '#bfe8ff'); mood(e.p, 'happy', 800); },
  async jump(e) { sfx.leap(); G.view.follow(e.p); await G.view.leap(e.p, e.to); G.shown[e.p].pos = e.to; },
  async mud(e) { G.shown[e.p].stuck = 1; sfx.mud(); G.view.mud(e.p); mood(e.p, 'sad', 1300); await gap(560); },
  async free(e) { G.shown[e.p].stuck = 0; sfx.free(); await G.view.unmud(e.p); },
  async card(e) { sfx.flip(); gap(430).then(() => (e.k === 'bad' ? sfx.bad() : e.k === 'good' ? sfx.good() : sfx.tick())); await G.view.drawCard(e.big, e.small, e.k, 1350); },
  // uma das seis cenas especiais
  async scene(e) {
    const p = byId(G.s, e.p), text = TILES[e.i].cena, you = isMe(e.p);
    hud.feed(text.replace('{n}', you ? (text.startsWith('{n}') ? 'Tu' : 'tu') : p.name), 'cena'); hud.cinema(true); others(e.p, (id) => mood(id, 'laugh', 4200));
    await G.view.show(TILES[e.i].icon, e.p, (n) => sfx[n]?.()); hud.cinema(false);
  },
  async debt(e) { sfx.debt(); mood(e.p, 'sad', 1600); await gap(350); },

  async buy(e) {
    const color = colorOf(e.p); G.own[e.i] = { o: e.p, lv: 0, pawn: false }; owners(); sfx.buy(); G.view.ripple(e.i, color); G.view.burst(e.i, 14, color); mood(e.p, 'happy', 700); G.view.deed(e.i, e.p); await gap(300);
  },
  // fechou o monopólio: uma onda passa pelo bairro todo
  async set(e) {
    const color = colorOf(e.p), l = groupOf(e.i); sfx.set(); mood(e.p, 'happy', 1500); G.view.glow.only(l, color, 1);
    for (const i of l) { G.view.ripple(i, '#ffffff'); G.view.burst(i, 16, '#ffd34d'); await gap(170); } await gap(420); G.view.glow.only([]);
  },
  async build(e) { G.own[e.i].lv = e.lv; owners(); await gap(210); },
  async raze(e) { G.own[e.i].lv = e.lv; owners(); sfx.undo(); await gap(140); },
  async pawn(e) { G.own[e.i].pawn = true; owners(); sfx.undo(); await gap(120); },
  async redeem(e) { G.own[e.i].pawn = false; owners(); sfx.good(); G.view.ripple(e.i, '#ffffff'); await gap(120); },
  async sell(e) { delete G.own[e.i]; owners(); sfx.undo(); await gap(140); },
  async trade(e) {
    sfx.deal(); mood(e.a, 'hop', 600); mood(e.b, 'hop', 600); const go = [...e.give.map((i) => [i, e.b]), ...e.get.map((i) => [i, e.a])];
    await Promise.all(go.map(async ([i, id], n) => { await gap(n * 90); await G.view.deed(i, id); G.own[i].o = id; owners(); G.view.ripple(i, colorOf(id)); }));
  },
  async bust(e) {
    sfx.bust(); for (const i in G.own) if (G.own[i].o === e.p) { delete G.own[i]; G.view.ripple(+i, '#ffffff'); } owners();
    await Promise.all([G.view.topple(e.p), G.view.leave(e.p)]); G.shown[e.p].out = true; pieces(); people();
  },
  async turn(e) { G.turn = e.p; pieces(); G.view.follow(e.p); mood(e.p, 'hop', 500); hud.newTurn(); if (isMe(e.p)) sfx.turn(); else sfx.pass(); await gap(240); },
  async win(e) { G.turn = e.p; sfx.win(); G.view.away(); G.view.party(e.p); mood(e.p, 'happy', 9000); others(e.p, (id) => mood(id, 'clap', 5000)); await gap(1100); },
};

export async function play(s, before) {
  if (!G.shown[s.players[0].id]) return snap();
  G.view.glow.only([]); const ev = s.ev;
  // muita conta de uma vez (vendeu e penhorou várias coisas): passa mais depressa
  if (ev.filter((e) => e.t === 'pay').length > 4) G.view.clock.rate = Math.max(G.view.clock.rate, 2);
  for (let k = 0; k < ev.length; k++) {
    if (G.s !== s) return; // saiu da partida no meio da animação
    if (ev[k].t === 'pay') { const all = []; while (ev[k]?.t === 'pay') all.push(money(ev[k++])); k--; await Promise.all(all); } else await DO[ev[k].t]?.(ev[k], ev[k + 1]);
  }
}
// Começo de partida: as peças caem na Feira, uma por uma.
export async function intro() {
  snap(true); G.view.hidePieces(); hud.draw(); const l = G.s.players; l.forEach((p, n) => gap(300 + n * 170).then(() => { G.view.drop(p.id); mood(p.id, 'hop', 500); gap(330).then(() => sfx.step(n * 2)); })); await gap(700 + l.length * 170);
  hud.newTurn(); if (isMe(current(G.s).id)) sfx.turn();
}
export const cheer = () => { const w = G.s.winner; if (w) { G.view.party(w); mood(w, 'happy', 3000); } };
