// O que todas as partes da interface compartilham.
import { COLORS } from './data.js';
import { byId, current } from './engine.js';
import { robotSkin } from './skin.js';

export const G = {
  s: null, net: null, view: null, // estado do jogo, conexão e mesa 3D
  busy: false, ready: false, linked: true, online: {}, skins: {}, thumbs: [],
  turn: null, // de quem é a vez na tela (durante a animação ainda pode ser o anterior)
  shown: {}, own: {}, // o que está na tela enquanto a animação roda: { id: { pos, cash, out, stuck } } e donos das casas
};
export const $ = (q, el = document) => el.querySelector(q);
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const store = {
  get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set: (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
};
export const tokOf = (id) => byId(G.s, id).tok;
export const colorOf = (id) => COLORS[tokOf(id)];
// Skin de cada um. Robô tem a dele, e quem não subiu nada fica sem (a mesa usa o vaqueiro).
export const skinOf = (p) => G.skins[p.id] || (p.bot ? robotSkin(p.tok, COLORS[p.tok]) : null);
const humans = () => G.s.players.filter((p) => !p.bot);
// Esta tela é de uma pessoa só? No online é, e jogando sozinho contra robôs também.
export const alone = () => !G.net.local || humans().length === 1;
// quem joga por esta tela: tu, ou, com várias pessoas no mesmo aparelho, quem está na vez
export const actor = () => (!G.net.local ? G.net.uid : alone() ? humans()[0].id : current(G.s).id);
// igual, mas quem recebeu proposta de troca passa na frente
export const me = () => (!G.net?.local ? G.net?.uid : G.s.phase !== 'play' ? G.s.host : !alone() && G.s.trade ? G.s.trade.to : actor());
export const myTurn = () => G.s?.phase === 'play' && !current(G.s).bot && current(G.s).id === actor();
export const isMe = (id) => alone() && id === actor();
export const offline = (p) => !G.net.local && !p.out && !p.bot && !G.online[p.id];
export const boss = () => !G.net.local && (G.s.host === G.net.uid || !G.online[G.s.host]); // quem pode tirar gente da mesa
