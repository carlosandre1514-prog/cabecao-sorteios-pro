// =====================================================================
// painel.js — manda eventos para o Painel Admin (Supabase, função ingest).
//
// Usado no app (index.html) e nas páginas públicas (presenca.html, ao-vivo.html).
// Os eventos vão para uma fila e saem em lotes (até 200) a cada 2 s, em segundo plano:
// se não tiver internet ou o painel recusar, o app segue normal e ninguém vê nada.
//
// O resto do app continua chamando Painel.ev('nome', {dados}). Aqui cada evento é TRADUZIDO para os tipos que o
// painel entende (transacao, assinatura, usuario, log) e os demais (abrir, ping, sorteio...) são descartados:
//   erro            -> log (erro)           instalar / checkout_aberto -> log (info)
//   cadastro/login  -> usuario              conta_excluida -> usuario inativo + log (aviso)
//   assinatura      -> transacao (receita) + assinatura
// Os contadores de uso (sorteios, listas...) continuam no metricas.js / Firebase.
//
// Usuário: o uid do Firebase. Antes do login, um id anônimo guardado no aparelho (trocado pelo uid assim
// que a pessoa entra). Nunca manda e-mail, senha, CPF, chave Pix ou dados de cartão.
// O Cabeção não tem servidor próprio, então a chave pk_ do painel fica aqui (é uma chave só de envio).
// Vendas de verdade vêm do robô de pagamento (checkout/worker.js e functions/), que confirma o pagamento.
// =====================================================================
(function () {
    const URL_PAINEL = 'https://cmnxouapbbwhpycnrkgz.supabase.co/rest/v1/rpc/ingest';
    const APIKEY = 'sb_publishable_0w8y2rvFoXrXiSt0R6Rp2g_Es4p1-mH';
    const CHAVE = 'pk_a3b775db7d985c5df785ba8522ca2eae76b5e4c271db2bcc';   // chave do projeto Cabeção Sorteios Pro no painel ('' = desligado)
    const ICONE = 'https://carlosandre1514-prog.github.io/cabecao-sorteios-pro/img/icon-512.png';
    const PROIBIDO = /mail|senha|password|cpf|cartao|card|token|pix/i;

    const ACEITOS = new Set(['erro', 'instalar', 'cadastro', 'login', 'perfil', 'conta_excluida', 'checkout_aberto', 'assinatura']);
    const PLANOS = ['mensal', 'trimestral', 'anual'];
    const dia = d => (d ? new Date(d) : new Date()).toISOString().slice(0, 10);
    const fila = [];
    let uid = '', nome = '', desligado = !CHAVE || /COLE_AQUI/.test(CHAVE), enviando = false, fora = false, erros = 0;
    // a pessoa desligou as estatísticas (Mais → Sua conta e seus dados)
    try { if (localStorage.getItem('cabecao_sem_estatisticas') === '1') desligado = true; } catch (e) { /* ok */ }

    const guardado = (k, v) => {
        try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* modo anônimo */ }
        return null;
    };
    let aparelho = guardado('painel_aparelho');
    if (!aparelho) { aparelho = 'anon_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); guardado('painel_aparelho', aparelho); }

    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const plataforma = /Android/i.test(ua) ? 'Android'
        : (/iPhone|iPad|iPod/i.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) ? 'iOS' : 'PC';

    // dados pequenos e sem nada pessoal
    function limpar(d) {
        const out = {};
        if (!d || typeof d !== 'object') return out;
        for (const [k, v] of Object.entries(d).slice(0, 20)) {
            if (PROIBIDO.test(k) || v === undefined || v === null) continue;
            out[k.slice(0, 30)] = typeof v === 'number' || typeof v === 'boolean' ? v : String(v).slice(0, k === 'mensagem' ? 1000 : 200);
        }
        return out;
    }

    // ev('tipo', {dados}) ou ev('tipo', {dados}, {usuario: 'uid de outra pessoa'})
    function ev(tipo, dados, extra) {
        if (desligado) return;
        tipo = String(tipo || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40);
        if (!ACEITOS.has(tipo)) return;                       // abrir, ping, sorteio...: o painel novo não usa
        if (fila.length >= 500) fila.shift();
        const e = { tipo, dados: limpar(dados), plataforma };
        if (extra && extra.usuario) e.usuario = String(extra.usuario).slice(0, 128);
        fila.push(e);
    }

    // evento do app -> eventos do painel (tipos: transacao, assinatura, usuario, log)
    function traduzir(e) {
        const d = e.dados || {}, u = e.usuario, quem = e.nome || ('Conta ' + String(u).slice(0, 6));
        switch (e.tipo) {
            case 'erro': return [{ type: 'log', data: { nivel: 'erro', mensagem: (d.mensagem || 'erro') + (d.onde ? ' (' + d.onde + ')' : '') } }];
            case 'instalar': return [{ type: 'log', data: { nivel: 'info', mensagem: 'Novo aparelho (' + e.plataforma + ')' } }];
            case 'checkout_aberto': return [{ type: 'log', data: { nivel: 'info', mensagem: 'Abriu o pagamento do plano ' + (d.plano || '?') } }];
            case 'cadastro': case 'login': case 'perfil':
                if (String(u).startsWith('anon_')) return [];      // só conta de verdade vira usuário
                return [{ type: 'usuario', ref: u, data: { nome: quem, papel: 'Jogador', ativo: true } }];
            case 'conta_excluida':
                return [{ type: 'usuario', ref: u, data: { nome: quem, papel: 'Jogador', ativo: false } },
                        { type: 'log', data: { nivel: 'aviso', mensagem: 'Conta excluída pelo próprio usuário' } }];
            case 'assinatura': {
                const plano = PLANOS.includes(d.plano) ? d.plano : 'avulsa', valor = +d.valor || 0;
                return [
                    { type: 'transacao', data: { descricao: 'Cabeção Pro ' + plano, valor, tipo: 'receita', plano, canal: d.origem || 'app', cliente: quem, produto: 'Pro' } },
                    { type: 'assinatura', ref: u, data: { cliente: quem, plano, valor, status: 'ativa', proxima_cobranca: dia(d.expira_em), inicio: dia() } }
                ];
            }
        }
        return [];
    }

    // o usuário é decidido na hora de mandar (o login salvo pode voltar depois do "abrir")
    function lote() {
        const u = uid || aparelho;
        const brutos = fila.splice(0, 50).map(e => (e.usuario ? e : { ...e, usuario: u, nome }));
        return { brutos, eventos: brutos.flatMap(traduzir) };      // 50 x até 2 eventos = no máximo 100 (limite do painel)
    }

    async function enviar() {
        if (desligado || enviando || !fila.length || typeof fetch !== 'function') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;   // sem internet: espera
        enviando = true;
        const { brutos, eventos } = lote();
        const volta = () => fila.unshift(...brutos.slice(0, 500 - fila.length));
        try {
            if (!eventos.length) return;
            const r = await fetch(URL_PAINEL, {
                method: 'POST', keepalive: true,
                headers: { apikey: APIKEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ chave: CHAVE, lote: eventos })
            });
            if (r.status === 401 || r.status === 403) desligado = true;                // sem permissão: para de tentar
            else if (r.status === 400) {                                                // "chave invalida" (ou lote recusado)
                const t = typeof r.text === 'function' ? await r.text().catch(() => '') : '';
                if (/chave invalida/.test(t)) { desligado = true; fila.length = 0; }
            } else if (r.status >= 500 || r.status === 429) volta();
        } catch (e) {
            volta();                                                                    // rede caiu: tenta no próximo
        } finally { enviando = false; }
    }

    function saiu() { if (fora) return; fora = true; ev('saiu'); enviar(); }
    function voltou() { if (!fora) return; fora = false; ev('ping'); }

    function usuario(novoUid) { uid = novoUid ? String(novoUid) : ''; }
    function definirNome(n) { nome = String(n || '').slice(0, 60); if (nome && uid) ev('perfil'); }   // atualiza o nome da conta no painel

    // ---- automático ----
    if (!desligado) {
        if (!guardado('painel_instalado')) { ev('instalar'); guardado('painel_instalado', '1'); }
        const pagina = (typeof location !== 'undefined' && (location.pathname.split('/').pop() || 'index.html').replace('.html', '')) || 'index';
        ev('abrir', { icone: ICONE, pagina });
        setTimeout(enviar, 3500);          // dá tempo de o login salvo voltar
        setInterval(enviar, 2000);
        setInterval(() => { if (!fora && !(typeof document !== 'undefined' && document.hidden)) ev('ping'); }, 60000);
        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', () => (document.hidden ? saiu() : voltou()));
        }
        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('pagehide', saiu);
            window.addEventListener('online', enviar);
            const erro = (msg, onde) => { if (++erros <= 15) ev('erro', { mensagem: String(msg || 'erro').slice(0, 300), onde: String(onde || '').slice(0, 120) }); };
            window.addEventListener('error', e => erro(e.message, (String(e.filename || '').split('/').pop().split('?')[0]) + ':' + (e.lineno || 0)));
            window.addEventListener('unhandledrejection', e => erro(e.reason && (e.reason.message || e.reason), 'promessa'));
        }
    }

    function desligar(sim) { desligado = !!sim || !CHAVE || /COLE_AQUI/.test(CHAVE); if (desligado) fila.length = 0; }
    window.Painel = { ev, enviar, usuario, nome: definirNome, saiu, voltou, desligar, plataforma, _fila: fila };
})();
