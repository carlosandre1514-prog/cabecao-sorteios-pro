// =====================================================================
// ui.js — peças de interface reaproveitadas pelas telas.
//   UI.abrirSheet(id) / UI.fecharSheet(id): painel que sobe de baixo (.sheet)
//   UI.tituloLimpo(t): "❌ ERRO AO SALVAR" -> "Erro ao salvar"
//   UI.icone(nome, classe): <svg> do sprite (#i-nome) em index.html
//   UI.camisa(texto, { cor, goleiro, classe }): camisa de futebol com as iniciais (ou o número)
//   UI.CORES_TIMES: cor do colete de cada time sorteado, na ordem
// =====================================================================
(function () {
    const abertos = [];

    function abrirSheet(id) {
        const el = document.getElementById(id);
        if (!el) return null;
        el.classList.remove('hidden');
        if (!abertos.includes(id)) abertos.push(id);
        document.body.classList.add('com-sheet');
        return el;
    }
    function fecharSheet(id) {
        const el = document.getElementById(id || abertos[abertos.length - 1]);
        if (!el) return;
        el.classList.add('hidden');
        const i = abertos.indexOf(el.id);
        if (i >= 0) abertos.splice(i, 1);
        if (!abertos.length) document.body.classList.remove('com-sheet');
    }
    // fecha pelo fundo escuro, pelo X ou por qualquer botão com data-fechar
    document.addEventListener('click', (e) => {
        const alvo = e.target && e.target.closest && e.target.closest('[data-fechar]');
        if (!alvo) return;
        const sheet = alvo.closest('.sheet');
        if (sheet) fecharSheet(sheet.id);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abertos.length) fecharSheet(); });

    function tituloLimpo(t) {
        let s = semEmoji(String(t == null ? '' : t).replace(/^[^\p{L}\p{N}]+/u, '')).trim();
        const letras = s.replace(/[^\p{L}]/gu, '');
        if (letras && letras === letras.toUpperCase()) s = s.toLowerCase();
        return s.charAt(0).toUpperCase() + s.slice(1);
    }
    // Texto de interface sem emoji (os textos que vão para o WhatsApp continuam com emoji)
    const RE_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu;
    function semEmoji(t) {
        return String(t == null ? '' : t).replace(RE_EMOJI, '').replace(/^[\s·:–—-]+/, '').replace(/\s{2,}/g, ' ').replace(/\s+([!?.,)])/g, '$1').trim();
    }
    function icone(nome, classe) {
        return `<svg class="i${classe ? ' ' + classe : ''}" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
    }

    // ---------- camisa: representa a pessoa (iniciais) ou o time (cor do colete) ----------
    const CORES_TIMES = [
        { nome: 'Verde', cor: '#12934f', letra: '#ffffff' }, { nome: 'Amarelo', cor: '#ffc42e', letra: '#2b1d00' },
        { nome: 'Azul', cor: '#2b6cd4', letra: '#ffffff' }, { nome: 'Vermelho', cor: '#cf3a2c', letra: '#ffffff' },
        { nome: 'Roxo', cor: '#7847c2', letra: '#ffffff' }, { nome: 'Laranja', cor: '#ee7d23', letra: '#241000' },
        { nome: 'Branco', cor: '#f4f6f1', letra: '#0f2119', borda: '#9fb0a4' }, { nome: 'Preto', cor: '#26302b', letra: '#ffffff', borda: '#5c6d63' }
    ];
    const FORMA = 'M16.5 6.5 9 9.6 2.6 19.4l6.6 4.4 3-3.6V42a1.6 1.6 0 0 0 1.6 1.6h20.4a1.6 1.6 0 0 0 1.6-1.6V20.2l3 3.6 6.6-4.4L39 9.6l-7.5-3.1c-1.4 3-4 4.6-7.5 4.6s-6.1-1.6-7.5-4.6z';
    const seguro = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function iniciais(nome) {
        const p = String(nome || '?').trim().split(/\s+/);
        return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : (p[0][1] || ''))).toUpperCase();
    }
    function camisa(texto, op) {
        const o = op || {}, c = o.cor || null;
        const estilo = c ? ` style="--cor:${c.cor};--letra:${c.letra}${c.borda ? ';--borda:' + c.borda : ''}"` : '';
        return `<span class="camisa${o.goleiro ? ' goleiro' : ''}${o.classe ? ' ' + o.classe : ''}"${estilo} aria-hidden="true"><svg viewBox="0 0 48 48"><path class="cm-corpo" d="${FORMA}"/><path class="cm-sombra" d="M35.8 20.2 39 9.6l6.4 9.8-6.6 4.4zM29 43.6h5.2a1.6 1.6 0 0 0 1.6-1.6V20.2c-.8 9.4-2.6 17.3-6.8 23.4z"/><path class="cm-borda" d="${FORMA}"/><path class="cm-gola" d="M16.5 6.5c1.4 3 4 4.6 7.5 4.6s6.1-1.6 7.5-4.6"/>${texto ? `<text x="24" y="32.5">${seguro(texto)}</text>` : ''}</svg></span>`;
    }

    window.UI = { FORMA_CAMISA: FORMA, abrirSheet, fecharSheet, tituloLimpo, icone, semEmoji, camisa, iniciais, CORES_TIMES, sheetsAbertos: () => abertos.slice() };
})();
