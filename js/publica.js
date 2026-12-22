// =====================================================================
// publica.js — base das páginas que abrem por link, sem conta
// (lista de presença e placar ao vivo): Firebase, contadores, convite e a cara do racha.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getDatabase, ref, onValue, get, set, update, increment } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

// App com nome próprio ("publico"): não mistura com o login de quem usa o app neste navegador.
const app = initializeApp({
    apiKey: "AIzaSyCt4kqF8LcHkR7bn3gvF-1ZcpjVW3FH8YA",
    authDomain: "studio-7737408264-35a36.firebaseapp.com",
    databaseURL: "https://studio-7737408264-35a36-default-rtdb.firebaseio.com",
    projectId: "studio-7737408264-35a36",
    storageBucket: "studio-7737408264-35a36.firebasestorage.app",
    messagingSenderId: "35330544724",
    appId: "1:35330544724:web:d9e200c94f376a86ae09c1"
}, 'publico');
export const db = getDatabase(app);
export { ref, onValue, get, set, update };

export const $ = id => document.getElementById(id);
export const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const lista = v => Object.values(v || {}).filter(Boolean);   // o Firebase devolve listas como array OU objeto
export const codigo = (new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Login anônimo, só quando a página precisa gravar: a resposta fica presa ao aparelho.
let logado = null;
export function entrarAnonimo() {
    if (!logado) logado = new Promise((pronto) => {
        const auth = getAuth(app);
        onAuthStateChanged(auth, (u) => { if (u) pronto(u); else signInAnonymously(auth).catch(() => pronto(null)); });
    });
    return logado;
}

// contador anônimo do dia + painel de métricas (a visita o painel já recebe como "abrir")
export function contar(ev, d) {
    if (window.Painel && !/_visita$/.test(ev)) Painel.ev(ev, d);
    return set(ref(db, 'metricas/' + Logica.diaISO() + '/' + ev), increment(1)).catch(() => {});
}

// convite do rodapé: configuracoes/divulgacao/link (ex.: Play Store); sem ele, a página de apresentação
export function ligarConvite(evento) {
    const a = $('cta-link');
    if (!a) return;
    get(ref(db, 'configuracoes/divulgacao/link')).then(s => {
        const u = String(s.exists() ? s.val() : '');
        if (/^https:\/\//i.test(u)) a.href = u;
    }).catch(() => {});
    a.addEventListener('click', (e) => {   // segura um instante para o contador chegar
        e.preventDefault();
        const destino = a.href, ir = () => { location.href = destino; };
        Promise.race([contar(evento), new Promise(r => setTimeout(r, 600))]).then(ir, ir);
    });
}

// nome, escudo e cor do racha
let visualAplicado = '';
export function aplicarVisual(v) {
    const chave = JSON.stringify(v || {});
    if (chave === visualAplicado) return;
    visualAplicado = chave;
    v = v || {};
    const raiz = document.documentElement, c = Logica.corRacha(v.cor);
    if (v.cor && v.cor !== 'verde') { raiz.style.setProperty('--racha-a', c.a); raiz.style.setProperty('--racha-b', c.b); raiz.setAttribute('data-racha', v.cor); }
    else raiz.removeAttribute('data-racha');
    const custom = /^data:image\/(png|jpe?g|webp);base64,/.test(v.escudo || '');
    $('escudo').src = custom ? v.escudo : 'img/marca.webp';
    $('escudo').classList.toggle('escudo', custom);
}

let tempoAviso = null;
export function avisar(msg, tipo) {
    let el = $('aviso');
    if (!el) { el = document.createElement('div'); el.id = 'aviso'; el.className = 'toasts'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    const t = document.createElement('div');
    t.className = 'toast' + (tipo === 'erro' ? ' erro' : '');
    t.textContent = msg;
    el.replaceChildren(t);
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(() => el.replaceChildren(), 5000);
}
export const vazio = (icone, titulo, texto) => `<div class="vazio">${UI.icone(icone)}<h3>${esc(titulo)}</h3><p>${esc(texto)}</p></div>`;
