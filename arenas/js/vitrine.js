// =====================================================================
// vitrine.js — lista pública de todas as arenas (arenas/index.html)
// Lê arenas_vitrine (só dados públicos: nome, cidade, endereço, tipos, preço a partir de).
// Busca por nome/cidade e filtro por tipo de quadra; cada cartão abre reservar.html?a=<id>.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
    const st = { lista: [], busca: '', tipo: '', cidade: '', fotos: {}, livres: {}, dados: {} };
    try { const q = new URLSearchParams(location.search); st.busca = q.get('q') || ''; st.cidade = q.get('cidade') || ''; } catch (e) { /* ok */ }
    if (!st.cidade) { try { st.cidade = localStorage.getItem('vt_cidade') || ''; } catch (e) { /* ok */ } }
    const guardarCidade = () => { try { localStorage.setItem('vt_cidade', st.cidade); } catch (e) { /* ok */ } };

    // "3 horários livres hoje" / "Lotado hoje" / "Sem horários hoje"
    function selo(id) {
        const l = st.livres[id];
        if (!l) return '<span class="vt-hoje carregando-txt">vendo horários de hoje…</span>';
        if (!l.total) return '<span class="vt-hoje off">Sem horários hoje</span>';
        if (!l.livres) return '<span class="vt-hoje cheio">Lotado hoje</span>';
        return `<span class="vt-hoje livre"><i></i>${l.livres} ${l.livres === 1 ? 'horário livre' : 'horários livres'} hoje</span>`;
    }
    // lê agenda pública de hoje de cada arena (funcionamento, ocupados e mensalistas) e conta os livres
    async function contarLivres(id) {
        try {
            const hoje = A.agoraLocal().data;
            const [arena, ocupacao, fixasPub] = await Promise.all([
                st.dados[id] ? Promise.resolve(st.dados[id]) : window.fb.ler('arenas/' + id),
                window.fb.ler('arenas_ocupacao/' + id + '/' + hoje), window.fb.ler('arenas_fixas_pub/' + id)]);
            if (!arena) return;
            st.dados[id] = arena;
            st.livres[id] = A.livresHoje({ arena, ocupacao: ocupacao || {}, fixasPub: fixasPub || {} });
            const el = document.querySelector(`[data-selo="${CSS.escape(id)}"]`); if (el) el.innerHTML = selo(id);
        } catch (e) { /* sem internet: fica sem o selo */ }
    }
    async function carregarFoto(id) {
        if (st.fotos[id] !== undefined) return;
        st.fotos[id] = null;
        try {
            // miniatura leve (uns 30 KB); arenas antigas, sem miniatura, usam a foto inteira
            let f = await window.fb.ler('arenas_miniaturas/' + id);
            if (typeof f !== 'string') f = await window.fb.ler('arenas_fotos/' + id);
            if (typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f)) {
                st.fotos[id] = f;
                const el = document.querySelector(`[data-foto="${CSS.escape(id)}"]`);
                if (el) { el.style.backgroundImage = `url("${f}")`; el.classList.add('ok'); }
            }
        } catch (e) { /* ok */ }
    }

    function desenhar() {
        const tipos = [...new Set(st.lista.flatMap((a) => a.tipos || []))].sort();
        $('vt-tipos').innerHTML = tipos.length > 1 ? `<button type="button" class="chip ${!st.tipo ? 'on' : ''}" data-tipo="">Todas</button>` + tipos.map((t) => `<button type="button" class="chip ${st.tipo === t ? 'on' : ''}" data-tipo="${esc(t)}">${esc(t)}</button>`).join('') : '';
        $('vt-tipos').querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => { st.tipo = b.dataset.tipo; desenhar(); });
        const cidades = A.cidadesVitrine(st.lista);
        if (st.cidade && !cidades.some((c) => A.cidadeBase(c.nome).toLowerCase() === st.cidade.toLowerCase())) st.cidade = '';
        $('vt-cidades').innerHTML = cidades.length > 1 ? `<span class="vt-cid-rot">${ic('pin', 'i-sm')} Cidade</span><button type="button" class="chip ${!st.cidade ? 'on' : ''}" data-cidade="">Todas</button>` + cidades.map((c) => `<button type="button" class="chip ${st.cidade.toLowerCase() === c.nome.toLowerCase() ? 'on' : ''}" data-cidade="${esc(c.nome)}">${esc(c.nome)} <small>${c.qtd}</small></button>`).join('') : '';
        $('vt-cidades').querySelectorAll('[data-cidade]').forEach((b) => b.onclick = () => { st.cidade = b.dataset.cidade; guardarCidade(); desenhar(); });
        const achadas = A.filtrarVitrine(st.lista, st.busca, st.tipo, st.cidade);
        $('vt-contagem').textContent = achadas.length + (achadas.length === 1 ? ' arena' : ' arenas') + (st.cidade ? ' em ' + st.cidade : '') + (st.busca ? ` para "${st.busca}"` : '');
        $('vt-lista').innerHTML = achadas.length ? achadas.map((a) => `
            <a class="card vt-card" href="reservar.html?a=${encodeURIComponent(a.id)}">
                <div class="vt-media ${a.foto ? 'tem-foto' : ''}">
                    ${a.foto ? `<div class="vt-foto ${st.fotos[a.id] ? 'ok' : ''}" data-foto="${esc(a.id)}" ${st.fotos[a.id] ? `style="background-image:url('${st.fotos[a.id]}')"` : ''}></div>` : ''}
                    <img class="vt-logo" src="${esc(a.logo || '../img/icon-192.png')}" alt="" loading="lazy">
                </div>
                <div class="vt-corpo">
                    <h2>${esc(a.nome)}</h2>
                    <p class="sub vt-cid">${ic('pin', 'i-sm')} ${esc(a.cidade || 'Brasil')}</p>
                    ${a.endereco ? `<p class="sub vt-end">${esc(a.endereco)}</p>` : ''}
                    <div class="vt-tags">${(a.tipos || []).map((t) => `<span>${esc(t)}</span>`).join('')}<span>${a.quadras} ${a.quadras === 1 ? 'quadra' : 'quadras'}</span></div>
                    <div data-selo="${esc(a.id)}">${selo(a.id)}</div>
                    <div class="vt-card-pe">${a.precoMin ? `<span>a partir de <b>${A.reais(a.precoMin)}</b>/hora</span>` : '<span></span>'}<span class="vt-ver">Ver horários ${ic('right', 'i-sm')}</span></div>
                </div>
            </a>`).join('') : `<div class="card vazio" style="grid-column:1/-1;">${ic('campo')}<p>${st.lista.length ? 'Nenhuma arena encontrada com essa busca.' : 'Ainda não há arenas cadastradas.'}</p></div>`;
        achadas.forEach((a) => { if (a.foto) carregarFoto(a.id); if (!st.livres[a.id]) contarLivres(a.id); });
    }

    function iniciar() {
        const campo = $('vt-busca');
        campo.value = st.busca;
        let t = 0;
        campo.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.busca = campo.value; desenhar(); }, 150); });
        // só aparecem as arenas aprovadas pelo administrador
        let vitrine = null, aprovadas = null;
        const juntar = () => {
            if (vitrine === null || aprovadas === null) return;
            st.lista = Object.entries(vitrine).filter(([id, a]) => a && a.nome && aprovadas[id]).map(([id, a]) => ({ id, ...a }));
            desenhar();
        };
        window.fb.ouvir('arenas_aprovadas', (v) => { aprovadas = v || {}; juntar(); });
        window.fb.ouvir('arenas_vitrine', (v) => {
            vitrine = v || {};
            juntar();
        });
        // de minuto em minuto: horários que passaram ou foram reservados saem da conta
        setInterval(() => { if (document.hidden) return; st.dados = {}; A.filtrarVitrine(st.lista, st.busca, st.tipo, st.cidade).forEach((a) => contarLivres(a.id)); }, 60000);
    }

    // Publicidade: carrossel de banners 3:1 (1200 x 400). Cada anúncio fica parado ~7 s e passa para o próximo.
    // Desligado por padrão: só aparece quando o administrador liga (arenas_anuncios_ativo) e há anúncio. Para o giro ao encostar/passar o mouse e para quem pediu menos animação.
    const ADS_MS = 7000;
    function anuncios(lista, ativo) {
        const box = $('vt-ads'); if (!box) return;
        if (ativo !== true) { box.innerHTML = ''; box.hidden = true; return; }
        const agora = Date.now();
        const ads = Object.entries(lista || {}).map(([id, a]) => ({ id, ...a }))
            .filter((a) => a && typeof a.img === 'string' && /^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/.test(a.img) && (!a.ate || a.ate > agora))
            .sort((x, y) => (x.criado || 0) - (y.criado || 0));
        if (!ads.length) { box.innerHTML = ''; box.hidden = true; return; }
        box.hidden = false;
        const slide = (a) => { const img = `<img src="${esc(a.img)}" alt="${esc(a.nome || 'Anúncio')}" loading="lazy" draggable="false">`; return /^https:\/\//.test(a.link || '') ? `<a class="ad-slide" href="${esc(a.link)}" target="_blank" rel="noopener sponsored">${img}</a>` : `<div class="ad-slide">${img}</div>`; };
        box.innerHTML = `<div class="ad-pista" id="ad-pista">${ads.map(slide).join('')}</div><span class="ad-tag ad-tag-fixa">Publicidade</span>${ads.length > 1 ? `<div class="ad-pontos" id="ad-pontos">${ads.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`;
        if (ads.length < 2) return;
        const pista = $('ad-pista'), pontos = [...$('ad-pontos').children];
        let i = 0, parado = false, t = 0;
        const ir = (n) => { i = (n + ads.length) % ads.length; pista.scrollTo({ left: i * pista.clientWidth, behavior: 'smooth' }); };
        pista.addEventListener('scroll', () => { const n = Math.round(pista.scrollLeft / pista.clientWidth); if (n !== i && n >= 0 && n < ads.length) i = n; pontos.forEach((p, k) => p.classList.toggle('on', k === i)); }, { passive: true });
        ['pointerenter', 'touchstart', 'focusin'].forEach((e) => box.addEventListener(e, () => { parado = true; }, { passive: true }));
        ['pointerleave', 'touchend', 'focusout'].forEach((e) => box.addEventListener(e, () => { parado = false; }, { passive: true }));
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        clearInterval(window.__adT); window.__adT = setInterval(() => { if (!parado && !document.hidden) ir(i + 1); }, ADS_MS);
    }
    function carregarAnuncios() { window.fb.ler('arenas_anuncios_ativo').then((on) => (on === true ? window.fb.ler('arenas_anuncios').then((l) => anuncios(l, true)) : anuncios(null, false))).catch(() => anuncios(null, false)); }
    // botão do topo: "Login" ou "Minha conta" (só clientes; o dono usa o painel)
    function ligarLogin() {
        window.fb.aoMudarLogin((u) => { $('vt-login').textContent = u && !u.isAnonymous ? 'Minha conta' : 'Login'; });
    }

    // "Cadastrar minha arena": abre o WhatsApp do administrador com uma mensagem pronta (bom dia / boa tarde / boa noite)
    let tToast = 0;
    const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(tToast); tToast = setTimeout(() => t.classList.add('hidden'), 3200); };
    $('sheet').addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) { $('sheet').classList.add('hidden'); $('sheet-painel').innerHTML = ''; } });
    let zapAdmin = '';
    function carregarZapAdmin() { window.fb.ler('configuracoes/monetizacao/whatsapp_suporte').then((v) => { zapAdmin = String(v || '').replace(/\D/g, ''); }).catch(() => {}); }
    function mensagemCadastro(hora) {
        const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
        return `Olá, Carlos! ${saud}.\nMeu nome é ________ e tenho uma arena/quadra em ________ (cidade).\nGostaria de cadastrar minha arena no Cabeção Arenas para receber as reservas pelo site. Pode me passar as informações e como funciona?\nObrigado!`;
    }
    $('vt-cadastrar').addEventListener('click', () => {
        if (!zapAdmin) return toast('Não consegui abrir o WhatsApp agora. Tente de novo em instantes.');
        window.open(A.linkWhats(zapAdmin, mensagemCadastro(new Date().getHours())), '_blank', 'noopener');
    });

    if (window.fb) { iniciar(); ligarLogin(); carregarAnuncios(); carregarZapAdmin(); } else window.addEventListener('fb-pronto', () => { iniciar(); ligarLogin(); carregarAnuncios(); carregarZapAdmin(); }, { once: true });
})();

// animação do topo: sem movimento para quem pediu menos animação no celular
(function () {
    var v = document.querySelector('.vt-video');
    if (!v) return;
    v.muted = true;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { v.removeAttribute('autoplay'); v.pause(); return; }
    var p = v.play && v.play();
    if (p && p.catch) p.catch(function () {});
})();
