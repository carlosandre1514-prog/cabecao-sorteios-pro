// senha.js — olhinho para mostrar a senha em todo campo de senha e, nos campos com data-forca,
// a barra de força com a lista do que falta (8+ caracteres, maiúscula, número, símbolo).
// O medidor de campos com autocomplete="current-password" fica escondido (é só para criar/trocar senha).
(function () {
    const COMUNS = ['123456', '1234567', '12345678', '123456789', 'senha', 'senha123', 'abc123', 'qwerty', '111111', '000000', 'password', 'brasil', 'futebol', 'cabecao'];
    const olho = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    function avaliar(s) {
        const reg = [
            ['8 ou mais caracteres', s.length >= 8],
            ['Uma letra maiúscula', /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s)],
            ['Um símbolo (!@#$...)', /[^A-Za-z0-9À-ÿ]/.test(s)],
            ['Um número (opcional)', /\d/.test(s)],
        ];
        let n = reg.filter((r) => r[1]).length;
        if (COMUNS.includes(s.toLowerCase())) n = Math.min(n, 1);
        return { reg, n };
    }
    window.SenhaForca = { avaliar, ok: (s) => s.length >= 8 && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s) && /[^A-Za-z0-9À-ÿ]/.test(s) && !COMUNS.includes(s.toLowerCase()) };
    function melhorar(inp) {
        if (inp.dataset.senhaOk) return; inp.dataset.senhaOk = '1';
        const caixa = document.createElement('span'); caixa.className = 'senha-caixa';
        inp.parentNode.insertBefore(caixa, inp); caixa.appendChild(inp);
        const b = document.createElement('button'); b.type = 'button'; b.className = 'senha-olho'; b.setAttribute('aria-label', 'Mostrar a senha'); b.innerHTML = olho;
        b.addEventListener('click', () => { const ver = inp.type === 'password'; inp.type = ver ? 'text' : 'password'; b.classList.toggle('on', ver); b.setAttribute('aria-label', ver ? 'Esconder a senha' : 'Mostrar a senha'); });
        caixa.appendChild(b);
        if (inp.hasAttribute('data-forca')) {
            const f = document.createElement('div'); f.className = 'senha-forca hidden';
            f.innerHTML = '<div class="senha-barra"><i></i></div><ul></ul>';
            caixa.after(f);
            const atualizar = () => {
                const criando = inp.autocomplete === 'new-password';
                f.classList.toggle('hidden', !criando || !inp.value);
                if (!criando) return;
                const r = avaliar(inp.value);
                f.dataset.n = r.n; f.querySelector('i').style.width = (r.n * 25) + '%';
                f.querySelector('ul').innerHTML = r.reg.map((x) => '<li class="' + (x[1] ? 'ok' : '') + '">' + x[0] + '</li>').join('');
            };
            inp.addEventListener('input', atualizar);
            new MutationObserver(atualizar).observe(inp, { attributes: true, attributeFilter: ['autocomplete'] });
        }
    }
    const varrer = () => document.querySelectorAll('input[type=password]').forEach(melhorar);
    varrer();
    new MutationObserver(varrer).observe(document.documentElement, { childList: true, subtree: true });
})();
