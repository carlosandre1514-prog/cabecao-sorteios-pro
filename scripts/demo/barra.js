// Só da demonstração: botão preto na lateral (volta ao menu), endereço padrão de cada página e avisos no lugar
// do que sairia do aparelho (WhatsApp, pagamento, instalação). Entra antes de tudo, no <head>.
(function () {
    const pasta = document.currentScript.src.replace(/demo\/barra\.js.*$/, '');
    const guardar = (v) => { try { sessionStorage.setItem('demo_ir', JSON.stringify(v)); } catch (e) { /* ok */ } };
    let ir = null;
    try { ir = JSON.parse(sessionStorage.getItem('demo_ir') || 'null'); sessionStorage.removeItem('demo_ir'); } catch (e) { /* ok */ }
    const aqui = location.pathname;
    if (!ir || !aqui.endsWith(ir.pagina) || Date.now() - ir.em > 20000) ir = null;

    // endereço: o que o link pediu, ou o exemplo padrão da página
    let busca = location.search || (ir && ir.busca) || '';
    if (/reservar\.html$/.test(aqui) && !/[?&]a=/.test(busca)) busca = '?a=arena-cabecao';
    if (/presenca\.html$/.test(aqui) && !/[?&]c=/.test(busca)) busca = '?c=RACHA234';
    if (/ao-vivo\.html$/.test(aqui) && !/[?&]c=/.test(busca)) busca = '?c=PLACAR23';
    const marca = location.hash || (ir && ir.marca) || '';
    if (busca !== location.search || marca !== location.hash) { try { history.replaceState(null, '', aqui + busca + marca); } catch (e) { /* ok */ } }

    const gratis = /gratis=1/.test(busca);   // o app de quem não é Pro

    // avisos
    let caixa = null, some = 0;
    const aviso = window.demoAviso = (t) => {
        if (!caixa) { caixa = document.createElement('div'); caixa.setAttribute('role', 'status'); caixa.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:2147483000;max-width:420px;margin:0 auto;padding:14px 18px;border-radius:14px;background:#101312;color:#fff;font:600 15px/1.4 Archivo,system-ui,sans-serif;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.45)'; }
        caixa.textContent = 'Demonstração: ' + t; document.body.appendChild(caixa); clearTimeout(some); some = setTimeout(() => caixa.remove(), 3600);
    };
    const foraDaqui = (u) => {
        const h = String(u || '');
        if (/wa\.me|whatsapp/i.test(h)) return 'aqui abre o WhatsApp com a mensagem pronta.';
        if (/^mailto:/i.test(h)) return 'aqui abre o e-mail.';
        if (/^tel:/i.test(h)) return 'aqui abre o telefone.';
        if (/\.apk/i.test(h)) return 'aqui baixa o aplicativo para Android.';
        if (/^intent:/i.test(h)) return 'aqui abre o aplicativo.';
        if (/maps|goo\.gl/i.test(h)) return 'aqui abre o mapa.';
        return 'aqui abre outro site.';
    };
    window.open = (u) => { if (u && !/^https?:|^mailto:|^tel:/i.test(u)) { location.href = u; return window; } aviso(foraDaqui(u)); return { closed: false, close() {}, focus() {}, location: {} }; };
    try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) { /* ok */ }
    const buscar = window.fetch && window.fetch.bind(window);
    window.fetch = (u, o) => {
        let alvo; try { alvo = new URL(typeof u === 'string' ? u : u.url || u.href, location.href); } catch (e) { return Promise.reject(e); }
        if (alvo.origin === location.origin) return buscar(u, o);
        if (/anuncios_sorteio_ativo/.test(alvo.pathname)) return Promise.resolve(new Response(String(gratis), { status: 200 }));
        // sem plano: passam os vídeos de amostra, para ver como o anúncio funciona
        if (/anuncios_sorteio\.json/.test(alvo.pathname) && gratis) return Promise.resolve(new Response(JSON.stringify(Object.fromEntries([['Cada um confirma', 'Toque no seu nome e pronto.'], ['Times iguais na hora', 'O sorteio equilibra pelas estrelas de cada um.'], ['Quem pagou, quem deve', 'O caixa do racha fica pronto com o Pro.']].map(([titulo, texto], i) => ['a' + i, { url: pasta.replace(/^http:/, 'https:') + 'img/anuncios/' + (i + 1) + '.mp4', titulo, texto, criado: i + 1 }]))), { status: 200 }));
        const pago = /\/checkout/.test(alvo.pathname) && o && o.body;
        const corpo = !pago ? null : /"cpf"/.test(o.body) ? { url: 'https://www.asaas.com/' } : { precisaCpf: true };
        return Promise.resolve(new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    };
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented) return;
        let u; try { u = new URL(a.href, location.href); } catch (x) { return; }
        if (u.origin !== location.origin || a.hasAttribute('download')) { e.preventDefault(); aviso(a.hasAttribute('download') ? 'aqui baixa o arquivo.' : foraDaqui(a.href)); return; }
        if (u.pathname === location.pathname && u.search === location.search) return;
        guardar({ pagina: u.pathname, busca: u.search, marca: u.hash, em: Date.now() });
        if (a.target === '_blank') { e.preventDefault(); location.href = a.href; }
    }, false);

    // botão da lateral e toques que o menu pediu (abrir uma aba, um painel)
    const pronto = () => {
        const b = document.createElement('a'); b.href = pasta + 'menu.html'; b.setAttribute('aria-label', 'Voltar para o menu da demonstração');
        b.style.cssText = 'position:fixed;left:0;top:64%;z-index:2147482000;display:grid;place-items:center;width:32px;height:56px;border-radius:0 12px 12px 0;background:rgba(16,19,18,.86);color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.35)';
        b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>';
        document.body.appendChild(b);
        const fila = (ir && ir.toques) || []; let vezes = 0;
        const tocar = () => {
            if (!fila.length || vezes++ > 60) return;
            const el = [...document.querySelectorAll(fila[0])].find((x) => x.offsetParent !== null);
            if (el && (vezes > 6 || fila.length < ir.toques.length)) { fila.shift(); vezes = 4; el.click(); return setTimeout(tocar, 500); }
            setTimeout(tocar, 120);
        };
        ir && (ir.toques = fila.slice()); tocar();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pronto); else pronto();
})();
