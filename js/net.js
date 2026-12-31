// Duas formas de jogar: online (Firebase) ou todos no mesmo aparelho.
import { act, newRoom } from './engine.js';
import { firebaseConfig } from './config.js';
import { TURN_MS } from './data.js';
import { store } from './state.js';

export const hasFirebase = Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL);
const V = '10.12.2', CDN = `https://www.gstatic.com/firebasejs/${V}`;
let fb;

async function connect() {
  if (fb) return fb;
  const [{ initializeApp }, A, D] = await Promise.all([
    import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-database.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const { user } = await A.signInAnonymously(A.getAuth(app));
  fb = { D, db: D.getDatabase(app), uid: user.uid };
  return fb;
}

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('');

export async function openOnline({ code, name, onState, onPresence, onLink, onSkins }) {
  const { D, db, uid } = await connect();
  const creating = !code;
  code = creating ? newCode() : code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('O código tem 6 letras ou números.');
  const at = (p) => D.ref(db, `rooms/${code}/${p}`);

  if (creating) await D.set(at('state'), JSON.stringify(act(newRoom(uid), uid, { t: 'join', name })));
  else {
    const raw = (await D.get(at('state'))).val();
    if (!raw) throw new Error('Não achei essa sala. Confere o código?');
    if (JSON.parse(raw).v !== 5) throw new Error('Essa sala é da versão antiga. Crie outra.');
    const s = JSON.parse(raw), inside = s.players.some((p) => p.id === uid);
    if (!inside && s.phase !== 'lobby') throw new Error('Essa partida já começou.');
    if (!inside && s.players.length >= 6) throw new Error('A sala já está cheia (6 jogadores).');
  }

  let offset = 0; const now = () => Date.now() + offset; // relógio do servidor, igual pra todos
  // A transação garante que duas jogadas ao mesmo tempo não se atropelem.
  // as: só vale pra robô. Gente de verdade joga sempre por si.
  const send = async (a, as) => {
    const r = await D.runTransaction(at('state'), (raw) => {
      if (raw === null) return raw;
      const s = JSON.parse(raw), who = as && s.players.find((p) => p.id === as)?.bot ? as : uid, nextState = act(s, who, a, Math.random, now());
      return nextState ? JSON.stringify(nextState) : undefined;
    }, { applyLocally: false });
    return r.committed;
  };

  const offs = [
    D.onValue(D.ref(db, '.info/serverTimeOffset'), (v) => { offset = Number(v.val()) || 0; }),
    D.onValue(at('state'), (v) => { if (v.val()) onState(JSON.parse(v.val())); }),
    D.onValue(at('skins'), (v) => onSkins(v.val() || {})),
    D.onValue(at('on'), (v) => onPresence(v.val() || {})),
    D.onValue(D.ref(db, '.info/connected'), async (v) => {
      onLink(v.val() === true);
      if (v.val() !== true) return;
      await D.onDisconnect(at(`on/${uid}`)).remove();
      D.set(at(`on/${uid}`), true);
    }),
  ];
  if (!creating) {
    const s = JSON.parse((await D.get(at('state'))).val());
    if (s.phase === 'lobby') await send({ t: 'join', name });
  }
  return { code, uid, now, send, setSkin: (id, url) => D.set(at(`skins/${uid}`), url), close() { offs.forEach((f) => f()); D.remove(at(`on/${uid}`)); } };
}

// A partida no mesmo aparelho fica guardada: dá pra fechar a página e continuar depois.
const KEEP = 'ib-partida';
export function savedLocal() { try { const d = JSON.parse(store.get(KEEP)); return d.s.v === 5 && d.s.phase === 'play' ? d : null; } catch { return null; } }
export function openLocal({ onState, onSkins, saved, robots }) {
  const skins = saved?.skins || {}; let s = newRoom('L1');
  const keep = () => { if (s.phase === 'play') store.set(KEEP, JSON.stringify({ s: { ...s, ev: [] }, skins })); else if (s.phase === 'over') store.set(KEEP, ''); };
  const push = (n) => { if (!n) return false; s = n; keep(); onState(s); return true; };
  if (saved) { onSkins({ ...skins }); push({ ...saved.s, ev: [], until: Date.now() + TURN_MS }); } else if (robots) push(robots.reduce((x, name) => act(x, 'L1', { t: 'bot', name }), act(s, 'L1', { t: 'join', name: store.get('ib-nome') || 'Tu' })));
  else push(act(act(s, 'L1', { t: 'join', name: 'Jogador 1' }), 'L2', { t: 'join', name: 'Jogador 2' }));
  return { local: true, setSkin: async (id, url) => { if (url) skins[id] = url; else delete skins[id]; keep(); onSkins({ ...skins }); }, now: () => Date.now(), send: async (a, as) => push(act(s, as, a)), close() {} };
}
