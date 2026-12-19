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
    const st = { lista: [], busca: '', tipo: '' };
    try { st.busca = new URLSearchParams(location.search).get('q') || ''; } catch (e) { /* ok */ }

    function desenhar() {
        const tipos = [...new Set(st.lista.flatMap((a) => a.tipos || []))].sort();
        $('vt-tipos').innerHTML = tipos.length > 1 ? `<button type="button" class="chip ${!st.tipo ? 'on' : ''}" data-tipo="">Todas</button>` + tipos.map((t) => `<button type="button" class="chip ${st.tipo === t ? 'on' : ''}" data-tipo="${esc(t)}">${esc(t)}</button>`).join('') : '';
        $('vt-tipos').querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => { st.tipo = b.dataset.tipo; desenhar(); });
        const achadas = A.filtrarVitrine(st.lista, st.busca, st.tipo);
        $('vt-contagem').textContent = achadas.length + (achadas.length === 1 ? ' arena' : ' arenas') + (st.busca ? ` para "${st.busca}"` : '');
        $('vt-lista').innerHTML = achadas.length ? achadas.map((a) => `
            <a class="card vt-card" href="reservar.html?a=${encodeURIComponent(a.id)}">
                <div class="vt-card-topo">
                    <img src="${esc(a.logo || '../img/icon-192.png')}" alt="" loading="lazy">
                    <div><h2>${esc(a.nome)}</h2><p class="sub">${ic('pin', 'i-sm')} ${esc(a.cidade || 'Brasil')}</p></div>
                </div>
                ${a.endereco ? `<p class="sub vt-end">${esc(a.endereco)}</p>` : ''}
                <div class="vt-tags">${(a.tipos || []).map((t) => `<span>${esc(t)}</span>`).join('')}<span>${a.quadras} ${a.quadras === 1 ? 'quadra' : 'quadras'}</span></div>
                <div class="vt-card-pe">${a.precoMin ? `<span>a partir de <b>${A.reais(a.precoMin)}</b>/hora</span>` : '<span></span>'}<span class="vt-ver">Ver horários ${ic('right', 'i-sm')}</span></div>
            </a>`).join('') : `<div class="card vazio" style="grid-column:1/-1;">${ic('campo')}<p>${st.lista.length ? 'Nenhuma arena encontrada com essa busca.' : 'Ainda não há arenas cadastradas. Tem uma? Cadastre grátis.'}</p></div>`;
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
    }
    if (window.fb) iniciar(); else window.addEventListener('fb-pronto', iniciar, { once: true });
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
