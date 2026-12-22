// Preenche os dados do responsável pelo app (fornecedor / controlador) nas páginas de Termos e
// Privacidade. Eles são cadastrados no painel de administração (configuracoes/legal, leitura pública).
(function () {
    const BANCO = 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com';
    // padrão (o que for salvo no painel de administração passa por cima)
    const PADRAO = { responsavel: 'Carlos André – Morada Nova/CE', email: 'contato.cabecao.sorteios@gmail.com', documento: '', endereco: '' };
    const campos = document.querySelectorAll('[data-legal]');
    // documento e endereço em branco: a linha some
    const pendente = (el) => {
        const op = el.closest('[data-legal-opcional]');
        if (op) { op.hidden = true; return; }
        if (!el.textContent.trim()) { el.textContent = '(a preencher pelo responsável)'; el.classList.add('vazio-legal'); }
    };
    fetch(BANCO + '/configuracoes/legal.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((l) => {
            l = Object.assign({}, PADRAO, l || {});
            // só CNPJ aparece aqui; CPF e endereço ficam na tela de compra do app, para quem está logado
            if (String(l.documento || '').replace(/\D/g, '').length !== 14) l.documento = '';
            document.querySelectorAll('[data-legal-compra]').forEach((el) => { el.hidden = l.na_compra !== true; });
            campos.forEach((el) => {
                const v = String(l[el.dataset.legal] || '').trim();
                if (!v) return pendente(el);
                if (el.dataset.legal === 'email') { el.innerHTML = ''; const a = document.createElement('a'); a.href = 'mailto:' + v; a.textContent = v; el.appendChild(a); }
                else el.textContent = v;
            });
        })
        .catch(() => campos.forEach((el) => {
            const v = PADRAO[el.dataset.legal];
            if (!v) return pendente(el);
            if (el.dataset.legal === 'email') el.innerHTML = '<a href="mailto:' + v + '">' + v + '</a>'; else el.textContent = v;
        }));
})();
