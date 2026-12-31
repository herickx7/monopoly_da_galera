// A gaveta do lado (no celular, sobe de baixo). Tudo que antes abria janela mora aqui, e o tabuleiro continua à vista.
import { TILES, COLORS, ICONS, LEVELS, MAX_LV, EST_RENT, LAP_BONUS, START_CASH, MUD_FEE, RIDE_FEE } from './data.js';
import { byId, ownedBy, options, tradable, groupOf, hasSet, rentAt, rentOf, redeemCost, sellValue, pawnValue, worth, coverPlan, ranking } from './engine.js';
import { G, $, esc, store, actor, alone, me, myTurn, offline, boss, colorOf } from './state.js';
import { IC, face, nameOf, listOf, monopolyName, layout, bestBuild } from './hud.js';
import { muted } from './sound.js';

let v = null; // painel aberto: { kind, ...detalhes }
export const opened = () => v?.kind || '';
const btn = (a, label, c = 'alt', extra = '') => `<button class="btn ${c}" data-a="${a}" ${extra}>${label}</button>`;
const price = (l) => l.reduce((a, i) => a + TILES[i].price, 0);
const chip = (i, extra = '') => `<span class="pc" style="--c:${TILES[i].color}" ${extra}>${nameOf(i)}</span>`;
const homes = (lv) => (lv === MAX_LV ? '<i class="m"></i>' : '<i class="h"></i>'.repeat(lv));
// monopólios que alguém fecha se ganhar "gain" e perder "lose"
const closes = (id, gain, lose = []) => [...new Set(gain.map((i) => TILES[i].group))].map((g) => gain.find((i) => TILES[i].group === g)).filter((i) => !hasSet(G.s, i) || G.s.own[i].o !== id).filter((i) => groupOf(i).every((j) => gain.includes(j) || (G.s.own[j]?.o === id && !lose.includes(j))));

/* ---------- partes repetidas ---------- */
// o que dá pra fazer com uma casa tua agora
function actions(i) {
  const s = G.s, id = actor(), o = s.own[i], t = TILES[i], can = !G.busy && o?.o === id ? options(s, id, i) : {}, d = `data-i="${i}"`;
  return (can.up ? btn('up', `Construir ${LEVELS[o.lv + 1].toLowerCase()} <b>−${t.up}</b>`, 'ok', d) : '') + (can.redeem ? btn('redeem', `Resgatar <b>−${redeemCost(i)}</b>`, 'ok', d) : '') + (can.down ? btn('down', `Vender uma construção <b>+${t.up / 2}</b>`, 'alt', d) : '') + (can.pawn ? btn('pawn', `Penhorar <b>+${pawnValue(i)}</b>`, 'alt', d) : '') + (can.sell ? btn('sell', `Vender pro banco <b>+${sellValue(s, i)}</b>`, 'alt', d) : '');
}
function why(i) {
  const s = G.s, id = actor(), o = s.own[i], t = TILES[i]; if (t.type !== 'lot' || o?.o !== id || o.lv === MAX_LV) return ''; const miss = groupOf(i).filter((j) => s.own[j]?.o !== id);
  if (miss.length) return `Pra construir falta ${listOf(miss.map(nameOf))}.`; if (!myTurn()) return 'Tu constrói na tua vez.'; if (options(s, id, i).up) return ''; if (groupOf(i).some((j) => s.own[j].pawn)) return 'Resgate o que tá penhorado no bairro pra construir.'; if (byId(s, id).cash < t.up) return `Construir custa ${t.up}.`; return 'Suba por igual: construa antes nos outros terrenos do bairro.';
}
function lots(id, edit) {
  const s = G.s, l = ownedBy(s, id); return [...new Set(l.map((i) => TILES[i].group))].sort((a, b) => price(l.filter((i) => TILES[i].group === b)) - price(l.filter((i) => TILES[i].group === a))).map((g) => {
    const own = l.filter((i) => TILES[i].group === g), t = TILES[own[0]], all = groupOf(own[0]), full = own.length === all.length, up = edit && !G.busy && full && t.type === 'lot' ? all.filter((i) => options(s, id, i).up) : [], n = Math.min(up.length, Math.floor(byId(s, id).cash / t.up));
    return `<section class="grp" style="--c:${t.color}"><h3>${t.type === 'lot' ? t.short : 'Estabelecimentos'}<span>${full ? 'Monopólio' : `${own.length} de ${all.length}`}</span></h3>${n > 1 ? `<button class="all" data-a="upall" data-i="${own[0]}">${IC.up} Construir em ${n === all.length ? 'todos' : n} <b>−${n * t.up}</b></button>` : ''}${own.map((i) => {
      const o = s.own[i], open = edit && v.i === i; return `<button class="prop ${open ? 'on' : ''} ${o.pawn ? 'pawn' : ''}" data-a="${edit ? 'row' : 'tile'}" data-i="${i}" aria-expanded="${open}"><span>${nameOf(i)}</span><span class="lv">${homes(o.lv)}</span><em>${o.pawn ? 'penhorado' : t.type === 'est' ? `dados × ${EST_RENT[g][own.length - 1]}` : rentAt(i, o.lv, full)}</em></button>${open ? `<div class="do">${actions(i) || ''}${why(i) ? `<p class="note">${why(i)}</p>` : ''}</div>` : ''}`;
    }).join('')}</section>`;
  }).join('');
}
const sum = (list, cash) => `${list.map((i) => chip(i)).join('')}${cash ? `<span class="pc cashy">${cash} em dinheiro</span>` : ''}${!list.length && !cash ? '<span class="note">nada</span>' : ''}`;

/* ---------- sugestões de troca: o que fecha monopólio ---------- */
function ideas(from, to) {
  const s = G.s, A = tradable(s, from), B = tradable(s, to), need = (id, stock) => [...new Set(stock.map((i) => TILES[i].group))].map((g) => { const all = groupOf(stock.find((i) => TILES[i].group === g)), miss = all.filter((i) => s.own[i]?.o !== id); return miss.length < all.length && miss.every((i) => stock.includes(i)) ? miss : null; }).filter(Boolean);
  const mine = need(from, B), his = need(to, A), cash = byId(s, from).cash, l = [], round = (x) => Math.round(x / 10) * 10;
  for (const a of mine) { const b = his.find((x) => TILES[x[0]].group !== TILES[a[0]].group); if (b) { const d = round(price(a) - price(b)); l.push({ t: `Os dois fecham: tu com ${monopolyName(a[0])}, ${esc(byId(s, to).name)} com ${monopolyName(b[0])}`, give: b, get: a, pay: Math.min(cash, Math.max(0, d)), ask: Math.min(byId(s, to).cash, Math.max(0, -d)) }); } const p = Math.min(cash, round(price(a) * 1.7)); if (p >= price(a) * 0.9) l.push({ t: `Fechar ${monopolyName(a[0])} pagando ${p}`, give: [], get: a, pay: p, ask: 0 }); }
  return l.slice(0, 3);
}
const money = (side, val, max) => `<label class="cashline"><span>Dinheiro</span><b>${val}</b><button type="button" class="pm" data-a="cash" data-side="${side}" data-n="-10" aria-label="Menos 10">−</button><input type="range" min="0" max="${Math.floor(max / 10) * 10}" step="10" value="${val}" data-cash="${side}" aria-label="Dinheiro"><button type="button" class="pm" data-a="cash" data-side="${side}" data-n="10" aria-label="Mais 10">+</button></label>`;

/* ---------- os painéis ---------- */
const VIEWS = {
  mine() {
    const s = G.s, id = actor(), p = byId(s, id), debt = s.debt && myTurn() ? s.debt.amt - p.cash : 0, b = myTurn() && !G.busy ? bestBuild(id) : null;
    return { title: alone() ? 'Tuas propriedades' : `Propriedades de ${esc(p.name)}`, sub: `Caixa <b>${p.cash}</b> · patrimônio <b>${worth(s, id)}</b>`, body: `${debt > 0 ? `<div class="warn">Faltam <b>${debt}</b> pra quitar a dívida.${coverPlan(s, id) ? btn('autopay', 'Vender só o necessário e pagar', 'ok') : ''}</div>` : s.debt && myTurn() ? `<div class="warn good">Já dá pra quitar.${btn('settle', `Pagar ${s.debt.amt}`, 'ok')}</div>` : ''}${lots(id, myTurn()) || '<p class="note">Nada ainda. Compre onde cair.</p>'}${b || !ownedBy(s, id).length ? '' : '<p class="note">Penhorou? Dá pra resgatar depois. Vendeu? Volta pro banco e qualquer um compra.</p>'}`, foot: myTurn() && !s.trade && s.players.filter((x) => !x.out).length > 1 ? btn('trade', `${IC.trade} Propor troca`) : '' };
  },
  who() {
    const s = G.s, p = byId(s, v.id); if (!p) return null; if (p.id === actor() && !p.out) { v = { kind: 'mine' }; return VIEWS.mine(); }
    return { title: esc(p.name), mug: face(p), sub: p.out ? 'Quebrou' : `Caixa <b>${p.cash}</b> · patrimônio <b>${worth(s, p.id)}</b>${offline(p) ? ' · sem conexão' : ''}`, body: lots(p.id, false) || '<p class="note">Não tem nenhuma propriedade.</p>', foot: `${myTurn() && !p.out && !s.trade ? btn('trade', `${IC.trade} Propor troca`, 'alt', `data-id="${esc(p.id)}"`) : ''}${offline(p) && boss() && s.phase === 'play' ? btn('kick', 'Tirar da partida', 'bad', `data-id="${esc(p.id)}"`) : ''}` };
  },
  deed() {
    const s = G.s, i = v.i, t = TILES[i], o = s.own[i], row = (a, b, on) => `<tr class="${on ? 'on' : ''}"><td>${a}</td><td>${b}</td></tr>`; let h = `<div class="card" style="--c:${t.color || (t.type === 'tax' ? '#39405a' : t.type === 'card' ? '#5a2a8c' : '#e09a1f')}">${t.foto ? `<img src="${esc(t.foto)}" alt="">` : ICONS[t.icon]}<p>${t.tag}</p></div>`;
    if (t.price) {
      const set = o && hasSet(s, i), n = o ? groupOf(i).filter((j) => s.own[j]?.o === o.o).length : 0;
      h += `<table>${o ? '' : row('Preço', t.price)}${t.type === 'lot' ? row('Aluguel', t.rent, o && !set) + row('Com o bairro completo', rentAt(i, 0, true), set && !o.lv) + [1, 2, 3, 4].map((l) => row(`Com ${LEVELS[l].toLowerCase()}`, rentAt(i, l), o?.lv === l)).join('') + row('Cada construção', t.up) : EST_RENT[t.group].map((x, k) => row(k + 1 === EST_RENT[t.group].length ? 'Com o monopólio' : `Com ${k + 1} de ${EST_RENT[t.group].length}`, `dados × ${x}`, n === k + 1)).join('')}</table>`;
      const g = groupOf(i); h += `<p class="note">${t.type === 'lot' ? 'O bairro' : 'O monopólio'}: ${g.map((j) => `${nameOf(j)}${s.own[j] ? ` (${esc(byId(s, s.own[j].o).name)})` : ''}`).join(', ')}.</p>`;
    }
    const mine = o && o.o === actor(), acts = mine && s.phase === 'play' && myTurn() ? actions(i) : '';
    return { title: t.name, sub: o ? `${mine && alone() ? 'É tua' : `De <b>${esc(byId(s, o.o).name)}</b>`}${o.pawn ? ', penhorada' : ` · aluguel agora <b>${t.type === 'est' ? `dados × ${rentOf(s, i) / (s.dice[0] + s.dice[1])}` : rentOf(s, i)}</b>`}` : t.price ? 'Sem dono' : '', body: h + (acts ? `<div class="do">${acts}</div>` : '') + (mine && why(i) ? `<p class="note">${why(i)}</p>` : ''), foot: o && !mine && myTurn() && !s.trade && tradable(s, o.o).includes(i) ? btn('trade', `${IC.trade} Fazer proposta por ela`, 'alt', `data-id="${esc(o.o)}" data-get="${i}"`) : '' };
  },
  trade() {
    const s = G.s, id = v.from, others = s.players.filter((p) => !p.out && p.id !== id); if (!v.counter && (!myTurn() || s.phase !== 'play' || s.trade)) return null; if (v.counter && s.trade?.to !== id) return null; const p = byId(s, id); let q = byId(s, v.to); if (!q || q.out) { q = others[0]; v.to = q.id; }
    const A = tradable(s, id), B = tradable(s, q.id); v.give = v.give.filter((i) => A.includes(i)); v.get = v.get.filter((i) => B.includes(i)); v.pay = Math.min(v.pay, p.cash); v.ask = Math.min(v.ask, q.cash);
    const pick = (l, on, side) => l.sort((a, b) => TILES[a].price - TILES[b].price || a - b).map((i) => `<button class="pc" style="--c:${TILES[i].color}" data-a="pick" data-side="${side}" data-i="${i}" aria-pressed="${on.includes(i)}">${nameOf(i)}</button>`).join('') || '<span class="note">Sem propriedade pra trocar.</span>', tips = v.counter ? [] : ideas(id, q.id);
    const a = closes(id, v.get, v.give), b = closes(q.id, v.give, v.get), va = price(v.give) + v.pay, vb = price(v.get) + v.ask, any = v.give.length + v.get.length > 0;
    return { title: v.counter ? 'Contraproposta' : 'Propor troca', sub: 'Toque aqui ou direto nas casas do tabuleiro.', body: `${v.counter ? '' : `<div class="faces">${others.map((x) => `<button data-a="with" data-id="${esc(x.id)}" aria-pressed="${x === q}" style="--c:${COLORS[x.tok]}">${face(x)}<span>${esc(x.name)}</span></button>`).join('')}</div>`}${tips.map((x, n) => `<button class="idea" data-a="idea" data-n="${n}">${x.t}</button>`).join('')}
      <h3>Tu dá</h3><div class="chips">${pick(A, v.give, 'give')}</div>${money('pay', v.pay, p.cash)}<h3>${esc(q.name)} dá</h3><div class="chips">${pick(B, v.get, 'get')}</div>${money('ask', v.ask, q.cash)}
      <p class="note bal">${any ? `Tu dá <b>${va}</b> em valor e recebe <b>${vb}</b>.` : 'Escolha pelo menos uma propriedade.'}${a.length ? ` <b class="yes">Tu fecha ${listOf(a.map(monopolyName))}!</b>` : ''}${b.length ? ` <b class="no">Ele fecha ${listOf(b.map(monopolyName))}.</b>` : ''}</p>`, foot: btn(v.counter ? 'sendcounter' : 'sendoffer', v.counter ? 'Mandar contraproposta' : 'Mandar proposta', 'ok', any ? '' : 'disabled') };
  },
  menu: () => ({ title: 'Menu', body: `${G.net.local ? '' : opt('share', 'Mandar convite', `Sala ${G.net.code}`)}${opt('log', 'Histórico da partida')}${opt('rules', 'Como se joga')}${opt('turn', 'Girar o tabuleiro')}${opt('flat', 'Ver de cima', '', G.view.flat)}${opt('mute', 'Som', 'tecla M', !muted())}${opt('fast', 'Animação rápida', '', store.get('ib-fast') === '1')}${opt('autopass', 'Passar a vez sozinho', 'quando não tiver nada pra construir', store.get('ib-auto') === '1')}${opt('fps', 'Mostrar quadros por segundo', '', store.get('ib-fps') === '1')}${document.fullscreenEnabled ? opt('full', 'Tela cheia', 'tecla F', !!document.fullscreenElement) : ''}${opt('askquit', 'Sair da partida')}` }),
  log: () => ({ title: 'Histórico', body: `<div class="log">${G.s.log.slice().reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>` }),
  confirm: () => ({ title: v.text, body: `<p class="note">${v.note || ''}</p>`, foot: `${btn(v.a, v.label, 'bad')}${btn('close', 'Voltar')}` }),
  result() {
    const s = G.s; if (s.phase !== 'over') return null; const l = ranking(s), st = (p, k) => p.st?.[k] || 0, best = (k) => l.reduce((a, p) => (st(p, k) > st(a, k) ? p : a), l[0]);
    const facts = [['got', 'Quem mais cobrou aluguel'], ['paid', 'Quem mais pagou aluguel'], ['built', 'Quem mais construiu'], ['tax', 'Quem mais sofreu com imposto'], ['laps', 'Quem mais passou na Feira']].map(([k, t]) => [t, best(k), st(best(k), k)]).filter((x) => x[2]);
    return { title: `${esc(byId(s, s.winner).name)} é o dono de Assú!`, sub: `Partida de ${s.round} ${s.round === 1 ? 'rodada' : 'rodadas'}`, body: `<ol class="rank">${l.map((p, n) => `<li style="--c:${COLORS[p.tok]}"><b>${n + 1}</b>${face(p)}<span>${esc(p.name)}</span><em>${p.out ? 'quebrou' : worth(s, p.id)}</em></li>`).join('')}</ol><table>${facts.map(([t, p, n]) => `<tr><td>${t}</td><td>${esc(p.name)} <small>${n}</small></td></tr>`).join('')}</table>`, foot: btn('again', 'Jogar de novo', 'ok') + btn('quitover', 'Sair') };
  },
  rules: () => ({ title: 'Como se joga', body: `<ul class="rules">
    <li>Cada um começa com ${START_CASH}. Jogue os dados, ande e compre onde parar.</li><li>Parou no que é dos outros? Paga aluguel. Passou na Feira? Ganha ${LAP_BONUS}.</li>
    <li>Cada bairro tem uma cor e 2 ou 3 terrenos. Comprou todos? O aluguel dobra e tu já pode construir: até 3 casas e depois um sobrado em cada um, sempre por igual.</li>
    <li>Estabelecimentos formam dois monopólios: <b>Bambam + Vaneide</b> e <b>Josivan Solar + Educandário + Chafariz</b>. O aluguel é o valor dos dados vezes um número que cresce com quantos tu tem.</li>
    <li>Na tua vez tu pode construir, vender, penhorar e propor troca. Quem recebe a proposta aceita, recusa ou devolve com outro valor.</li>
    <li>Tu tem 90 segundos pra jogar os dados e mais 90 pra agir. Acabou o tempo, a vez passa.</li><li>Dados iguais dão direito a jogar de novo, até duas vezes seguidas.</li>
    <li>No Atoleiro, tire 7 ou mais, ou pague ${MUD_FEE} no trator. Na terceira tentativa tu sai de qualquer jeito.</li><li>O Mototáxi leva pra qualquer casa por ${RIDE_FEE}.</li>
    <li>Ficou devendo? O botão Quitar vende só o necessário. Se nem assim der, tu quebra e tuas propriedades voltam pro banco. O último de pé vence.</li><li>Falta gente? O dono da sala pode pôr robôs na mesa, até no online.</li>
    <li>Toque no tabuleiro pra ver de perto e, de perto, toque numa casa pra ver os detalhes. Arrastar espia os lados.</li></ul><h3>Atalhos</h3><table class="keys"><tr><td>Espaço</td><td>joga os dados, passa a vez, acelera a animação</td></tr><tr><td>C / X</td><td>compra / deixa passar</td></tr><tr><td>P / T</td><td>propriedades / troca</td></tr><tr><td>Z / F / M</td><td>zoom / tela cheia / som</td></tr><tr><td>Esc</td><td>fecha a gaveta</td></tr></table>` }),
};
function opt(a, label, small = '', on = null) { return `<button class="opt" data-a="${a}"><span>${label}${small ? `<small class="${small.startsWith('tecla') ? 'kb' : ''}">${small}</small>` : ''}</span>${on === null ? '' : `<i class="sw ${on ? 'on' : ''}"></i>`}</button>`; }

/* ---------- abre, fecha e redesenha ---------- */
let seen = '';
export function refresh() {
  const d = $('#drawer'); if (!d || !v) return; const f = VIEWS[v.kind](); if (!f) return close();
  const html = `<header>${f.mug || ''}<div><h2>${f.title}</h2>${f.sub ? `<p>${f.sub}</p>` : ''}</div><button class="x" data-a="close" aria-label="Fechar">${IC.pass}</button></header><div class="body">${f.body}</div>${f.foot ? `<footer>${f.foot}</footer>` : ''}`;
  if (html !== seen) { const y = $('.body', d)?.scrollTop || 0, same = d.dataset.kind === v.kind; seen = html; d.innerHTML = html; d.dataset.kind = v.kind; if (same) $('.body', d).scrollTop = y; }
  if (!d.classList.contains('on')) d.classList.add('on'); layout(); marks();
}
export function open(kind, o = {}) { v = { kind, ...o }; refresh(); }
export function close() { if (!v) return; v = null; seen = ''; const d = $('#drawer'); if (d) { d.classList.remove('on'); d.dataset.kind = ''; layout(); } marks(); }
export const toggle = (kind, o) => (v?.kind === kind ? close() : open(kind, o));
export const row = (i) => { if (!v) return; v.i = v.i === i ? null : i; refresh(); $('.prop.on + .do')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

// casas acesas no tabuleiro, conforme o que está aberto
export let marks = () => {}; export const setMarks = (f) => { marks = f; };
export function lit() {
  if (!v) return null; if (v.kind === 'deed') return [TILES[v.i].group ? groupOf(v.i) : [v.i], TILES[v.i].price ? '#ffffff' : '#ffd34d']; if (v.kind === 'trade') return [[...v.give, ...v.get], '#ffe14d']; if (v.kind === 'who' && byId(G.s, v.id)) return [ownedBy(G.s, v.id), colorOf(v.id)]; if (v.kind === 'mine') return [v.i != null ? [v.i] : ownedBy(G.s, actor()), v.i != null ? '#ffffff' : colorOf(actor())]; return null;
}

/* ---------- troca ---------- */
export function trade(id, get) { const from = actor(), s = G.s; open('trade', { from, to: id || s.players.find((p) => !p.out && p.id !== from).id, give: [], get: get === undefined ? [] : [get], pay: get === undefined ? 0 : Math.min(byId(s, from).cash, Math.round((TILES[get].price * 1.3) / 10) * 10), ask: 0 }); }
export function counter() { const t = G.s.trade; open('trade', { counter: true, from: t.to, to: t.from, give: [...t.get], get: [...t.give], pay: t.ask, ask: t.pay }); }
export const swapWith = (id) => { v.to = id; v.get = []; v.ask = 0; refresh(); };
export const useIdea = (n) => { const x = ideas(v.from, v.to)[n]; if (x) Object.assign(v, { give: x.give, get: x.get, pay: x.pay, ask: x.ask }); refresh(); };
export function pick(i, side) { const o = G.s.own[i]; side ||= o?.o === v.from ? 'give' : o?.o === v.to ? 'get' : ''; if (!side || !tradable(G.s, side === 'give' ? v.from : v.to).includes(i)) return false; const l = v[side]; v[side] = l.includes(i) ? l.filter((x) => x !== i) : [...l, i]; refresh(); return true; }
export function setCash(side, n, soft) { const max = Math.floor(byId(G.s, side === 'pay' ? v.from : v.to).cash / 10) * 10; v[side] = Math.min(max, Math.max(0, n)); if (soft) { const l = $(`[data-cash=${side}]`).closest('.cashline'); $('b', l).textContent = v[side]; } else refresh(); }
export const cashOf = (side) => v[side];
export const proposal = () => ({ to: v.to, give: v.give, get: v.get, pay: v.pay, ask: v.ask });

/* ---------- proposta recebida: uma faixa em cima dos botões, sem travar nada ---------- */
let traySeen = '';
export function offer() {
  const el = $('#offer'); if (!el) return; const s = G.s, t = !G.busy && s.phase === 'play' && s.trade && s.trade.to === me() && !byId(s, s.trade.to).bot && opened() !== 'trade' ? s.trade : null; el.classList.toggle('on', !!t); if (!t) { traySeen = ''; return false; }
  const a = byId(s, t.from), b = byId(s, t.to), win = closes(b.id, t.give, t.get), lose = closes(a.id, t.get, t.give);
  const html = `<p>${face(a)}<span><b>${esc(a.name)}</b> propõe uma troca${alone() ? '' : ` pra <b>${esc(b.name)}</b>`}</span></p><div class="two"><div><small>Tu recebe</small>${sum(t.give, t.pay)}</div><div><small>Tu dá</small>${sum(t.get, t.ask)}</div></div>${win.length || lose.length ? `<p class="note">${win.length ? `<b class="yes">Tu fecha ${listOf(win.map(monopolyName))}!</b> ` : ''}${lose.length ? `<b class="no">Ele fecha ${listOf(lose.map(monopolyName))}.</b>` : ''}</p>` : ''}<div class="row">${btn('accept', 'Fechar negócio', 'ok')}${btn('counter', 'Mudar valores')}${btn('decline', 'Recusar')}</div>`;
  if (html === traySeen) return false; traySeen = html; el.innerHTML = html; return true;
}
