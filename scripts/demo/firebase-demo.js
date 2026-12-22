// Firebase de mentira para a demonstração e para os testes de tela: tudo fica na memória do navegador
// (e no localStorage, para passar de uma página para outra). Nada sai do aparelho.
// Exporta o mesmo que firebase-app, firebase-auth e firebase-database usam no projeto.
import { sementes } from './dados.js';

const CHAVE = 'cabecao_demo_v4';
let DB = null;
const agora = () => Date.now();
try { const s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (s && s.dia === new Date().toDateString()) DB = s.db; } catch (e) { /* ok */ }
if (!DB) DB = sementes();
let tSalvar = 0;
const salvar = () => { clearTimeout(tSalvar); tSalvar = setTimeout(() => { try { localStorage.setItem(CHAVE, JSON.stringify({ dia: new Date().toDateString(), db: DB })); } catch (e) { /* cheio */ } }, 60); };
salvar();
window.demoZerar = () => { try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } };

const partes = (p) => String(p || '').split('/').filter(Boolean);
const GRATIS = new URLSearchParams(location.search).get('gratis') === '1';   // o app de quem não é Pro
const ler = (p) => (GRATIS && /^\/?planos\/u1/.test(p) ? null : partes(p).reduce((a, k) => (a == null ? undefined : a[k]), DB));
const copia = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
function gravar(p, v) {
    const ks = partes(p); if (!ks.length) { DB = v || {}; return; }
    let o = DB; for (const k of ks.slice(0, -1)) { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    const u = ks[ks.length - 1];
    if (v && v.__soma) v = (Number(o[u]) || 0) + v.__soma;
    if (v == null) delete o[u]; else o[u] = copia(v);
}
const ouvintes = new Set();
function avisar(ps) {
    salvar();
    ouvintes.forEach((o) => { if (ps.some((p) => { const a = partes(p).join('/'), b = o.p; return a === b || a.startsWith(b + '/') || b.startsWith(a + '/') || !a || !b; })) setTimeout(() => ouvintes.has(o) && o.f(foto(ler(o.p))), 0); });
}
const foto = (v) => { const c = copia(v); return { exists: () => c !== null && c !== undefined, val: () => c, key: null }; };

// app + auth
export const initializeApp = (o, nome) => ({ options: o, nome });
const pagina = () => {
    const p = location.pathname;
    if (/\/admin\//.test(p)) return ['admin', { uid: 'admin1', email: 'admin@exemplo.com' }];
    if (/arenas\/painel/.test(p)) return ['dono', { uid: 'dono1', email: 'arena@exemplo.com' }];
    if (/arenas\//.test(p)) return ['cliente', { uid: 'cliente1', email: 'rafa@exemplo.com', displayName: 'Rafael Lima' }];
    if (/(presenca|ao-vivo)/.test(p)) return ['publico', null];
    return ['racha', { uid: 'u1', email: 'carlos@exemplo.com', displayName: 'Carlos' }];
};
const [area, padrao] = pagina();
const chLogin = 'demo_login_' + area;
let usuario = null;
try { usuario = localStorage.getItem(chLogin) === 'nao' ? null : padrao; } catch (e) { usuario = padrao; }
if (new URLSearchParams(location.search).get('login') === '1') usuario = null;
if (usuario) Object.assign(usuario, { isAnonymous: false, metadata: { lastSignInTime: new Date().toUTCString() } });
const auths = new Set();
const auth = { get currentUser() { return usuario; } };
const trocar = (u) => { usuario = u; if (u && !u.isAnonymous) Object.assign(u, { isAnonymous: false, metadata: { lastSignInTime: new Date().toUTCString() } }); try { localStorage.setItem(chLogin, u ? 'sim' : 'nao'); } catch (e) { /* ok */ } auths.forEach((f) => setTimeout(() => f(usuario), 10)); return { user: usuario }; };
export const getAuth = (app) => (app && app.nome === 'criador' ? { criador: true } : auth);
export function onAuthStateChanged(a, f) { auths.add(f); setTimeout(() => f(usuario), 20); return () => auths.delete(f); }
const espera = (ms = 350) => new Promise((r) => setTimeout(r, ms));
export async function signInWithEmailAndPassword() { await espera(); return trocar(Object.assign({}, padrao)); }
export async function createUserWithEmailAndPassword(a) { await espera(); if (a && a.criador) return { user: { uid: 'dono' + Math.random().toString(36).slice(2, 7) } }; return trocar(Object.assign({}, padrao)); }
export async function signInWithPopup() { await espera(); return trocar(Object.assign({}, padrao)); }
export async function signInAnonymously() { if (!usuario) usuario = { uid: 'anon' + Math.random().toString(36).slice(2, 8), isAnonymous: true }; auths.forEach((f) => setTimeout(() => f(usuario), 10)); return { user: usuario }; }
export async function signOut(a) { if (a && a.criador) return; trocar(null); }
export const sendPasswordResetEmail = async () => {}, updatePassword = async () => {}, sendEmailVerification = async () => {}, deleteUser = async () => { trocar(null); }, reauthenticateWithCredential = async () => {};
export class GoogleAuthProvider { static credential() { return {}; } } export class EmailAuthProvider { static credential() { return {}; } }

// banco
export const getDatabase = () => ({});
export const ref = (d, p) => partes(p).join('/');
export const serverTimestamp = () => agora();
export const increment = (n) => ({ __soma: n });
export const push = (p, v) => { const id = 'k' + agora().toString(36) + Math.random().toString(36).slice(2, 5); if (v !== undefined) { gravar(p + '/' + id, v); avisar([p]); } return Object.assign(new String(p + '/' + id), { key: id, toString: () => p + '/' + id }); };
export function onValue(p, f) {
    if (typeof p === 'object' && p.p) p = p.p;
    if (/^\.info/.test(p)) { setTimeout(() => f(foto(p.includes('connected') ? true : 0)), 0); return () => {}; }
    const o = { p: String(p), f }; ouvintes.add(o); setTimeout(() => ouvintes.has(o) && f(foto(ler(p))), 0); return () => ouvintes.delete(o);
}
export async function get(q) {
    if (q && typeof q === 'object' && q.p !== undefined) { const o = {}, v = ler(q.p) || {}; Object.keys(v).filter((k) => k >= q.de && k <= q.ate).forEach((k) => { o[k] = v[k]; }); return foto(Object.keys(o).length ? o : null); }
    return foto(ler(q));
}
export async function set(p, v) { p = String(p); gravar(p, v); avisar([p]); }
export async function update(p, v) { p = String(p || ''); const ps = Object.keys(v).map((k) => (p ? p + '/' : '') + k); ps.forEach((c, i) => gravar(c, Object.values(v)[i])); avisar(ps); }
export async function remove(p) { p = String(p); gravar(p, null); avisar([p]); }
export const orderByKey = () => ({}), startAt = (d) => ({ de: d }), endAt = (a) => ({ ate: a }), limitToLast = () => ({});
export const query = (p, ...x) => Object.assign({ p, de: '', ate: '\uffff' }, ...x);
