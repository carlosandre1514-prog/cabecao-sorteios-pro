// Firebase do Cabeção Arenas: o MESMO projeto do Cabeção Sorteios Pro (mesma conta e mesmo login).
// Fica em window.fb; quando está pronto, dispara o evento "fb-pronto".
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
    sendPasswordResetEmail, signOut, GoogleAuthProvider, signInWithPopup, signInAnonymously, deleteUser,
    EmailAuthProvider, reauthenticateWithCredential, updatePassword, getAuth as getAuthDe
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import {
    getDatabase, ref, get, set, update, remove, onValue, query, orderByKey, startAt, endAt, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js';

// Páginas públicas (<html data-fb="publico">) usam um app com nome próprio: o login anônimo
// de quem pede reserva não se mistura com o login do dono da arena no mesmo navegador.
const publico = document.documentElement.dataset.fb === 'publico';
const app = initializeApp({
    apiKey: 'AIzaSyCt4kqF8LcHkR7bn3gvF-1ZcpjVW3FH8YA',
    authDomain: 'studio-7737408264-35a36.firebaseapp.com',
    databaseURL: 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com',
    projectId: 'studio-7737408264-35a36',
    storageBucket: 'studio-7737408264-35a36.firebasestorage.app',
    messagingSenderId: '35330544724',
    appId: '1:35330544724:web:d9e200c94f376a86ae09c1'
}, publico ? 'publico' : undefined);
const auth = getAuth(app);
// segundo app só para o administrador criar o login de um dono de arena sem sair da própria conta
let appCriador = null;
const criarAcesso = async (email, senha) => {
    appCriador = appCriador || initializeApp(app.options, 'criador');
    const a = getAuthDe(appCriador);
    try { const c = await createUserWithEmailAndPassword(a, email, senha); return c.user.uid; } finally { try { await signOut(a); } catch (e) { /* ok */ } }
};
const db = getDatabase(app);
const r = (caminho) => ref(db, caminho);

window.fb = {
    auth, db,
    entrar: (e, s) => signInWithEmailAndPassword(auth, e, s),
    criarConta: (e, s) => createUserWithEmailAndPassword(auth, e, s),
    esqueci: (e) => sendPasswordResetEmail(auth, e),
    sair: () => signOut(auth),
    google: () => signInWithPopup(auth, new GoogleAuthProvider()),
    aoMudarLogin: (cb) => onAuthStateChanged(auth, cb),
    criarAcesso,
    // troca de senha: confirma a senha de agora e grava a nova (o e-mail não muda nunca)
    trocarSenha: async (atual, nova) => { const u = auth.currentUser; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, atual)); return updatePassword(u, nova); },
    excluirConta: () => deleteUser(auth.currentUser),
    // login anônimo (invisível) para quem pede reserva sem conta: as regras exigem login
    // e limitam a 1 pedido a cada 20 s por aparelho (contra spam)
    anonimo: () => new Promise((pronto, erro) => {
        const parar = onAuthStateChanged(auth, (u) => {
            if (u) { parar(); pronto(u); } else signInAnonymously(auth).catch((e) => { parar(); erro(e); });
        });
    }),
    agora: () => serverTimestamp(),
    mudarVarios: (v) => update(ref(db), v),
    ler: (c) => get(r(c)).then((s) => (s.exists() ? s.val() : null)),
    gravar: (c, v) => set(r(c), v),
    mudar: (c, v) => update(r(c), v),
    apagar: (c) => remove(r(c)),
    ouvir: (c, cb) => onValue(r(c), (s) => cb(s.exists() ? s.val() : null), () => cb(null)),
    // filhos com chave entre "de" e "ate" (datas AAAA-MM-DD)
    lerEntre: (c, de, ate) => get(query(r(c), orderByKey(), startAt(de), endAt(ate))).then((s) => (s.exists() ? s.val() : {}))
};
window.dispatchEvent(new Event('fb-pronto'));
