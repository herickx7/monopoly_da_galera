// Robôs jogando entre si: toda jogada tem que ser válida, e a partida tem que acabar.
import assert from 'node:assert/strict';
import { act, newRoom, current, byId } from '../js/engine.js';
import { think, ROBOTS } from '../js/robot.js';

const seedy = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (const n of [2, 3, 4, 6]) {
  const rounds = [], moves = {}; let sets = 0, over = 0;
  for (let g = 0; g < 150; g++) {
    const r = seedy(g * 97 + n); let s = act(newRoom('eu'), 'eu', { t: 'join', name: 'eu' }, r, 0);
    for (let k = 0; k < n; k++) if (s.players.length < 6) s = act(s, 'eu', { t: 'bot', name: ROBOTS[k] || 'Robô' }, r, 0);
    if (s.players.length > n) s = act(s, 'eu', { t: 'leave' }, r, 0); // só robôs na mesa
    s = act(s, s.host, { t: 'start' }, r, 0); assert(s, 'não começou');
    for (let k = 0; k < 9000 && s.phase === 'play' && s.round < 250; k++) {
      const id = s.trade ? s.trade.to : current(s).id, a = think(s, id), x = act(s, id, a, r, k * 1000); assert(x, `jogada inválida ${JSON.stringify(a)} em ${s.step}, caixa ${byId(s, id).cash}`);
      moves[a.t] = (moves[a.t] || 0) + 1; sets += x.ev.filter((e) => e.t === 'set').length; s = x;
    }
    if (s.phase === 'over') over++; rounds.push(s.round);
  }
  rounds.sort((a, b) => a - b); console.log(`${n} robôs: ${over}/150 acabaram, mediana de ${rounds[75]} rodadas, ${(sets / 150).toFixed(1)} monopólios por partida`, moves); assert(over > 135, 'partida que não acaba');
}
console.log('Robôs ok.');
