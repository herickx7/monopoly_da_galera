// Robôs jogam centenas de partidas pra conferir as regras. Rode com: npm test
import assert from 'node:assert/strict';
import { TILES } from '../js/data.js';
import { act, newRoom, current, ownedBy, options, tradable, groupOf, byId, coverPlan } from '../js/engine.js';

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
const seen = new Set(); let quebras = 0;

function play(seed, n, max) {
  const r = rng(seed);
  let s = newRoom('p0'), moves = 0, T = 1000;
  const go = (id, a) => { const x = act(s, id, a, r, T); if (x) {
    // quem quebra devolve tudo pro banco: ninguém herda propriedade
    for (const p of s.players) if (!p.out && x.players.find((q) => q.id === p.id)?.out) { quebras++; for (const i of ownedBy(s, p.id)) assert(!x.own[i], 'propriedade de falido mudou de dono'); }
    // as moedas que a tela mostra têm que fechar com o caixa de cada um
    if (s.phase === 'play' && a.t !== 'again') for (const p of s.players) { const q = x.players.find((k) => k.id === p.id); if (q) assert.equal(x.ev.reduce((c, e) => (e.t === 'pay' ? c + (e.b === p.id ? e.v : 0) - (e.a === p.id ? e.v : 0) : c), p.cash), q.cash, `caixa não bate em ${a.t}`); }
    s = x; seen.add(a.t); check(); } return !!x; };
  const check = () => {
    for (const p of s.players) assert(Number.isInteger(p.cash) && p.cash >= 0, `caixa inválido: ${p.cash}`);
    for (const i in s.own) {
      const o = s.own[i];
      assert(!byId(s, o.o).out, 'dono fora do jogo');
      if (o.lv) assert(!o.pawn && groupOf(+i).every((j) => s.own[j]?.o === o.o && Math.abs(s.own[j].lv - o.lv) < 2), 'casa sem o bairro completo');
    }
    if (s.phase === 'play') assert(!current(s).out, 'vez de quem já saiu');
  };
  for (let i = 0; i < n; i++) go(`p${i}`, { t: 'join', name: `P${i}` });
  go('p0', { t: 'max', n: max }); go('p0', { t: 'start' });
  while (s.phase === 'play' && moves++ < 20000) {
    T += 1000;
    if (r() < 0.004) { assert(!go('p0', { t: 'timeout', until: s.until }), 'tempo acabou antes da hora'); const u = s.until; T = u + 1; assert(go('p0', { t: 'timeout', until: u })); assert(!go('p0', { t: 'timeout', until: u }), 'tempo contado duas vezes'); continue; }
    const p = current(s), id = p.id, mine = ownedBy(s, id);
    assert.equal(act(s, s.players.find((q) => q.id !== id).id, { t: 'roll' }, r), null, 'jogou fora da vez');
    if (s.step === 'buy') { if (!go(id, { t: 'buy' })) go(id, { t: 'pass' }); }
    else if (s.step === 'ride') { const free = TILES.findIndex((t, i) => t.price && !s.own[i]); if (free < 0 || !go(id, { t: 'ride', i: free })) go(id, { t: 'pass' }); }
    else if (s.step === 'debt') {
      if (go(id, { t: 'settle' })) continue;
      if (r() < 0.5) { const can = !!coverPlan(s, id), before = byId(s, id).cash; assert.equal(go(id, { t: 'autopay' }), can, 'quitar automático discordou'); if (can) { assert(before >= 0); continue; } }
      const i = mine.find((j) => options(s, id, j).down), j = mine.find((x) => options(s, id, x).pawn);
      if (i !== undefined) go(id, { t: 'down', i }); else if (j !== undefined) go(id, { t: r() < 0.7 ? 'pawn' : 'sell', i: j }); else go(id, { t: 'bust' });
    } else {
      if (s.step === 'end') {
        const want = mine.flatMap((i) => groupOf(i)).find((j) => s.own[j] && s.own[j].o !== id && tradable(s, s.own[j].o).includes(j));
        if (want !== undefined && r() < 0.3) {
          const give = tradable(s, id).filter((i) => TILES[i].group !== TILES[want].group).slice(0, 1);
          if (go(id, { t: 'offer', to: s.own[want].o, give, get: [want], pay: Math.min(p.cash, 50), ask: 0 })) {
            const { to, from, give: g, get: q, pay } = s.trade;
            // às vezes quem recebeu devolve com outro valor, e aí quem responde é quem tinha proposto
            if (r() < 0.25 && go(to, { t: 'counter', give: q, get: g, pay: 0, ask: Math.min(byId(s, from).cash, pay + 20) })) assert(s.trade.from === to && s.trade.to === from);
            go(s.trade.to, { t: r() < 0.6 ? 'accept' : 'decline' });
          }
        }
        for (const i of ownedBy(s, id)) { if (current(s).cash > TILES[i].price + 200) go(id, { t: 'redeem', i }); if (TILES[i].up && current(s).cash > TILES[i].up + 200) go(id, { t: r() < 0.5 ? 'up' : 'upall', i }); }
        if (r() < 0.002) go(id, { t: 'leave' }); else if (r() < 0.002) go(id, { t: 'skip' }); else go(id, { t: 'end' });
      } else { if (p.stuck && r() < 0.5) go(id, { t: 'unstick' }); go(id, { t: 'roll' }); }
    }
  }
  if (s.phase === 'over') { assert(byId(s, s.winner)); const w = s.round; assert(go(s.players[0].id, { t: 'again' })); assert.equal(s.phase, 'lobby'); return w; }
  return null;
}

assert.equal(TILES.length, 40);
const names = (n) => groupOf(TILES.findIndex((t) => t.name === n)).map((i) => TILES[i].name).sort().join();
assert.equal(names('Bambam'), 'Bambam,Vaneide'); assert.equal(names('Chafariz'), 'Chafariz,Educandário,Josivan Solar');
for (const n of [2, 3, 4, 6]) {
  const r = Array.from({ length: 300 }, (_, i) => play(i * 97 + n, n, 0));
  const done = r.filter((x) => x !== null).sort((a, b) => a - b);
  console.log(`${n} jogadores: ${done.length}/300 terminaram, mediana de ${done[done.length >> 1]} rodadas`);
  assert(done.length > 285, 'partidas demais sem fim');
}
for (let i = 0; i < 100; i++) assert(play(i, 4, 15) !== null, 'o limite de rodadas não encerrou a partida');
for (const t of ['buy', 'pass', 'ride', 'settle', 'down', 'pawn', 'sell', 'autopay', 'upall', 'counter', 'timeout', 'redeem', 'bust', 'up', 'accept', 'decline', 'unstick', 'leave', 'skip']) assert(seen.has(t), `ação nunca testada: ${t}`);
console.log(`Regras ok. ${quebras} falências conferidas.`);
