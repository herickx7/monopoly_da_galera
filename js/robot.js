// Cabeça dos robôs. Olha só o estado do jogo e devolve a jogada. Compra o que fecha bairro, constrói quando sobra dinheiro
// e só troca quando vale a pena. Não vê carta nem dado antes da hora.
import { TILES, RIDE_FEE, LAP_BONUS, MUD_FEE } from './data.js';
import { byId, current, ownedBy, groupOf, options, tradable, coverPlan, redeemCost, rentAt, hasSet } from './engine.js';

export const ROBOTS = ['Zé Pilha', 'Chica Chip', 'Seu Parafuso', 'Dona Placa', 'Tonho Bit'];
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), price = (i) => TILES[i].price;
const groups = [...new Set(TILES.map((t) => t.group).filter(Boolean))].map((g) => TILES.map((t, i) => i).filter((i) => TILES[i].group === g));
// quanto valem as propriedades de alguém: bairro quase fechado vale mais, bairro fechado vale muito mais
const estate = (own, id) => sum(groups, (g) => { const l = g.filter((i) => own[i]?.o === id), v = sum(l, price); return l.length ? v * (1 + (0.4 * (l.length - 1)) / (g.length - 1)) + (l.length === g.length ? v * 0.9 : 0) : 0; });
// maior aluguel que ele pode ter que pagar agora: é o que ele tenta deixar no bolso
const danger = (s, id) => Math.max(0, ...Object.keys(s.own).map(Number).filter((i) => s.own[i].o !== id && !s.own[i].pawn).map((i) => (TILES[i].type === 'lot' ? rentAt(i, s.own[i].lv, hasSet(s, i)) : 70)));
const reserve = (s, id) => Math.min(420, 70 + danger(s, id) * 0.55);

function after(s, t) { const own = { ...s.own }; for (const i of t.give) own[i] = { ...own[i], o: t.to }; for (const i of t.get) own[i] = { ...own[i], o: t.from }; return own; }
// o que cada lado ganha com a troca
function gains(s, t) { const own = after(s, t), d = (id, money) => estate(own, id) - estate(s.own, id) + money; return { from: d(t.from, t.ask - t.pay), to: d(t.to, t.pay - t.ask) }; }
export function judge(s, t) { const g = gains(s, t), me = byId(s, t.to); return g.to > 0 && g.to >= g.from * 0.5 && me.cash - t.ask >= Math.min(80, me.cash); }

// procura uma troca que feche um bairro dele
function idea(s, id) {
  const p = byId(s, id), mine = tradable(s, id), l = [];
  for (const o of s.players) {
    if (o.id === id || o.out) continue; const his = tradable(s, o.id);
    for (const g of groups) {
      const miss = g.filter((i) => s.own[i]?.o !== id); if (!miss.length || miss.length === g.length || !miss.every((i) => his.includes(i))) continue;
      const swaps = [[], ...groups.map((h) => h.filter((i) => s.own[i]?.o !== o.id)).filter((h) => h.length && h[0] !== undefined && TILES[h[0]].group !== TILES[g[0]].group && h.every((i) => mine.includes(i))), ...mine.filter((i) => !g.includes(i)).map((i) => [i])];
      for (const give of swaps) for (const pay of [0, 60, 120, 200, 300, 450, 650]) { const t = { from: id, to: o.id, give, get: miss, pay, ask: 0 }; if (p.cash - pay < reserve(s, id) * 0.6) break; const v = gains(s, t); if (v.from > 40 && v.to > 0 && v.to >= v.from * 0.5) { l.push([v.from, t]); break; } }
    }
  }
  return l.sort((a, b) => b[0] - a[0])[0]?.[1];
}
const asked = {}; // última rodada em que cada robô propôs troca, pra não ficar insistindo

export function think(s, id) {
  const p = byId(s, id), t = s.trade; if (t) return t.to === id ? { t: judge(s, t) ? 'accept' : 'decline' } : null;
  if (current(s).id !== id) return null; const i = p.pos, keep = reserve(s, id), own = ownedBy(s, id);
  if (s.step === 'roll') return p.stuck && p.cash > MUD_FEE + keep && s.round < 25 ? { t: 'unstick' } : { t: 'roll' };
  if (s.step === 'buy') { const g = groupOf(i), mine = g.filter((j) => s.own[j]?.o === id).length, rival = s.players.some((q) => q.id !== id && !q.out && g.filter((j) => s.own[j]?.o === q.id).length === g.length - 1); return p.cash >= price(i) && p.cash - price(i) >= (mine === g.length - 1 || rival ? 10 : mine ? keep * 0.4 : keep * 0.8) ? { t: 'buy' } : { t: 'pass' }; }
  if (s.step === 'ride') {
    if (p.cash < RIDE_FEE) return { t: 'pass' }; const cash = (j) => p.cash - RIDE_FEE + (j < i ? LAP_BONUS : 0);
    const want = TILES.map((x, j) => j).filter((j) => price(j) && !s.own[j] && j !== i && cash(j) - price(j) > 20).map((j) => [groupOf(j).filter((k) => s.own[k]?.o === id).length / groupOf(j).length + price(j) / 2000, j]).sort((a, b) => b[0] - a[0])[0]; return { t: 'ride', i: want ? want[1] : 0 };
  }
  if (s.step === 'debt') return p.cash >= s.debt.amt ? { t: 'settle' } : coverPlan(s, id) ? { t: 'autopay' } : { t: 'bust' };
  // fim da vez: resgata, constrói, tenta uma troca e passa
  const back = own.find((j) => options(s, id, j).redeem && p.cash - redeemCost(j) > keep + 120); if (back !== undefined) return { t: 'redeem', i: back };
  const site = own.filter((j) => options(s, id, j).up).map((j) => [(rentAt(j, s.own[j].lv + 1) - rentAt(j, s.own[j].lv, true)) / TILES[j].up, j]).sort((a, b) => b[0] - a[0]).find(([, j]) => { const low = Math.min(...groupOf(j).map((k) => s.own[k].lv)); return p.cash - groupOf(j).filter((k) => s.own[k].lv === low).length * TILES[j].up >= keep; }); if (site) return { t: 'upall', i: site[1] };
  if (s.round - (asked[id] ?? -9) >= 4 || s.round < (asked[id] ?? 0)) { const d = idea(s, id); if (d) { asked[id] = s.round; return { t: 'offer', to: d.to, give: d.give, get: d.get, pay: d.pay, ask: 0 }; } }
  return { t: 'end' };
}
