    // --- 1. NAVEGAÇÃO ENTRE TELAS ---
    // Menu inferior + botão "voltar" do Android (volta para a tela anterior em vez de sair do app).
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const tituloTela = document.getElementById('titulo-tela');
    let abaAtual = 'tab-inicio';
    // O placar digitado não pode sumir quando a tela é redesenhada ao trocar de aba
    const IDS_PLACAR = ['gols-a', 'gols-b', 'racha-gols-a', 'racha-gols-b'];

    // Telas: as 5 do menu + as que ficam "dentro" de outra (data-pai), que mostram o botão voltar.
    // Ordem do menu: serve para a tela nova entrar do lado certo.
    const ORDEM_ABAS = ['tab-inicio', 'tab-jogadores', 'tab-sorteio', 'tab-campeonato', 'tab-financeiro', 'tab-mais'];
    function abaRaiz(id) {
        let el = document.getElementById(id), n = 0;
        while (el && el.dataset && el.dataset.pai && !ORDEM_ABAS.includes(el.id) && n++ < 5) el = document.getElementById(el.dataset.pai);
        return el ? el.id : id;
    }
    function profundidade(id) {
        let el = document.getElementById(id), n = 0;
        while (el && el.dataset && el.dataset.pai && n < 5) { n++; el = document.getElementById(el.dataset.pai); }
        return n;
    }
    // 'frente' (entra da direita), 'volta' (entra da esquerda) ou 'lado'
    function direcaoTela(de, para) {
        const a = profundidade(de), b = profundidade(para);
        if (a !== b) return b > a ? 'frente' : 'volta';
        const i = ORDEM_ABAS.indexOf(abaRaiz(de)), j = ORDEM_ABAS.indexOf(abaRaiz(para));
        return i === j || i < 0 || j < 0 ? 'lado' : (j > i ? 'frente' : 'volta');
    }
    // telas só do administrador (e-mail em admin/email, que só ele lê; antes configuracoes/admin_email)
    const TELAS_ADMIN = ['tab-admin', 'tab-caixa', 'tab-metricas'];
    function irParaAba(id, semHistorico, titulo) {
        if (TELAS_ADMIN.includes(id) && !souAdmin) id = 'tab-mais';
        const alvo = document.getElementById(id);
        if (!alvo) return;
        const btn = document.querySelector(`.tab-btn[data-tab="${abaRaiz(id)}"]`);
        const mudou = id !== abaAtual;
        if (mudou && document.body && document.body.dataset) document.body.dataset.mov = direcaoTela(abaAtual, id);

        tabBtns.forEach(b => { b.classList.toggle('active', b === btn); if (b.setAttribute) b.setAttribute('aria-current', b === btn ? 'page' : 'false'); });
        tabContents.forEach(c => c.classList.toggle('active', c === alvo));
        if (tituloTela) tituloTela.textContent = titulo || (alvo.dataset && alvo.dataset.title) || (btn ? btn.textContent.trim() : '');
        const temPai = !!(alvo.dataset && alvo.dataset.pai);
        const bv = document.getElementById('btn-voltar');
        if (bv) bv.classList.toggle('hidden', !temPai);
        abaAtual = id;
        if (document.body && document.body.dataset) document.body.dataset.aba = id;

        if (id === 'tab-inicio') renderizarInicio();
        if (id === 'tab-sorteio') renderizarPresenca();
        if (id === 'tab-historico') renderizarHistorico();
        if (id === 'tab-ranking') renderizarRanking();
        if (id === 'tab-mais') atualizarTelaMais();
        if (id === 'tab-rachas') renderizarRachas();
        if (id === 'tab-financeiro') renderizarCaixa();
        if (id === 'tab-campeonato') {
            const placar = IDS_PLACAR.map(i => [i, document.getElementById(i)]).filter(([, el]) => el).map(([i, el]) => [i, el.value]);
            renderizarCampeonato();
            placar.forEach(([i, v]) => {
                const el = document.getElementById(i);
                if (el && v !== '' && v !== el.value) { el.value = v; el.dispatchEvent(new Event('input')); }
            });
        }

        if (mudou) {
            window.scrollTo({ top: 0, behavior: 'instant' });
            if (!semHistorico) history.pushState({ aba: id }, '', '#' + id);
        }
    }

    tabBtns.forEach(btn => btn.addEventListener('click', () => irParaAba(btn.dataset.tab)));
    window.addEventListener('popstate', (e) => {
        // "voltar" do celular com um painel aberto: fecha o painel e continua na mesma tela
        if (window.UI && UI.sheetsAbertos().length) { UI.fecharSheet(); history.pushState({ aba: abaAtual }, '', '#' + abaAtual); return; }
        const solto = document.querySelector('.sheet-dinamico');
        if (solto && solto.remove) { solto.remove(); history.pushState({ aba: abaAtual }, '', '#' + abaAtual); return; }
        irParaAba((e.state && e.state.aba) || 'tab-inicio', true);
    });
    history.replaceState({ aba: 'tab-inicio' }, '', location.pathname);
    document.getElementById('btn-conta')?.addEventListener('click', () => irParaAba('tab-mais'));
    document.getElementById('btn-trocar-racha')?.addEventListener('click', () => irParaAba('tab-rachas'));

