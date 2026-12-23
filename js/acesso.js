// =====================================================================
// acesso.js — avisa o robô (checkout/worker.js, POST /acesso) que uma conta entrou no app.
//
// Quem anota é o robô: data, hora, IP e código da conta, guardados por 6 meses (Marco Civil da Internet,
// art. 15). Daqui não vai nenhum dado: só o login, para o robô saber qual é a conta.
// É obrigação legal, por isso não depende da opção "Enviar estatísticas de uso".
// Usado no app, no Cabeção Arenas e na administração. Sem internet ou sem robô, o app segue normal.
// =====================================================================
(function () {
    const CHAVE = 'cabecao_registro_acesso';
    const INTERVALO = 30 * 60 * 1000;   // um registro a cada 30 min por conta neste aparelho
    const ESPERA = 5 * 60 * 1000;       // deu errado: só tenta de novo depois de 5 min
    let conta = null, lerApi = null, tentou = 0, ultimo = {};
    try { ultimo = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { /* ok */ }

    async function anotar() {
        const u = conta, agora = Date.now();
        if (!u || u.isAnonymous || typeof u.getIdToken !== 'function') return;
        const passou = agora - ultimo.em;
        if (ultimo.uid === u.uid && passou >= 0 && passou < INTERVALO) return;
        if (agora - tentou < ESPERA) return;
        tentou = agora;
        try {
            const api = String(await lerApi() || '').trim();
            if (!/^https:\/\/.+\/checkout\/?$/.test(api)) return;
            const r = await fetch(api.replace(/\/checkout\/?$/, '/acesso'), { method: 'POST', headers: { Authorization: 'Bearer ' + await u.getIdToken() } });
            if (!r.ok) return;
            ultimo = { uid: u.uid, em: agora };
            try { localStorage.setItem(CHAVE, JSON.stringify(ultimo)); } catch (e) { /* ok */ }
        } catch (e) { /* sem internet: tenta na próxima */ }
    }
    function entrou(u) {
        if (u && (!conta || conta.uid !== u.uid)) tentou = 0;
        conta = u || null;
        anotar();
    }
    const CAMINHO = 'configuracoes/monetizacao/checkout_api';
    function ligar() {
        if (lerApi) return;
        if (window.fb) {
            lerApi = () => window.fb.ler(CAMINHO);
            window.fb.aoMudarLogin(entrou);
        } else if (window.firebaseAuth && window.firebaseFns) {
            const f = window.firebaseFns;
            lerApi = () => f.get(f.ref(window.firebaseDb, CAMINHO)).then((s) => (s.exists() ? s.val() : ''));
            f.onAuthStateChanged(window.firebaseAuth, entrou);
        }
    }
    ligar();
    window.addEventListener('firebase-ready', ligar);
    window.addEventListener('fb-pronto', ligar);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) anotar(); });
})();
