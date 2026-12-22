// =====================================================================
// base.js — peças comuns do Cabeção Arenas e da Administração
//   Base.ic('pin')                     ícone (o desenho de todos fica aqui)
//   Base.toast('Salvo')                aviso rápido; toast(msg, 'erro') em vermelho
//   Base.abrirSheet(titulo, html, fn)  painel que sobe de baixo (no computador, janela no centro)
//   await Base.confirmar({...})        pergunta de sim ou não dentro da página
//   Base.ligarVideo(seletor)           vídeo mudo de fundo, parado para quem pediu menos animação
// Precisa de js/ui.js (sheets e camisa) e css/cabecao.css.
// =====================================================================
(function () {
    'use strict';
    const ICONES = {
        'plus': '<path d="M12 5v14M5 12h14"/>',
        'minus': '<path d="M5 12h14"/>',
        'search': '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
        'x': '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
        'back': '<path d="M14.5 6l-6 6 6 6"/>',
        'chevron': '<path d="M9.5 6l6 6-6 6"/>',
        'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
        'user': '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>',
        'users': '<circle cx="9" cy="8" r="3.5"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.5 4.6a3.5 3.5 0 0 1 0 6.8M21.2 20a6.2 6.2 0 0 0-3.7-5.7"/>',
        'calendar': '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
        'clock': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
        'wallet': '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10.5h18M16 15h2M6.5 6l8.5-2.5L16.5 6"/>',
        'share': '<path d="M12 3.5v11M8 7.5l4-4 4 4M5.5 12v6.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V12"/>',
        'copy': '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
        'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        'edit': '<path d="M4.5 19.5l1-4.2L16 4.8a2.1 2.1 0 0 1 3 3L8.6 18.4z"/><path d="M14 6.8l3 3"/>',
        'lock': '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
        'eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
        'eye-off': '<path d="M3.5 3.5l17 17M10 6a9.6 9.6 0 0 1 2-.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.7A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
        'trash': '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7M10.3 11v5.5M13.7 11v5.5"/>',
        'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
        'pitch': '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M12 5v14M3 9.5h3v5H3M21 9.5h-3v5h3"/><circle cx="12" cy="12" r="2.4"/>',
        'list': '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="17.5" r="1" fill="currentColor" stroke="none"/>',
        'mail': '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/>',
        'link': '<path d="M10 14a4 4 0 0 0 6 .4l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-6-.4l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
        'logout': '<path d="M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M16 8l4 4-4 4M20 12H10"/>',
        'image': '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>',
        'chat': '<path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4 20l1-4.2A7.5 7.5 0 1 1 20 12.5z"/>',
        'star': '<path d="M12 3.2l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.6l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
        'home': '<path d="M4 11.2L12 4l8 7.2V19a1.5 1.5 0 0 1-1.5 1.5H14.5V15h-5v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
        'doc': '<path d="M14 3.5H7.5A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V7.5z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/>',
        'grid': '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
        'ball': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.4 2.5-1.3 4h-4.2l-1.3-4zM12 3.5v4M15.4 10l4.3-1.2M14.1 14l2.6 3.8M9.9 14l-2.6 3.8M8.6 10L4.3 8.8"/>',
        'reset': '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9M4.5 4.5V9H9"/>',
        'sliders': '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
        'pin': '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
        'zap': '<path d="M4.5 19.5l1.1-3.6A7.8 7.8 0 1 1 8.4 18.6z"/><path d="M9.3 8.6c.2-.4.5-.4.8-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .5-.1.7l-.5.6c.6 1.1 1.5 2 2.7 2.6l.6-.5c.2-.2.5-.2.7-.1l1.4.6c.3.1.4.3.4.5v.5c0 .3 0 .6-.4.8-.6.4-1.5.6-2.6.2-2.3-.9-4.2-2.8-5-5.1-.4-1-.2-1.9.2-2.5z"/>',
        'repeat': '<path d="M17 3.5l3 3-3 3M4 11V9.5a3 3 0 0 1 3-3h13M7 20.5l-3-3 3-3M20 13v1.5a3 3 0 0 1-3 3H4"/>',
        'inbox': '<path d="M4 13.5l2.2-7.2A2 2 0 0 1 8.1 5h7.8a2 2 0 0 1 1.9 1.3l2.2 7.2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"/>',
        'loja': '<path d="M4 9.5l1.5-5h13L20 9.5M4 9.5h16M4 9.5v10h16v-10M9 19.5v-5h6v5"/>',
        'foto': '<rect x="3" y="6" width="18" height="13.5" rx="2.5"/><circle cx="12" cy="12.8" r="3.5"/><path d="M8.5 6l1.2-2h4.6l1.2 2"/>',
        'alerta': '<path d="M12 4l8.8 15.5H3.2z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
        'moeda': '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2s1.1 1.7 2.8 2.1 2.9 1 2.9 2.2-1.2 2.1-2.9 2.1c-1.4 0-2.5-.6-3-1.6M12 6.3v11.4"/>',
        'pix': '<path d="M12 3.2l8.8 8.8-8.8 8.8-8.8-8.8z"/><path d="M7.5 7.7l3 3a2.1 2.1 0 0 0 3 0l3-3M7.5 16.3l3-3a2.1 2.1 0 0 1 3 0l3 3"/>',
        'video': '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/>',
        'escudo': '<path d="M12 3.5l7.5 2.5v5.5c0 4.5-3.1 7.7-7.5 9-4.4-1.3-7.5-4.5-7.5-9V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
        'megafone': '<path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H8l8.5 4v-15L8 8.5H5.5A1.5 1.5 0 0 0 4 10zM8 15.5l1.2 4.5M19.5 10v4"/>',
        't-vestiario': '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M12 3.5v17M9.5 10v1.5M14.5 10v1.5"/>',
        't-bar': '<path d="M6 4h12l-1.4 14.2a2 2 0 0 1-2 1.8H9.4a2 2 0 0 1-2-1.8z"/><path d="M6.6 9h10.8"/>',
        't-estacionamento': '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
        't-churrasqueira': '<path d="M5 11h14a7 7 0 0 1-14 0z"/><path d="M8 20l1.5-3M16 20l-1.5-3M9 3.5c-1 1.5 1 2 0 3.5M13 3.5c-1 1.5 1 2 0 3.5"/>',
        't-colete': '<path d="M8 4L4 7l2 3v10h12V10l2-3-4-3-2 2.5h-4z"/>',
        't-iluminacao': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
        't-wifi': '<path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.4a3 3 0 0 1 4 0"/><circle cx="12" cy="19" r=".8"/>'
    };
    const sprite = document.createElement('div');
    sprite.hidden = true;
    sprite.innerHTML = '<svg aria-hidden="true">' + Object.keys(ICONES).map((k) => '<symbol id="i-' + k + '" viewBox="0 0 24 24">' + ICONES[k] + '</symbol>').join('') + '</svg>';
    document.body.prepend(sprite);

    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, c) => `<svg class="i${c ? ' ' + c : ''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

    function toast(msg, tipo) {
        let cx = $('toasts');
        if (!cx) { cx = document.createElement('div'); cx.id = 'toasts'; cx.className = 'toasts'; cx.setAttribute('role', 'status'); document.body.appendChild(cx); }
        const t = document.createElement('div');
        t.className = 'toast' + (tipo === 'erro' ? ' erro' : '');
        t.textContent = msg;
        cx.replaceChildren(t);
        setTimeout(() => { t.classList.add('saindo'); setTimeout(() => t.remove(), 300); }, tipo === 'erro' ? 4600 : 3000);
    }

    // um painel só por página: o conteúdo é trocado a cada abertura
    function abrirSheet(titulo, html, ligar) {
        let s = $('sheet');
        if (!s) {
            s = document.createElement('div');
            s.id = 'sheet'; s.className = 'sheet hidden'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
            s.innerHTML = '<div class="sheet-fundo" data-fechar></div><div class="sheet-painel" id="sheet-painel"></div>';
            document.body.appendChild(s);
            void s.offsetWidth;
        }
        const p = $('sheet-painel');
        p.innerHTML = `<div class="sheet-alca"></div><div class="sheet-cab"><h2>${titulo}</h2><button type="button" class="icon-btn" data-fechar aria-label="Fechar">${ic('x')}</button></div>${html}`;
        p.scrollTop = 0;
        s.setAttribute('aria-label', p.querySelector('h2').textContent);
        UI.abrirSheet('sheet');
        if (ligar) ligar(p);
        return p;
    }
    const fecharSheet = () => UI.fecharSheet('sheet');

    // devolve true só se a pessoa tocar no botão de confirmar
    function confirmar({ titulo, texto = '', ok = 'Confirmar', nao = 'Voltar', perigo = false }) {
        return new Promise((pronto) => {
            const m = document.createElement('div'), antes = document.activeElement;
            m.className = 'modal'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', titulo);
            m.innerHTML = `<div class="modal-content dialogo"><h2>${esc(titulo)}</h2>${texto ? `<p>${esc(texto)}</p>` : ''}<div class="dialogo-botoes">${nao ? `<button type="button" class="btn btn-secondary" data-r="0">${esc(nao)}</button>` : ''}<button type="button" class="btn ${perigo ? 'btn-perigo' : 'btn-primary'}" data-r="1">${esc(ok)}</button></div></div>`;
            const fim = (v) => { m.remove(); document.removeEventListener('keydown', tecla, true); if (antes && antes.focus) antes.focus(); pronto(v); };
            const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(false); } };
            m.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) fim(b.dataset.r === '1'); else if (e.target === m) fim(false); });
            document.addEventListener('keydown', tecla, true);
            document.body.appendChild(m);
            m.querySelector('[data-r="1"]').focus();
        });
    }

    const ocupado = (b, sim) => { if (!b) return; b.disabled = sim; if (sim) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); };

    function ligarVideo(seletor) {
        const v = document.querySelector(seletor || '.ent-video');
        if (!v) return;
        v.muted = true;
        if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { v.removeAttribute('autoplay'); v.pause(); return; }
        const p = v.play && v.play();
        if (p && p.catch) p.catch(() => {});
    }

    // copia um texto; devolve false se o aparelho não deixar
    async function copiar(t) {
        try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* tenta do jeito antigo */ }
        const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ok */ }
        a.remove(); return ok;
    }
    const fotoSegura = (f) => typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f);
    const logoSeguro = (l) => (fotoSegura(l) || /^https:\/\/[^\s"'<>]+$/.test(l || '') ? l : 'img/simbolo.webp');
    const quando = (cb) => { if (window.fb) cb(); else window.addEventListener('fb-pronto', cb, { once: true }); };

    // banners do próprio Cabeção no carrossel da vitrine (o administrador pode tirar em Anúncios)
    const BANNERS = [
        { id: 'casa-sorteios', nome: 'Cabeção Sorteios Pro', img: 'img/banner-sorteios.webp', link: '../conheca.html' },
        { id: 'casa-arenas', nome: 'Cabeção Arenas', img: 'img/banner-arenas.webp', link: 'apresentacao.html' }
    ];
    window.Base = { BANNERS, $, esc, ic, toast, abrirSheet, fecharSheet, confirmar, ocupado, ligarVideo, copiar, fotoSegura, logoSeguro, quando };
})();
