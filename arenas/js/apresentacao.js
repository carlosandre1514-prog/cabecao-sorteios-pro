// apresentacao.js — página de apresentação do Cabeção Arenas
//  - botões "Falar com a gente" abrem o WhatsApp do administrador com a saudação por hora do dia
//  - vídeos curtos tocam só quando aparecem na tela (economiza bateria e dados)
//  - blocos aparecem ao rolar; telas de celular inclinam em 3D com o dedo/mouse
(function () {
    const BANCO = 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com';
    let zap = '';
    fetch(BANCO + '/configuracoes/monetizacao/whatsapp_suporte.json').then((r) => (r.ok ? r.json() : null))
        .then((v) => { zap = String(v || '').replace(/\D/g, ''); }).catch(() => {});
    function mensagem(h) {
        const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
        return 'Olá, Carlos! ' + saud + '.\nMeu nome é ________ e tenho uma arena/quadra em ________ (cidade).\nGostaria de cadastrar minha arena no Cabeção Arenas para receber as reservas pelo site. Pode me passar as informações e como funciona?\nObrigado!';
    }
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('[data-zap]');
        if (!a) return;
        e.preventDefault();
        if (!zap) { alert('Não consegui abrir o WhatsApp agora. Tente de novo em instantes.'); return; }
        window.open('https://wa.me/' + zap + '?text=' + encodeURIComponent(mensagem(new Date().getHours())), '_blank', 'noopener');
    });

    const topo = document.getElementById('topo');
    const marcar = () => topo && topo.classList.toggle('rolou', window.scrollY > 8);
    addEventListener('scroll', marcar, { passive: true }); marcar();

    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // vídeos: carregam e tocam só quando visíveis
    const vids = document.querySelectorAll('video[data-src]');
    if ('IntersectionObserver' in window && !parado) {
        const vo = new IntersectionObserver((es) => es.forEach((e) => {
            const v = e.target;
            if (e.isIntersecting) {
                if (!v.src) v.src = v.dataset.src;
                v.play().catch(() => {});
            } else v.pause();
        }), { threshold: 0.35 });
        vids.forEach((v) => vo.observe(v));
    }

    // blocos aparecem ao rolar
    const alvos = document.querySelectorAll('.passo, .recurso, .trilha li, .faq details, .secao-cab, .final, .faixa-item');
    if ('IntersectionObserver' in window && !parado) {
        const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
        alvos.forEach((el) => { el.classList.add('revelar'); io.observe(el); });
    }

    // inclinação 3D dos celulares (mouse e toque)
    if (!parado) {
        document.querySelectorAll('.tilt').forEach((el) => {
            const mexer = (x, y) => {
                const r = el.getBoundingClientRect();
                const dx = Math.max(-1, Math.min(1, (x - r.left) / r.width * 2 - 1));
                const dy = Math.max(-1, Math.min(1, (y - r.top) / r.height * 2 - 1));
                el.style.transform = 'rotateY(' + (dx * 14).toFixed(1) + 'deg) rotateX(' + (-dy * 10).toFixed(1) + 'deg)';
            };
            const soltar = () => { el.style.transform = ''; };
            el.addEventListener('pointermove', (e) => mexer(e.clientX, e.clientY));
            el.addEventListener('pointerleave', soltar);
            el.addEventListener('pointerup', soltar);
        });
        // no celular, balança um pouco sozinho ao rolar
        addEventListener('scroll', () => {
            const h = innerHeight;
            document.querySelectorAll('.tilt').forEach((el) => {
                if (el.matches(':hover')) return;
                const r = el.getBoundingClientRect();
                const k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - h / 2) / h));
                el.style.transform = 'rotateX(' + (k * -8).toFixed(1) + 'deg) rotateY(' + (k * 10).toFixed(1) + 'deg)';
            });
        }, { passive: true });
    }
})();
