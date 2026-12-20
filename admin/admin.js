// =====================================================================
// admin.js — Administração do Cabeção (sistema separado do painel das arenas)
// Segurança: nada do painel existe no HTML antes do login; depois de entrar, o acesso só é aceito se o
// banco confirmar que esta conta é a do administrador (leitura de /admin, que só ele consegue fazer).
// Quem não for admin é desconectado na hora. Trava de tentativas, saída por inatividade e mensagem única de erro.
// As regras do Firebase são a proteção de verdade: sem ser admin, nenhuma gravação passa.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
    const dataHora = (ms) => ms ? new Date(Number(ms)).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const ABAS = [['resumo', 'Resumo', 'grafico'], ['arenas', 'Arenas', 'campo'], ['suporte', 'Suporte', 'msg'], ['anuncios', 'Anúncios', 'mega'], ['seguranca', 'Segurança', 'escudo']];
    const st = { novo: false, resultado: null, acessos: {}, aba: 'resumo', user: null, arenas: {}, aprov: {}, suporte: {}, anuncios: {}, ativo: false, fArenas: 'todas', fSup: 'abertos', imagem: '', parar: [] };
    let tToast = 0, tIdle = 0;
    const toast = (m, erro) => { const t = $('toast'); t.textContent = m; t.className = 'toast' + (erro ? ' erro' : ''); clearTimeout(tToast); tToast = setTimeout(() => t.classList.add('hidden'), 3200); };
    const mostrar = (qual) => { ['carregando', 'tela-login'].forEach((id) => $(id).classList.toggle('hidden', id !== qual)); $('raiz').classList.toggle('hidden', !!qual); };

    // ---------- trava de tentativas (5 erros = 10 minutos parado neste aparelho) ----------
    const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ok */ } };
    const ler = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const trancadoAte = () => Number(ler('adm_trava') || 0);
    function falhou() {
        const n = Number(ler('adm_falhas') || 0) + 1; guardar('adm_falhas', String(n));
        if (n >= 5) { guardar('adm_trava', String(Date.now() + 10 * 60000)); guardar('adm_falhas', '0'); }
    }

    // ---------- entrada ----------
    function ligarLogin() {
        const fb = window.fb, erro = (m) => { const e = $('lg-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };
        $('form-login').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            if (trancadoAte() > Date.now()) return erro('Muitas tentativas. Espere alguns minutos.');
            const b = $('lg-ok'); b.disabled = true;
            try { await fb.entrar($('lg-email').value.trim(), $('lg-senha').value); guardar('adm_falhas', '0'); erro(''); }
            catch (e) { falhou(); erro('E-mail ou senha incorretos.'); }
            b.disabled = false; $('lg-senha').value = '';
        });
        $('lg-google').addEventListener('click', async () => {
            if (trancadoAte() > Date.now()) return erro('Muitas tentativas. Espere alguns minutos.');
            try { await fb.google(); erro(''); }
            catch (e) { if (!/popup-closed|cancelled/.test((e && e.code) || '')) erro('Não foi possível entrar.'); }
        });
        fb.aoMudarLogin(async (u) => {
            parar();
            if (!u || u.isAnonymous) { st.user = null; $('raiz').innerHTML = ''; return mostrar('tela-login'); }
            mostrar('carregando');
            // só o administrador consegue ler /admin; qualquer outra conta sai na hora
            try { await fb.ler('admin'); } catch (e) { await fb.sair(); falhou(); mostrar('tela-login'); const m = $('lg-erro'); m.textContent = 'E-mail ou senha incorretos.'; m.classList.remove('hidden'); return; }
            st.user = u; montar(); vigiar(); ouvir();
        });
    }
    // sai sozinho depois de 20 minutos sem mexer
    function vigiar() {
        const zerar = () => { clearTimeout(tIdle); tIdle = setTimeout(() => window.fb.sair(), 20 * 60000); };
        ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((e) => window.addEventListener(e, zerar, { passive: true }));
        zerar();
    }
    function parar() { st.parar.forEach((f) => { try { f(); } catch (e) { /* ok */ } }); st.parar = []; clearTimeout(tIdle); }

    // ---------- dados ao vivo ----------
    function ouvir() {
        const fb = window.fb, rec = () => {
            if (!st.user) return;
            // não apaga o que está sendo digitado quando chega uma atualização do banco
            const ae = document.activeElement;
            if (st.novo || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && $('conteudo') && $('conteudo').contains(ae))) return;
            desenhar();
        };
        const o = (c, k, pos) => { const off = fb.ouvir(c, (v) => { st[k] = pos ? pos(v) : (v || {}); rec(); }); if (typeof off === 'function') st.parar.push(off); };
        o('arenas', 'arenas'); o('arenas_acessos', 'acessos'); o('arenas_aprovadas', 'aprov'); o('suporte', 'suporte'); o('arenas_anuncios', 'anuncios');
        o('arenas_anuncios_ativo', 'ativo', (v) => v === true);
        o('anuncios_sorteio', 'videos'); o('anuncios_sorteio_ativo', 'vativo', (v) => v === true);
        const dia = new Date().toISOString().slice(0, 10); o('metricas/' + dia, 'metricasHoje');
    }

    // ---------- estrutura ----------
    function montar() {
        mostrar('');
        $('raiz').innerHTML = `<div class="layout"><aside class="lateral" aria-label="Menu"><div class="lateral-topo"><img class="topo-logo" src="../arenas/img/icone-192.png" alt=""><div class="topo-txt"><h1>Administração</h1><p>Cabeção</p></div></div>
            <nav class="lateral-nav">${ABAS.map(([k, t, i]) => `<button type="button" data-aba="${k}" class="${k === st.aba ? 'on' : ''}">${ic(i)}${t}<span class="badge-lat hidden" data-b="${k}">0</span></button>`).join('')}</nav>
            <div class="lateral-pe"><button type="button" class="btn btn-cinza" data-sair>${ic('sair')}Sair</button></div></aside>
            <div class="principal"><header class="topo"><img class="topo-logo so-celular" src="../arenas/img/icone-192.png" alt=""><div class="topo-txt"><h1 id="adm-titulo">Resumo</h1><p>Administração do Cabeção</p></div></header>
            <main class="tela" id="conteudo"></main></div>
            <nav class="nav" aria-label="Menu"><div class="nav-in">${ABAS.map(([k, t, i]) => `<button type="button" data-aba="${k}" class="${k === st.aba ? 'on' : ''}">${ic(i)}${t}<span class="badge hidden" data-b="${k}">0</span></button>`).join('')}</div></nav></div>`;
        $('raiz').addEventListener('click', clique);
        desenhar();
    }
    const abertos = () => Object.entries(st.suporte).filter(([, m]) => m && !m.ok);
    const esperando = () => Object.keys(st.arenas).filter((id) => !st.aprov[id]);
    function desenhar() {
        const c = $('conteudo'); if (!c) return;
        document.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('on', b.dataset.aba === st.aba));
        $('adm-titulo').textContent = (ABAS.find((a) => a[0] === st.aba) || [])[1];
        const badges = { suporte: abertos().length };
        document.querySelectorAll('[data-b]').forEach((b) => { const n = badges[b.dataset.b] || 0; b.textContent = n; b.classList.toggle('hidden', !n); });
        const foco = document.activeElement && document.activeElement.id; const y = window.scrollY;
        c.innerHTML = ({ resumo, arenas, suporte, anuncios, seguranca })[st.aba]();
        if (st.aba === 'anuncios') ligarAnuncios();
        if (foco && $(foco)) $(foco).focus(); window.scrollTo(0, y);
    }

    // ---------- telas ----------
    function resumo() {
        const ar = Object.keys(st.arenas), m = st.metricasHoje || {}, nAds = Object.keys(st.anuncios).length;
        const num = (t, v, cls) => `<div class="adm-num card"><small>${t}</small><b class="${cls || ''}">${v}</b></div>`;
        const esp = esperando();
        return `<div class="adm-grade">${num('Arenas', ar.length)}${num('Aprovadas', ar.length - esp.length)}${esp.length ? num('Esperando', esp.length, 'ouro') : ''}${num('Suporte aberto', abertos().length, abertos().length ? 'ouro' : '')}</div>
            <p class="titulo-secao">Carrossel de anúncios</p><div class="card adm-item"><div class="adm-linha"><b>${st.ativo ? 'Ligado' : 'Desligado'}</b><span class="adm-tag ${st.ativo ? 'ok' : ''}">${nAds} anúncio${nAds === 1 ? '' : 's'}</span></div></div>
            <p class="titulo-secao">Cabeção Sorteios Pro, hoje</p><div class="adm-grade">${num('Aberturas', m.abertura || 0)}${num('Cadastros', m.cadastro || 0)}${num('Sorteios', m.sorteio || 0)}${num('Assinar (Pro)', m.pro_assinar || 0)}</div>
            ${esp.length ? `<p class="titulo-secao">Arenas esperando aprovação</p>${esp.slice(0, 5).map((id) => itemArena(id)).join('')}` : ''}`;
    }
    function itemArena(id) {
        const a = st.arenas[id] || {}, ok = !!st.aprov[id], nq = Object.keys(a.quadras || {}).length;
        const fone = a.whats ? `<a class="btn btn-cinza" href="${A.linkWhats(a.whats, 'Olá! Aqui é do Cabeção Arenas sobre a ' + (a.nome || 'sua arena') + '.')}" target="_blank" rel="noopener">${ic('zap')}WhatsApp</a>` : '';
        return `<div class="card adm-item ${ok ? '' : 'pend'}"><div class="adm-linha"><h3>${esc(a.nome || 'Sem nome')}</h3><span class="adm-tag ${ok ? 'ok' : 'esp'}">${ok ? 'Aprovada' : 'Esperando'}</span></div>
            <p>${esc([a.cidade, a.endereco].filter(Boolean).join(' · ') || 'Sem endereço')}</p>
            <p class="dica">${nq} quadra${nq === 1 ? '' : 's'}${a.whats ? ' · ' + esc(A.formatarFone(a.whats)) : ''} · criada em ${dataHora(a.criadoEm)}</p>
            <div class="btns btns-2">${ok ? `<button type="button" class="btn btn-cinza" data-revogar="${esc(id)}">Tirar da vitrine</button>` : `<button type="button" class="btn btn-verde" data-aprovar="${esc(id)}">${ic('check')}Aprovar</button>`}${fone}</div>
            ${(st.acessos[id] || {}).email ? `<p class="dica">Acesso: ${esc(st.acessos[id].email)} · <button type="button" class="link-btn" data-redefinir="${esc(id)}">Enviar link de nova senha</button></p>` : ''}
            <p class="dica"><a href="../arenas/reservar.html?a=${encodeURIComponent(id)}" target="_blank" rel="noopener">Abrir a página da arena</a> · <button type="button" class="link-btn" data-copiar-link="${esc(id)}">Copiar link de reservas</button></p></div>`;
    }
    function arenas() {
        const ids = Object.keys(st.arenas).sort((x, y) => (Number(st.arenas[y].criadoEm) || 0) - (Number(st.arenas[x].criadoEm) || 0));
        const vis = ids.filter((id) => st.fArenas === 'todas' || (st.fArenas === 'aprovadas' ? st.aprov[id] : !st.aprov[id]));
        const chip = (k, t) => `<button type="button" class="chip ${st.fArenas === k ? 'on' : ''}" data-farenas="${k}">${t}</button>`;
        return `<div class="adm-linha"><div class="chips" style="margin:0;">${chip('esperando', 'Esperando')}${chip('aprovadas', 'Aprovadas')}${chip('todas', 'Todas')}</div><button type="button" class="btn btn-verde btn-peq" data-novo>${ic('plus', 'i-sm')}Nova arena</button></div>
            ${st.resultado ? resultadoHtml() : st.novo ? formNovo() : ''}<div style="margin-top:14px;">${vis.length ? vis.map(itemArena).join('') : '<p class="dica">Nenhuma arena aqui.</p>'}</div>`;
    }
    function suporte() {
        const todos = Object.entries(st.suporte).filter(([, m]) => m).sort((x, y) => (y[1].em || 0) - (x[1].em || 0));
        const vis = todos.filter(([, m]) => (st.fSup === 'abertos' ? !m.ok : st.fSup === 'resolvidos' ? m.ok : true));
        const chip = (k, t) => `<button type="button" class="chip ${st.fSup === k ? 'on' : ''}" data-fsup="${k}">${t}</button>`;
        const lista = vis.map(([id, m]) => {
            const tel = (String(m.texto || '').match(/WhatsApp:\s*([0-9()\s+-]{10,20})/) || [])[1];
            const ehCad = /^QUERO CADASTRAR/.test(m.texto || '');
            return `<div class="card adm-item ${m.ok ? 'feito' : 'pend'}"><div class="adm-linha"><h3>${esc(m.de || 'Sem nome')}</h3><span class="adm-tag ${ehCad ? 'esp' : ''}">${ehCad ? 'Cadastro de arena' : esc(m.racha || 'Mensagem')}</span></div>
                <p class="dica">${dataHora(m.em)}${m.email ? ' · ' + esc(m.email) : ''}</p><div class="adm-pre">${esc(m.texto)}</div>
                <div class="btns btns-2">${tel ? `<a class="btn btn-cinza" href="${A.linkWhats(tel.replace(/\D/g, ''), 'Olá! Aqui é do Cabeção.')}" target="_blank" rel="noopener">${ic('zap')}Responder</a>` : ''}${m.ok ? '' : `<button type="button" class="btn btn-verde" data-resolver="${esc(id)}">${ic('check')}Resolvido</button>`}<button type="button" class="btn btn-cinza" data-apagar-sup="${esc(id)}">Apagar</button></div></div>`;
        }).join('');
        return `<div class="chips" style="margin-top:0;">${chip('abertos', 'Abertos')}${chip('resolvidos', 'Resolvidos')}${chip('todos', 'Todos')}</div><div style="margin-top:14px;">${lista || '<p class="dica">Nada por aqui.</p>'}</div>`;
    }
    function anuncios() {
        const itens = Object.entries(st.anuncios).sort((a, b) => (a[1].criado || 0) - (b[1].criado || 0));
        return `<p class="titulo-secao" style="margin-top:0;">Carrossel na vitrine</p>
            <div class="card"><label class="adm-sel"><input type="checkbox" id="a-ativo" ${st.ativo ? 'checked' : ''}><span>Ligado (aparece na vitrine)</span></label><p class="dica" style="padding:0 14px 12px;">Desligado, nada aparece para o público. Banner 1200 x 400 (3 para 1). Cada anúncio fica uns 7 segundos.</p></div>
            <p class="titulo-secao">Novo anúncio</p><div class="card" style="padding:14px;">
                <div class="campo" style="margin-top:0;"><label for="a-nome">Anunciante</label><input id="a-nome" maxlength="60"></div>
                <div class="campo"><label for="a-link">Link ao tocar (opcional, começa com https://)</label><input id="a-link" maxlength="300" inputmode="url"></div>
                <div class="campo"><label for="a-dias">Dias no ar (0 = sem fim)</label><input id="a-dias" type="number" min="0" max="365" value="30"></div>
                <input type="file" id="a-arq" accept="image/*" class="hidden">
                <div id="a-previa" class="vt-ads" style="margin-top:12px;">${st.imagem ? `<img src="${st.imagem}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<div class="ad-vazio"><b>Escolha o banner</b><small>1200 x 400</small></div>'}</div>
                <div id="a-erro" class="erro hidden" role="alert"></div>
                <div class="btns btns-2"><button type="button" class="btn btn-cinza" id="a-escolher">Escolher imagem</button><button type="button" class="btn btn-verde" id="a-publicar">Publicar</button></div></div>
            <p class="titulo-secao">No ar</p>${itens.length ? itens.map(([id, a]) => `<div class="card adm-item"><div class="vt-ads" style="margin:0 0 10px;"><img src="${esc(a.img)}" alt="" style="width:100%;height:100%;object-fit:cover"></div><b>${esc(a.nome || 'Sem nome')}</b><p class="dica">${a.ate ? 'Até ' + new Date(a.ate).toLocaleDateString('pt-BR') + (a.ate < Date.now() ? ' (vencido)' : '') : 'Sem data para acabar'}${a.link ? ' · ' + esc(a.link) : ''}</p><div class="btns"><button type="button" class="btn btn-cinza" data-tirar="${esc(id)}">Tirar do ar</button></div></div>`).join('') : '<p class="dica">Nenhum anúncio ainda.</p>'}
            <p class="titulo-secao">Vídeo antes do sorteio (Cabeção Sorteios)</p>
            <div class="card"><label class="adm-sel"><input type="checkbox" id="v-ativo" ${st.vativo ? 'checked' : ''}><span>Ligado (passa um vídeo ao apertar Sortear)</span></label><p class="dica" style="padding:0 14px 12px;">Com um só vídeo, é sempre ele. Com vários, passa um de cada vez, na ordem, e volta ao primeiro. O jogador pode pular depois de 5 segundos.</p></div>
            <div class="card" style="padding:14px;margin-top:10px;">
                <div class="campo" style="margin-top:0;"><label for="v-nome">Nome do anunciante</label><input id="v-nome" maxlength="60"></div>
                <div class="campo"><label for="v-url">Link do vídeo (https://..., arquivo .mp4)</label><input id="v-url" maxlength="300" inputmode="url"></div>
                <div id="v-erro" class="erro hidden" role="alert"></div>
                <div class="btns"><button type="button" class="btn btn-verde" id="v-publicar">Adicionar vídeo</button></div></div>
            ${Object.entries(st.videos || {}).sort((a, b) => (a[1].criado || 0) - (b[1].criado || 0)).map(([id, a], i) => `<div class="card adm-item"><b>${i + 1}. ${esc(a.nome || 'Sem nome')}</b><p class="dica" style="word-break:break-all">${esc(a.url)}</p><div class="btns"><button type="button" class="btn btn-cinza" data-tirar-video="${esc(id)}">Tirar</button></div></div>`).join('') || '<p class="dica">Nenhum vídeo ainda.</p>'}`;
    }
    function seguranca() {
        const u = st.user || {};
        return `<div class="card adm-item"><h3>Conta desta sessão</h3><p>${esc(u.email || '')}</p><p class="dica">Último acesso: ${dataHora(Number(u.metadata && new Date(u.metadata.lastSignInTime).getTime()))}</p></div>
            <div class="card adm-item"><h3>Como esta área é protegida</h3>
                <p>O banco só aceita gravação desta conta. Qualquer outra conta que tente entrar é desconectada na hora.</p>
                <p>Cinco senhas erradas travam o login por 10 minutos neste aparelho.</p>
                <p>A sessão fecha sozinha depois de 20 minutos sem uso.</p>
                <p>A página não aparece em nenhum link e pede para os buscadores a ignorarem.</p></div>
            <div class="btns"><button type="button" class="btn btn-cinza" data-sair>${ic('sair')}Sair agora</button></div>`;
    }


    // ---------- nova arena + acesso do dono ----------
    const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
    const gerarSenha = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789'; let o = ''; const v = new Uint32Array(8); crypto.getRandomValues(v); v.forEach((n) => { o += c[n % c.length]; }); return o; };
    function formNovo() {
        const campo = (id, rot, extra = '') => `<div class="campo"><label for="${id}">${rot}</label><input id="${id}" ${extra}></div>`;
        return `<div class="card adm-item" style="margin-top:12px;"><h3>Nova arena e acesso</h3>
            ${campo('n-nome', 'Nome da arena', 'maxlength="60"')}${campo('n-cidade', 'Cidade/UF', 'maxlength="60" placeholder="Morada Nova/CE"')}${campo('n-whats', 'WhatsApp da arena (com DDD)', 'inputmode="tel" maxlength="20"')}
            <div class="linha-2">${campo('n-quadra', 'Primeira quadra', 'maxlength="40" value="Quadra 1"')}${campo('n-preco', 'Preço da hora (R$)', 'inputmode="decimal" value="100"')}</div>
            ${campo('n-email', 'E-mail do dono (será o login)', 'type="email" autocapitalize="none" autocomplete="off"')}
            <div class="campo"><label for="n-senha">Senha inicial</label><div class="adm-linha" style="flex-wrap:nowrap;"><input id="n-senha" style="flex:1;min-width:0;" value="${gerarSenha()}" autocomplete="off"><button type="button" class="btn btn-cinza btn-peq" data-gerar>Gerar outra</button></div></div>
            <div id="n-erro" class="erro hidden" role="alert"></div>
            <div class="btns btns-2"><button type="button" class="btn btn-cinza" data-novo-cancelar>Cancelar</button><button type="button" class="btn btn-verde" id="n-criar">Criar arena e acesso</button></div></div>`;
    }
    const raiz = () => location.origin + location.pathname.replace(/admin\/.*$/, '');
    const linkReservas = (id) => raiz() + 'arenas/reservar.html?a=' + encodeURIComponent(id);
    const copiar = (txt, ok) => (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast(ok || 'Copiado')).catch(() => toast('Não consegui copiar', true));
    function textoAcesso(r) {
        const link = location.origin + location.pathname.replace(/admin\/.*$/, '') + 'arenas/painel.html';
        return `Olá! A ${r.nome} já está no Cabeção Arenas.\n\nPara gerenciar os horários e as reservas, entre aqui:\n${link}\n\nE-mail: ${r.email}\nSenha: ${r.senha}\n\nO link de reservas para mandar aos seus clientes (no grupo, na bio, no cartão):\n${linkReservas(r.id)}\n\nDepois de entrar, troque a senha em "Arena e quadras", no fim da página. O e-mail não muda.`;
    }
    function resultadoHtml() {
        const r = st.resultado;
        return `<div class="card adm-item pend" style="margin-top:12px;"><h3>Arena criada e aprovada</h3><p>Mande o acesso para o dono. A senha só aparece agora.</p><div class="adm-pre">${esc(textoAcesso(r))}</div>
            <p class="dica" style="margin-top:10px">Link de reservas da arena (para os clientes):</p><div class="adm-pre" style="white-space:normal;word-break:break-all">${esc(linkReservas(r.id))}</div>
            <div class="btns" style="margin-top:8px"><button type="button" class="btn btn-cinza" data-copiar-link="${esc(r.id)}">${ic('copy')}Copiar link de reservas</button></div>
            <div class="btns btns-2"><button type="button" class="btn btn-cinza" data-copiar-acesso>${ic('copy')}Copiar</button>${r.whats ? `<a class="btn btn-verde" href="${A.linkWhats(r.whats, textoAcesso(r))}" target="_blank" rel="noopener">${ic('zap')}Enviar no WhatsApp</a>` : ''}</div>
            <div class="btns"><button type="button" class="btn btn-cinza" data-fechar-resultado>Pronto</button></div></div>`;
    }
    async function criarArena() {
        const v = (id) => ($(id).value || '').trim(), erro = (m) => { const e = $('n-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };
        const nome = v('n-nome'), cidade = v('n-cidade'), whats = A.normalizarFone($('n-whats').value), email = v('n-email').toLowerCase(), senha = $('n-senha').value;
        const preco = parseFloat(v('n-preco').replace(',', '.'));
        if (nome.length < 3) return erro('Digite o nome da arena.');
        if (!whats) return erro('Digite o WhatsApp da arena com DDD.');
        if (!(preco > 0)) return erro('Digite o preço da hora.');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro('O e-mail do dono não é válido.');
        if (senha.length < 6) return erro('A senha precisa de pelo menos 6 caracteres.');
        const b = $('n-criar'); b.disabled = true; erro('');
        let uid;
        try { uid = await window.fb.criarAcesso(email, senha); }
        catch (e) { b.disabled = false; return erro(/email-already-in-use/.test(e && e.code) ? 'Esse e-mail já tem conta. Use outro e-mail.' : /weak/.test(e && e.code) ? 'Senha fraca. Use outra.' : 'Não consegui criar o acesso agora.'); }
        let id = slug(nome); if (id.length < 3) id = 'arena'; if (st.arenas[id]) id += '-' + Math.random().toString(36).slice(2, 5);
        const func = {}; for (let d = 0; d < 7; d++) func[d] = { abre: '08:00', fecha: '23:00', fechado: false };
        const arena = { dono: uid, nome, cidade, whats, endereco: '', duracao: 60, funcionamento: func, quadras: { q1: { nome: v('n-quadra') || 'Quadra 1', tipo: 'Society', preco, ativa: true } }, aceitaPedidos: true, diasAntecedencia: 14, criadoEm: Date.now() };
        try {
            await window.fb.mudarVarios({ ['arenas/' + id]: arena, ['arenas_de/' + uid + '/' + id]: true, ['arenas_acessos/' + id]: { email, uid, criado: Date.now() }, ['arenas_aprovadas/' + id]: { em: Date.now() } });
            st.novo = false; st.resultado = { id, nome, email, senha, whats }; desenhar(); toast('Arena criada');
        } catch (e) { b.disabled = false; erro('O login foi criado, mas a arena não gravou (' + (e && e.code || 'erro') + '). Publique as regras novas do banco.'); }
    }

    // ---------- ações ----------
    const fazer = (p, ok) => p.then(() => ok && toast(ok)).catch(() => toast('Sem permissão ou sem internet.', true));
    function clique(e) {
        const t = e.target.closest('button,a,[data-aba]'); if (!t) return;
        const d = t.dataset, fb = window.fb;
        if (d.aba) { st.aba = d.aba; desenhar(); window.scrollTo(0, 0); }
        else if (d.sair !== undefined) fb.sair();
        else if (d.farenas) { st.fArenas = d.farenas; desenhar(); }
        else if (d.fsup) { st.fSup = d.fsup; desenhar(); }
        else if (d.novo !== undefined) { st.novo = true; st.resultado = null; desenhar(); }
        else if (d.novoCancelar !== undefined) { st.novo = false; desenhar(); }
        else if (d.gerar !== undefined) $('n-senha').value = gerarSenha();
        else if (t.id === 'n-criar') criarArena();
        else if (d.fecharResultado !== undefined) { st.resultado = null; desenhar(); }
        else if (d.copiarLink) copiar(linkReservas(d.copiarLink), 'Link copiado');
        else if (d.copiarAcesso !== undefined) { (navigator.clipboard ? navigator.clipboard.writeText(textoAcesso(st.resultado)) : Promise.reject()).then(() => toast('Copiado')).catch(() => toast('Não consegui copiar', true)); }
        else if (d.redefinir) { const em = (st.acessos[d.redefinir] || {}).email; if (em && confirm('Enviar para ' + em + ' um link para criar outra senha?')) fb.esqueci(em).then(() => toast('Link enviado')).catch(() => toast('Não consegui enviar agora', true)); }
        else if (d.aprovar) fazer(fb.gravar('arenas_aprovadas/' + d.aprovar, { em: Date.now() }), 'Arena aprovada');
        else if (d.revogar) { if (confirm('Tirar esta arena da vitrine? Os pedidos pelo link param.')) fazer(fb.apagar('arenas_aprovadas/' + d.revogar).then(() => fb.apagar('arenas_vitrine/' + d.revogar)), 'Arena tirada da vitrine'); }
        else if (d.resolver) fazer(fb.gravar('suporte/' + d.resolver + '/ok', true), 'Marcado como resolvido');
        else if (d.apagarSup) { if (confirm('Apagar esta mensagem?')) fazer(fb.apagar('suporte/' + d.apagarSup), 'Apagada'); }
        else if (d.tirarVideo) { if (confirm('Tirar este vídeo?')) fazer(fb.apagar('anuncios_sorteio/' + d.tirarVideo), 'Vídeo tirado'); }
        else if (d.tirar) { if (confirm('Tirar este anúncio do ar?')) fazer(fb.apagar('arenas_anuncios/' + d.tirar), 'Anúncio tirado'); }
    }
    function reduzir(arq) {
        return new Promise((ok, falha) => {
            const url = URL.createObjectURL(arq), img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const r = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0;
                if (r > 3) { sw = img.height * 3; sx = (img.width - sw) / 2; } else { sh = img.width / 3; sy = (img.height - sh) / 2; }
                const f = Math.min(1, 1200 / sw), cv = document.createElement('canvas');
                cv.width = Math.round(sw * f); cv.height = Math.round(sh * f);
                cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
                let q = 0.82, out = cv.toDataURL('image/jpeg', q);
                while (out.length > 200000 && q > 0.3) { q -= 0.08; out = cv.toDataURL('image/jpeg', q); }
                out.length > 200000 ? falha(new Error('grande')) : ok(out);
            };
            img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('foto')); };
            img.src = url;
        });
    }
    function ligarAnuncios() {
        const fb = window.fb, erro = (m) => { const e = $('a-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };
        $('a-ativo').onchange = (e) => fazer(fb.gravar('arenas_anuncios_ativo', e.target.checked), e.target.checked ? 'Carrossel ligado' : 'Carrossel desligado');
        $('v-ativo').onchange = (e) => fazer(fb.gravar('anuncios_sorteio_ativo', e.target.checked), e.target.checked ? 'Vídeo do sorteio ligado' : 'Vídeo do sorteio desligado');
        $('v-publicar').onclick = async () => {
            const e = $('v-erro'), url = $('v-url').value.trim();
            if (!/^https:\/\/.{4,}/.test(url)) { e.textContent = 'O link precisa começar com https://'; e.classList.remove('hidden'); return; }
            try { await fb.gravar('anuncios_sorteio/' + A.idNovo(), { url: url.slice(0, 300), nome: $('v-nome').value.trim().slice(0, 60), criado: Date.now() }); toast('Vídeo adicionado'); }
            catch (x) { e.textContent = 'Sem permissão.'; e.classList.remove('hidden'); }
        };
        $('a-escolher').onclick = () => $('a-arq').click();
        $('a-arq').onchange = async (e) => {
            const arq = e.target.files && e.target.files[0]; e.target.value = ''; if (!arq) return;
            try { st.imagem = await reduzir(arq); $('a-previa').innerHTML = `<img src="${st.imagem}" alt="" style="width:100%;height:100%;object-fit:cover">`; erro(''); }
            catch (x) { st.imagem = ''; erro('Não consegui usar essa imagem. Tente outra.'); }
        };
        $('a-publicar').onclick = async () => {
            const link = $('a-link').value.trim(), dias = Math.max(0, Math.min(365, parseInt($('a-dias').value, 10) || 0));
            if (!st.imagem) return erro('Escolha a imagem do banner.');
            if (link && !/^https:\/\/.{3,}/.test(link)) return erro('O link precisa começar com https://');
            const d = { img: st.imagem, nome: $('a-nome').value.trim().slice(0, 60), criado: Date.now() };
            if (link) d.link = link.slice(0, 300);
            if (dias) d.ate = Date.now() + dias * 86400000;
            try { await fb.gravar('arenas_anuncios/' + A.idNovo(), d); st.imagem = ''; toast('Anúncio no ar'); }
            catch (x) { erro('Sem permissão.'); }
        };
    }

    const iniciar = () => { mostrar('carregando'); ligarLogin(); };
    if (window.fb) iniciar(); else window.addEventListener('fb-pronto', iniciar, { once: true });
})();
