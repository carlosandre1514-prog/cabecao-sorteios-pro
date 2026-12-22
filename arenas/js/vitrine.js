// =====================================================================
// vitrine.js — lista pública de todas as arenas (arenas/index.html)
// Lê arenas_vitrine (só dados públicos: nome, cidade, endereço, tipos, preço a partir de).
// Busca por nome ou cidade, filtro por tipo de quadra e os próximos horários livres de cada arena:
// tocar num horário já abre a reserva com ele escolhido.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast } = window.Base;
    const st = { lista: [], busca: '', tipo: '', cidade: '', fotos: {}, livres: {}, dados: {} };
    try { const q = new URLSearchParams(location.search); st.busca = q.get('q') || ''; st.cidade = q.get('cidade') || ''; } catch (e) { /* ok */ }
    if (!st.cidade) { try { st.cidade = localStorage.getItem('vt_cidade') || ''; } catch (e) { /* ok */ } }
    const guardarCidade = () => { try { localStorage.setItem('vt_cidade', st.cidade); } catch (e) { /* ok */ } };
    const link = (id, x) => 'reservar.html?a=' + encodeURIComponent(id) + (x ? '&d=' + x.dia + '&q=' + encodeURIComponent(x.quadra) + '&h=' + x.hora.replace(':', '') : '');

    // ---------- horários livres de cada arena ----------
    function livresHtml(id) {
        const l = st.livres[id];
        if (!l) return '<span class="vt-quando">Vendo os horários</span><span class="vt-hora osso"></span><span class="vt-hora osso"></span><span class="vt-hora osso"></span>';
        if (!l.horas.length) return '<span class="vt-quando">Sem horário livre hoje nem amanhã</span>';
        const mostra = l.horas.slice(0, 4), resto = l.horas.length - mostra.length;
        return `<span class="vt-quando">Livres ${l.quando}</span>${mostra.map((h) => `<a class="vt-hora" href="${esc(link(id, { ...h, dia: l.dia }))}" aria-label="Reservar ${l.quando} às ${h.hora}">${h.hora}</a>`).join('')}${resto > 0 ? `<a class="vt-hora mais" href="${esc(link(id))}">+${resto}</a>` : ''}`;
    }
    async function verLivres(id) {
        try {
            const hoje = A.agoraLocal().data;
            const [arena, fixasPub] = await Promise.all([st.dados[id] || window.fb.ler('arenas/' + id), window.fb.ler('arenas_fixas_pub/' + id)]);
            if (!arena) return;
            st.dados[id] = arena;
            let achou = null;
            for (const [quando, dia] of [['hoje', hoje], ['amanhã', A.somarDias(hoje, 1)]]) {   // hoje já lotou? mostra amanhã
                const ocupacao = await window.fb.ler('arenas_ocupacao/' + id + '/' + dia);
                achou = { quando, dia, horas: arena.aceitaPedidos === false ? [] : A.horasLivres({ arena, data: dia, ocupacao: ocupacao || {}, fixasPub: fixasPub || {} }) };
                if (achou.horas.length) break;
            }
            st.livres[id] = achou;
            const el = document.querySelector(`[data-livres="${CSS.escape(id)}"]`);
            if (el) el.innerHTML = livresHtml(id);
        } catch (e) { /* sem internet: fica como está */ }
    }
    async function carregarFoto(id) {
        if (st.fotos[id] !== undefined) return;
        st.fotos[id] = null;
        try {
            // foto leve primeiro (uns 30 KB); arenas antigas, sem miniatura, usam a foto inteira
            let f = await window.fb.ler('arenas_miniaturas/' + id);
            if (typeof f !== 'string') f = await window.fb.ler('arenas_fotos/' + id);
            if (Base.fotoSegura(f)) {
                st.fotos[id] = f;
                const el = document.querySelector(`[data-foto="${CSS.escape(id)}"]`);
                if (el) { el.src = f; el.hidden = false; }
            }
        } catch (e) { /* ok */ }
    }

    // ---------- filtros ----------
    function desenharFiltros() {
        const tipos = [...new Set(st.lista.flatMap((a) => a.tipos || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        const cidades = A.cidadesVitrine(st.lista);
        if (st.cidade && !cidades.some((c) => A.cidadeBase(c.nome).toLowerCase() === st.cidade.toLowerCase())) st.cidade = '';
        $('vt-filtros').innerHTML = (cidades.length > 1 ? `<button type="button" class="chip cidade ${st.cidade ? 'on' : ''}" id="vt-cidade">${ic('pin')}${esc(st.cidade || 'Todas as cidades')}</button>` : '')
            + (tipos.length > 1 ? tipos.map((t) => `<button type="button" class="chip ${st.tipo === t ? 'on' : ''}" data-tipo="${esc(t)}" aria-pressed="${st.tipo === t}">${esc(t)}</button>`).join('') : '');
        $('vt-filtros').querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => { st.tipo = st.tipo === b.dataset.tipo ? '' : b.dataset.tipo; desenhar(); });
        const bc = $('vt-cidade');
        if (bc) bc.onclick = () => Base.abrirSheet('Escolha a cidade', `<div class="lista sheet-menu">${[{ nome: '', qtd: st.lista.length }].concat(cidades).map((c) => `<button type="button" class="lista-item" data-cidade="${esc(c.nome)}">${ic(st.cidade.toLowerCase() === c.nome.toLowerCase() ? 'check' : 'pin')}<span class="li-txt"><span class="li-titulo">${esc(c.nome || 'Todas as cidades')}</span></span><span class="li-fim">${c.qtd} ${c.qtd === 1 ? 'arena' : 'arenas'}</span></button>`).join('')}</div>`, (p) => {
            p.querySelectorAll('[data-cidade]').forEach((b) => b.onclick = () => { st.cidade = b.dataset.cidade; guardarCidade(); Base.fecharSheet(); desenhar(); });
        });
    }

    function desenhar() {
        desenharFiltros();
        const achadas = A.filtrarVitrine(st.lista, st.busca, st.tipo, st.cidade);
        $('vt-contagem').textContent = achadas.length + (achadas.length === 1 ? ' arena' : ' arenas') + (st.cidade ? ' em ' + st.cidade : '') + (st.busca ? ` para "${st.busca}"` : '');
        $('vt-lista').innerHTML = achadas.length ? achadas.map((a, i) => `
            <article class="vt-card" style="--i:${Math.min(i, 6)}">
                <div class="vt-foto gramado"><img data-foto="${esc(a.id)}" alt="" ${st.fotos[a.id] ? `src="${st.fotos[a.id]}"` : 'hidden'}><img class="vt-logo" src="${esc(Base.logoSeguro(a.logo))}" alt="" loading="lazy"></div>
                <div class="vt-linha"><h3><a href="${esc(link(a.id))}">${esc(a.nome)}</a></h3>${a.precoMin ? `<p class="vt-preco">${A.reais(a.precoMin).replace(',00', '')}<small>por hora</small></p>` : ''}</div>
                <p class="vt-onde">${esc([a.cidade, (a.tipos || []).join(', ')].filter(Boolean).join(' · '))}</p>
                <div class="vt-livres" data-livres="${esc(a.id)}">${livresHtml(a.id)}</div>
            </article>`).join('') : `<div class="vazio">${ic('pitch')}<h3>${st.lista.length ? 'Nenhuma arena assim' : 'Nenhuma arena ainda'}</h3><p>${st.lista.length ? 'Tente outro nome, outra cidade ou outro tipo de quadra.' : 'As arenas aprovadas aparecem aqui.'}</p>${st.lista.length ? '<button type="button" class="btn" id="vt-limpar">Ver todas</button>' : ''}</div>`;
        const lim = $('vt-limpar');
        if (lim) lim.onclick = () => { st.busca = st.tipo = st.cidade = ''; $('vt-busca').value = ''; guardarCidade(); desenhar(); };
        achadas.forEach((a) => { if (a.foto) carregarFoto(a.id); if (!st.livres[a.id]) verLivres(a.id); });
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
        window.fb.ouvir('arenas_vitrine', (v) => { vitrine = v || {}; juntar(); });
        // de minuto em minuto: horários que passaram ou foram reservados saem da conta
        setInterval(() => { if (document.hidden) return; st.dados = {}; A.filtrarVitrine(st.lista, st.busca, st.tipo, st.cidade).forEach((a) => verLivres(a.id)); }, 60000);
        // botão do topo: "Entrar" ou "Minha conta" (só clientes; o dono usa o painel)
        window.fb.aoMudarLogin((u) => { $('vt-login').textContent = u && !u.isAnonymous ? 'Minha conta' : 'Entrar'; });
        window.fb.ler('arenas_anuncios_ativo').then((on) => (on === false ? null : window.fb.ler('arenas_anuncios').then(anuncios))).catch(() => {});
        window.fb.ler('configuracoes/monetizacao/whatsapp_suporte').then((v) => { zapAdmin = String(v || '').replace(/\D/g, ''); }).catch(() => {});
    }

    // ---------- publicidade ----------
    // Carrossel de banners 4:1 (1600 x 400), sempre com o aviso "Publicidade". O administrador liga e desliga.
    // Os banners da casa (Base.BANNERS) já vêm no site; somem se o administrador gravar o mesmo id com data vencida.
    // Passa sozinho a cada 7 s; para enquanto a pessoa encosta e para quem pediu menos animação.
    function anuncios(lista) {
        const box = $('vt-ads'), agora = Date.now();
        const casa = Base.BANNERS.filter((b) => !(lista || {})[b.id]), daCasa = (a) => casa.includes(a);
        const ads = casa.concat(Object.values(lista || {}).filter((a) => a && (Base.fotoSegura(a.img) || /^https:\/\/[^\s"'<>]+$/.test(a.img || '')) && (!a.ate || a.ate > agora)).sort((x, y) => (x.criado || 0) - (y.criado || 0)));
        if (!ads.length) return;
        box.hidden = false;
        const slide = (a) => { const img = `<img src="${esc(a.img)}" alt="${esc(a.nome || 'Anúncio')}" loading="lazy" draggable="false">`; if (daCasa(a)) return `<a class="ad-slide" href="${a.link}">${img}</a>`; return /^https:\/\//.test(a.link || '') ? `<a class="ad-slide" href="${esc(a.link)}" target="_blank" rel="noopener sponsored">${img}</a>` : `<div class="ad-slide">${img}</div>`; };
        box.innerHTML = `<p class="ad-rot">Publicidade</p><div class="ad-pista">${ads.map(slide).join('')}</div>${ads.length > 1 ? `<div class="ad-pontos">${ads.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`;
        if (ads.length < 2) return;
        const pista = box.querySelector('.ad-pista'), pontos = [...box.querySelectorAll('.ad-pontos i')];
        let i = 0, parado = false;
        pista.addEventListener('scroll', () => { i = Math.max(0, Math.min(ads.length - 1, Math.round(pista.scrollLeft / pista.clientWidth))); pontos.forEach((p, k) => p.classList.toggle('on', k === i)); }, { passive: true });
        ['pointerenter', 'touchstart', 'focusin'].forEach((e) => box.addEventListener(e, () => { parado = true; }, { passive: true }));
        ['pointerleave', 'touchend', 'focusout'].forEach((e) => box.addEventListener(e, () => { parado = false; }, { passive: true }));
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        setInterval(() => { if (!parado && !document.hidden) pista.scrollTo({ left: ((i + 1) % ads.length) * pista.clientWidth, behavior: 'smooth' }); }, 7000);
    }

    // ---------- "Cadastrar minha arena": WhatsApp da administração com a mensagem pronta ----------
    let zapAdmin = '';
    function mensagemCadastro(hora) {
        const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
        return `Olá, Carlos! ${saud}.\nMeu nome é ________ e tenho uma arena/quadra em ________ (cidade).\nGostaria de cadastrar minha arena no Cabeção Arenas para receber as reservas pelo site. Pode me passar as informações e como funciona?\nObrigado!`;
    }
    $('vt-cadastrar').addEventListener('click', () => {
        if (!zapAdmin) return toast('Não consegui abrir o WhatsApp agora. Tente de novo em instantes.', 'erro');
        window.open(A.linkWhats(zapAdmin, mensagemCadastro(new Date().getHours())), '_blank', 'noopener');
    });

    Base.quando(iniciar);
})();
