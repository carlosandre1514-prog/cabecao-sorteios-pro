// apresentacao.js — página de apresentação do Cabeção Arenas (para donos de quadra)
//  - os botões abrem o WhatsApp da administração com a mensagem pronta (sem resposta do banco, ficam no e-mail)
//  - "Toque em Aceitar": um dia de exemplo que enche conforme a pessoa aceita os pedidos
//  - os vídeos só carregam e tocam quando aparecem na tela
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id), { esc, ic } = window.Base;

    // ---------- WhatsApp ----------
    const BANCO = 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com';
    fetch(BANCO + '/configuracoes/monetizacao/whatsapp_suporte.json').then((r) => (r.ok ? r.json() : null)).then((v) => {
        const n = String(v || '').replace(/\D/g, ''); if (n.length < 10) return;
        const h = new Date().getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
        const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(`${oi}! Tenho uma arena e quero receber reservas pelo Cabeção Arenas.\nMeu nome: \nNome da arena: \nCidade: `);
        document.querySelectorAll('[data-zap]').forEach((a) => { a.href = url; a.target = '_blank'; a.rel = 'noopener'; });
    }).catch(() => { /* fica o e-mail */ });

    const topo = $('topo'), marcar = () => topo.classList.toggle('rolou', scrollY > 8);
    addEventListener('scroll', marcar, { passive: true }); marcar();

    // ---------- experimente ----------
    const HORAS = ['18:00', '19:00', '20:00', '21:00'], QUADRAS = ['Quadra 1', 'Quadra 2', 'Areia'];
    const PEDIDOS = [['Rafael Lima', 1, 0, 120], ['Turma do Banco', 2, 1, 120], ['Dona Lúcia', 0, 2, 90], ['Pelada dos Amigos', 3, 0, 120], ['Diego Souza', 1, 2, 90], ['Escolinha Craque', 0, 1, 120], ['Marcos Paulo', 2, 0, 120], ['Firma F.C.', 3, 1, 120], ['Bia Rocha', 3, 2, 90], ['Racha da Quarta', 2, 2, 90]];
    let cheios, vez;
    const reais = (v) => 'R$ ' + v.toLocaleString('pt-BR');
    function comecar() { cheios = { '0-0': 'SC', '1-1': 'AJ' }; vez = 0; pintar(); }
    function pintar(novo) {
        const p = PEDIDOS[vez], n = Object.keys(cheios).length, soma = 240 + PEDIDOS.slice(0, vez).reduce((s, x) => s + x[3], 0);
        $('pv-n').textContent = n; $('pv-r').textContent = reais(soma); $('pv-b').style.width = (n / 12 * 100) + '%';
        $('pv-grade').innerHTML = '<span></span>' + QUADRAS.map((q) => `<b>${q}</b>`).join('') + HORAS.map((h, i) => `<span>${h}</span>` + QUADRAS.map((q, j) => { const k = i + '-' + j, alvo = p && p[1] === i && p[2] === j; return `<i class="${cheios[k] ? 'cheio' : ''} ${k === novo ? 'novo' : ''} ${alvo ? 'alvo' : ''}">${cheios[k] || (alvo ? '?' : 'livre')}</i>`; }).join('')).join('');
        const cx = $('pv-pedido');
        cx.innerHTML = p ? `<div class="pv-quem">${UI.camisa(UI.iniciais(p[0]))}<div><b>${esc(p[0])}</b><small>quer ${HORAS[p[1]]}, ${QUADRAS[p[2]]}</small></div><strong>${reais(p[3])}</strong></div><button type="button" class="btn btn-primary">${ic('check')}Aceitar</button>`
            : `<div class="pv-quem"><div><b>Noite cheia</b><small>${reais(soma)} em 12 horários, sem uma ligação.</small></div></div><button type="button" class="btn">${ic('reset')}Começar de novo</button>`;
        cx.querySelector('button').onclick = () => {
            if (!p) { comecar(); cx.querySelector('button').focus({ preventScroll: true }); return; }
            const k = p[1] + '-' + p[2]; cheios[k] = UI.iniciais(p[0]); vez++; pintar(k); cx.querySelector('button').focus({ preventScroll: true });
        };
        cx.classList.remove('troca'); void cx.offsetWidth; if (novo) cx.classList.add('troca');
    }
    comecar();

    // ---------- vídeos ----------
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if ('IntersectionObserver' in window && !parado) {
        const vo = new IntersectionObserver((es) => es.forEach((e) => {
            const v = e.target;
            if (!e.isIntersecting) return v.pause();
            if (!v.src) v.src = v.dataset.src;
            const p = v.play(); if (p && p.catch) p.catch(() => {});
        }), { threshold: 0.35 });
        document.querySelectorAll('video[data-src]').forEach((v) => vo.observe(v));
    } else document.querySelectorAll('video[data-src]').forEach((v) => { v.controls = true; v.src = v.dataset.src; });
})();
