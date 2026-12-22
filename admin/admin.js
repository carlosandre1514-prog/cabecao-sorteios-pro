// =====================================================================
// admin.js — Administração do projeto Cabeção (Sorteios Pro e Arenas)
//   Resumo · Sorteios (assinantes, preços, recebimento, links, dados legais) · Arenas · Suporte · Anúncios
// Segurança: nada do painel existe no HTML antes do login; depois de entrar, o acesso só é aceito se o
// banco confirmar que esta conta é a do administrador (leitura de /admin, que só ele consegue fazer).
// Quem não for é desconectado na hora. Trava de tentativas, saída por inatividade e mensagem única de erro.
// As regras do Firebase são a proteção de verdade: sem ser admin, nenhuma gravação passa.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast, abrirSheet, fecharSheet, confirmar, ocupado, fotoSegura } = window.Base;
    const DIA = 864e5, R = (v) => A.reais(v).replace(',00', ''), n1 = (v) => Number(v || 0).toLocaleString('pt-BR'), diaBR = (ms) => new Date(Number(ms)).toLocaleDateString('pt-BR');
    const plural = (n, um, varios) => `${n1(n)} ${n === 1 ? um : varios}`;
    const ABAS = [['resumo', 'Resumo', 'home'], ['sorteios', 'Sorteios', 'ball'], ['arenas', 'Arenas', 'pitch'], ['suporte', 'Suporte', 'chat'], ['anuncios', 'Anúncios', 'megafone']];
    const st = { user: null, aba: 'resumo', secao: '', arenas: {}, aprov: {}, acessos: {}, suporte: {}, anuncios: {}, ativo: false, videos: {}, vativo: false, conf: {}, planos: null, metricas: {}, usos: {}, fArenas: '', fSup: 'abertos', fAn: 'arenas', serie: 'abertura', parar: [] };
    let fb = null, tIdle = 0, sujo = false;
    const ehPC = () => window.matchMedia('(min-width: 960px)').matches;
    const falhou = (e) => toast(/permission/i.test(String(e && (e.code || e.message))) ? 'O banco não deixou. Publique as regras novas do Firebase.' : 'Não deu certo. Confira a internet.', 'erro');
    const fazer = (p, ok) => p.then(() => { if (ok) toast(ok); return true; }).catch((e) => { falhou(e); return false; });
    const mostrar = (qual) => { ['carregando', 'tela-login', 'raiz'].forEach((id) => $(id).classList.toggle('hidden', id !== qual)); };
    const vazio = (i, t, p, extra = '') => `<div class="card"><div class="vazio">${ic(i)}<h3>${t}</h3><p>${p}</p>${extra}</div></div>`;
    const copiar = async (t, ok) => { const foi = await Base.copiar(t); toast(foi ? ok : 'Não consegui copiar', foi ? '' : 'erro'); };

    // ---------- trava de tentativas (5 erros = 10 minutos parado neste aparelho) ----------
    const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ok */ } };
    const ler = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const trancado = () => Number(ler('adm_trava') || 0) > Date.now();
    function errou() {
        const n = Number(ler('adm_falhas') || 0) + 1; guardar('adm_falhas', String(n));
        if (n >= 5) { guardar('adm_trava', String(Date.now() + 6e5)); guardar('adm_falhas', '0'); }
    }

    // ---------- entrada ----------
    function ligarLogin() {
        const erro = (m) => { $('lg-erro').textContent = m; $('lg-erro').classList.toggle('hidden', !m); };
        $('form-login').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            if (trancado()) return erro('Muitas tentativas. Espere alguns minutos.');
            ocupado($('lg-ok'), true);
            try { await fb.entrar($('lg-email').value.trim(), $('lg-senha').value); guardar('adm_falhas', '0'); erro(''); }
            catch (e) { errou(); erro('E-mail ou senha incorretos.'); }
            ocupado($('lg-ok'), false); $('lg-senha').value = '';
        });
        $('lg-google').addEventListener('click', async () => {
            if (trancado()) return erro('Muitas tentativas. Espere alguns minutos.');
            try { await fb.google(); erro(''); } catch (e) { if (!/popup-closed|cancelled/.test((e && e.code) || '')) erro('Não foi possível entrar.'); }
        });
        fb.aoMudarLogin(async (u) => {
            parar();
            if (!u || u.isAnonymous) { st.user = null; st.vende = undefined; $('raiz').innerHTML = ''; return mostrar('tela-login'); }
            mostrar('carregando');
            // só o administrador consegue ler /admin; qualquer outra conta sai na hora
            let adm;
            try { adm = await fb.ler('admin'); } catch (e) { await fb.sair(); errou(); mostrar('tela-login'); return erro('E-mail ou senha incorretos.'); }
            st.user = u;
            // prende o administrador ao ID desta conta, não só ao e-mail
            if (!adm || !adm.uid) fb.mudarVarios({ 'admin/uid': u.uid, 'admin/email': String(u.email || '').trim(), 'configuracoes/admin_email': null }).catch(() => {});
            montar(); vigiar(); ouvir();
        });
    }
    // sai sozinho depois de 20 minutos sem mexer
    const zerar = () => { clearTimeout(tIdle); if (st.user) tIdle = setTimeout(() => fb.sair(), 12e5); };
    const vigiar = zerar;
    ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((e) => window.addEventListener(e, zerar, { passive: true }));
    function parar() { st.parar.forEach((f) => { try { f(); } catch (e) { /* ok */ } }); st.parar = []; clearTimeout(tIdle); }

    // ---------- dados ao vivo ----------
    const dias14 = () => window.Logica.ultimosDias(14).reverse();
    function ouvir() {
        const o = (caminho, k, pos) => { const off = fb.ouvir(caminho, (v) => { st[k] = pos ? pos(v) : v || {}; if (st.user) atualizar(k); }); if (typeof off === 'function') st.parar.push(off); };
        o('arenas', 'arenas'); o('arenas_acessos', 'acessos'); o('arenas_aprovadas', 'aprov'); o('suporte', 'suporte'); o('arenas_anuncios', 'anuncios'); o('anuncios_sorteio', 'videos'); o('configuracoes', 'conf');
        o('arenas_anuncios_ativo', 'ativo', (v) => v !== false); o('anuncios_sorteio_ativo', 'vativo', (v) => v !== false);
        o('planos', 'planos', (v) => v); o('vendedor', 'vende');
        carregarUso(); st.parar.push(((t) => () => clearInterval(t))(setInterval(carregarUso, 3e5)));
    }
    async function carregarUso() {
        const d = dias14();
        try { [st.metricas, st.usos] = await Promise.all([fb.lerEntre('metricas', d[0], d[13]), fb.lerEntre('metricas_ativos', d[0], d[13])]); } catch (e) { return; }
        if (st.user && st.aba === 'resumo') desenhar();
    }
    // o que cada tela mostra: só redesenha se o dado que mudou aparece nela (e não apaga o que está sendo digitado)
    const USA = { resumo: ['arenas', 'aprov', 'suporte', 'planos'], sorteios: ['conf', 'planos', 'vende'], arenas: ['arenas', 'aprov', 'acessos'], suporte: ['suporte'], anuncios: ['anuncios', 'ativo', 'videos', 'vativo'] };
    function atualizar(k) { selos(); if (USA[st.aba].includes(k) && !sujo) desenhar(); }

    // ---------- estrutura e navegação ----------
    const abertos = () => Object.entries(st.suporte).filter(([, m]) => m && !m.ok);
    const esperando = () => Object.keys(st.arenas).filter((id) => !st.aprov[id]);
    function montar() {
        $('raiz').innerHTML = `<div class="painel"><nav class="menu" aria-label="Menu da administração">
                <div class="menu-marca"><img src="../img/marca.webp" alt=""><span>Administração</span></div>
                <div class="menu-itens">${ABAS.map(([k, t, i]) => `<button type="button" data-aba="${k}">${ic(i)}<span>${t}</span><b class="menu-n hidden" data-n="${k}">0</b></button>`).join('')}</div>
                <div class="menu-pe"><button type="button" data-conta>${ic('escudo')}<span>Conta e segurança</span></button></div></nav>
            <div class="principal"><header class="topo gramado liso"><img src="../img/marca.webp" alt=""><div class="topo-txt"><h1 id="titulo"></h1><p>Projeto Cabeção</p></div><button type="button" class="icon-btn" data-conta aria-label="Conta e segurança">${ic('escudo')}</button></header>
                <main id="conteudo"></main></div></div>`;
        $('raiz').querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => ir(b.dataset.aba); });
        $('raiz').querySelectorAll('[data-conta]').forEach((b) => { b.onclick = conta; });
        mostrar('raiz'); lerEndereco();
    }
    async function podeSair() { return !sujo || await confirmar({ titulo: 'Sair sem salvar?', texto: 'O que você mudou nesta tela ainda não foi salvo.', ok: 'Sair sem salvar', nao: 'Continuar aqui', perigo: true }); }
    async function ir(aba, secao = '') { if (!await podeSair()) return; sujo = false; const alvo = '#' + aba + (secao ? '-' + secao : ''); if (location.hash === alvo) lerEndereco(); else location.hash = alvo; }
    window.addEventListener('hashchange', () => { if (st.user) { fecharSheet(); lerEndereco(); } });
    function lerEndereco() {
        const [, aba, secao = ''] = /^#([a-z]+)(?:-([a-z]+))?$/.exec(location.hash) || [], ordem = ABAS.map(([k]) => k), nova = ordem.includes(aba) ? aba : 'resumo';
        const jeito = nova !== st.aba ? (ordem.indexOf(nova) > ordem.indexOf(st.aba) ? 'frente' : 'volta') : secao && !st.secao ? 'frente' : !secao && st.secao ? 'volta' : 'lado', mudou = nova !== st.aba || secao !== st.secao;
        st.aba = nova; st.secao = secao; sujo = false;
        document.querySelectorAll('[data-aba]').forEach((b) => { const on = b.dataset.aba === nova; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
        $('titulo').textContent = ABAS.find(([k]) => k === nova)[1];
        selos(); desenhar();
        if (!mudou) return;
        window.scrollTo(0, 0); const c = $('conteudo'); c.dataset.jeito = ''; void c.offsetWidth; c.dataset.jeito = jeito; clearTimeout(lerEndereco.t); lerEndereco.t = setTimeout(() => { c.dataset.jeito = ''; }, 500);
    }
    function selos() { const n = { suporte: abertos().length, arenas: esperando().length }; document.querySelectorAll('[data-n]').forEach((b) => { const v = n[b.dataset.n] || 0; b.textContent = v; b.classList.toggle('hidden', !v); }); }
    function desenhar() { const c = $('conteudo'); if (c) TELAS[st.aba](c); }
    const cada = (c, s, f) => c.querySelectorAll(s).forEach((b) => { b.onclick = () => f(b); });
    const chips = (nome, atual, lista) => `<div class="chips adm-chips">${lista.map(([k, t]) => `<button type="button" class="chip ${atual === k ? 'on' : ''}" data-${nome}="${k}">${t}</button>`).join('')}</div>`;

    // ---------- conta e segurança ----------
    function conta() {
        const u = st.user || {}, em = u.metadata && u.metadata.lastSignInTime;
        abrirSheet('Conta e segurança', `<p class="rotulo">Conectado como</p><p class="cf-email">${esc(u.email || '')}</p>${em ? `<p class="subtext">Entrou em ${new Date(em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>` : ''}
            <div class="campo"><span class="rotulo">Aparência</span><div class="seg">${[['auto', 'Automática'], ['claro', 'Clara'], ['escuro', 'Escura']].map(([v, t]) => `<button type="button" data-tema-op="${v}" class="${window.Tema.preferencia() === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
            <h3 class="lista-rotulo">Como esta área é protegida</h3><ul class="adm-prot"><li>${ic('check')}O banco só aceita gravação desta conta. Outra conta que tente entrar é desconectada na hora.</li><li>${ic('check')}Cinco senhas erradas travam a entrada por 10 minutos neste aparelho.</li><li>${ic('check')}A sessão fecha sozinha depois de 20 minutos sem uso.</li><li>${ic('check')}Esta página não aparece em nenhum link público nem nos buscadores.</li></ul>
            <div class="sheet-acoes"><button type="button" class="btn btn-perigo" id="ct-sair">${ic('logout')}Sair agora</button></div>`, (p) => { p.querySelector('#ct-sair').onclick = () => { fecharSheet(); fb.sair(); }; });
    }

    // =================================================================== RESUMO
    const SERIES = [['abertura', 'Aberturas do app'], ['cadastro', 'Cadastros'], ['sorteio', 'Sorteios'], ['presenca_visita', 'Visitas às listas'], ['ao_vivo_visita', 'Placar ao vivo'], ['pro_assinar', 'Cliques em Assinar']];
    const NOMES = { abertura: 'Aberturas do app', cadastro: 'Novos cadastros', sorteio: 'Sorteios feitos', imagem_times: 'Imagens dos times enviadas', lista_copiada: 'Listas copiadas', campeonato_iniciado: 'Campeonatos iniciados', campeonato_finalizado: 'Campeonatos finalizados', resumo_imagem: 'Resumos enviados em imagem', resumo_texto: 'Resumos copiados em texto', visual_salvo: 'Rachas personalizados', presenca_criada: 'Listas de presença criadas', presenca_enviada: 'Listas enviadas no grupo', presenca_visita: 'Visitas à lista de presença', presenca_resposta: 'Respostas na lista', presenca_convidado_add: 'Convidados postos no elenco', presenca_paguei: 'Jogadores que avisaram que pagaram', presenca_pago: 'Pagamentos confirmados', presenca_pix_copiado: 'Pix copiados na lista', presenca_removido: 'Tirados da lista', presenca_cta: 'Cliques em criar racha (lista)', ao_vivo_ligado: 'Placares ao vivo ligados', ao_vivo_visita: 'Visitas ao placar ao vivo', ao_vivo_cta: 'Cliques em criar racha (placar)', limite_jogadores: 'Bateram no limite de jogadores', pro_aberto: 'Abriram a tela do Pro', pro_assinar: 'Clicaram em Assinar', pro_pix_copiado: 'Copiaram a chave Pix', pro_comprovante: 'Enviaram comprovante', abriu_offline: 'Abriram sem internet', teste_iniciado: 'Começaram o teste grátis', pro_assinar_anual: 'Assinar: anual', pro_assinar_trimestral: 'Assinar: trimestral', pro_assinar_mensal: 'Assinar: mensal', caixa_aberto: 'Abriram o caixa', caixa_lancamento: 'Lançamentos no caixa', caixa_cobranca: 'Cobranças enviadas', caixa_diarias_lista: 'Diárias puxadas da lista' };
    // quem está com o Pro valendo e quanto isso dá por mês (o plano trimestral e o anual são divididos)
    function assinantes() {
        const m = (st.conf && st.conf.monetizacao) || {}, agora = Date.now(), porMes = { mensal: Number(m.preco_mensal) || 0, trimestral: (Number(m.preco_trimestral) || 0) / 3, anual: (Number(m.preco_anual) || 0) / 12 };
        const lista = Object.entries(st.planos || {}).filter(([, p]) => p && typeof p === 'object').map(([uid, p]) => ({ uid, ...p, vale: !!p.ativo && (!p.ate || Number(p.ate) > agora) })).sort((a, b) => (Number(a.ate) || 9e15) - (Number(b.ate) || 9e15));
        const ativos = lista.filter((p) => p.vale);
        return { lista, ativos, vencendo: ativos.filter((p) => p.ate && p.ate - agora < 7 * DIA), mes: ativos.reduce((s, p) => s + (porMes[p.plano] || 0), 0) };
    }
    const TELAS = {};
    TELAS.resumo = (c) => {
        const d = dias14(), val = (k, dia) => Number((st.metricas[dia] || {})[k]) || 0, soma = (k, de, ate) => d.slice(de, ate).reduce((s, x) => s + val(k, x), 0);
        const usoHoje = Object.keys(st.usos[d[13]] || {}).length, uso7 = new Set(d.slice(7).flatMap((x) => Object.keys(st.usos[x] || {}))).size;
        const pontos = d.map((x) => [x, val(st.serie, x)]), teto = Math.max(1, ...pontos.map((p) => p[1])), agora7 = soma(st.serie, 7, 14), antes7 = soma(st.serie, 0, 7), dif = antes7 ? Math.round((agora7 - antes7) / antes7 * 100) : null;
        const funil = [['Abriram o app', soma('abertura', 7, 14)], ['Viram a tela do Pro', soma('pro_aberto', 7, 14)], ['Tocaram em Assinar', soma('pro_assinar', 7, 14)]], as = assinantes(), esp = esperando(), sup = abertos();
        const todos = [...new Set([...Object.keys(NOMES), ...d.flatMap((x) => Object.keys(st.metricas[x] || {}))])].map((k) => [k, val(k, d[13]), soma(k, 7, 14), soma(k, 0, 14)]).filter((l) => l[3]);
        c.innerHTML = `<section class="tot gramado"><p>Pessoas usando o Sorteios hoje</p><strong>${n1(usoHoje)}</strong>
                <dl><div><dt>Em 7 dias</dt><dd>${n1(uso7)}</dd></div><div><dt>Assinantes Pro</dt><dd>${st.planos ? n1(as.ativos.length) : '–'}</dd></div><div><dt>Arenas no ar</dt><dd>${n1(Object.keys(st.arenas).length - esp.length)}</dd></div></dl></section>
            <div class="miolo adm-res">
                ${esp.length || sup.length ? `<section class="adm-fazer"><h2>Precisa de você</h2><div class="lista">
                    ${esp.length ? `<button type="button" class="lista-item" data-ir="arenas">${ic('pitch')}<span class="li-txt"><span class="li-titulo">${plural(esp.length, 'arena esperando', 'arenas esperando')} aprovação</span><span class="li-sub">${esc(esp.slice(0, 2).map((id) => st.arenas[id].nome || id).join(', '))}</span></span>${ic('chevron', 'li-seta')}</button>` : ''}
                    ${sup.length ? `<button type="button" class="lista-item" data-ir="suporte">${ic('chat')}<span class="li-txt"><span class="li-titulo">${plural(sup.length, 'mensagem', 'mensagens')} no suporte</span><span class="li-sub">${esc(sup.sort((a, b) => (b[1].em || 0) - (a[1].em || 0)).slice(0, 2).map(([, m]) => m.de || 'Sem nome').join(', '))}</span></span>${ic('chevron', 'li-seta')}</button>` : ''}</div></section>` : ''}
                <section class="card adm-graf"><h2>Uso em 14 dias</h2>${chips('serie', st.serie, SERIES)}
                    <p class="adm-lido" id="adm-lido"><b>${n1(agora7)}</b> nos últimos 7 dias${dif === null ? '' : `, ${dif === 0 ? 'igual aos' : `${dif > 0 ? '+' : ''}${dif}% sobre os`} 7 anteriores`}</p>
                    <div class="adm-eixo" aria-hidden="true"><span>${n1(teto)}</span><span>${n1(Math.round(teto / 2))}</span></div>
                    <div class="barras">${pontos.map(([x, v]) => `<button type="button" data-ponto="${x}" aria-label="${A.dataBR(x)}: ${n1(v)}"><span style="height:${(v / teto * 100).toFixed(1)}%"></span></button>`).join('')}</div>
                    <div class="barras-eixo"><span>${A.dataBR(d[0]).replace(/^\S+, /, '')}</span><span>${A.dataBR(d[7]).replace(/^\S+, /, '')}</span><span>hoje</span></div></section>
                <section class="card"><h2>Do app à assinatura, 7 dias</h2>${funil.map(([t, v], i) => `<div class="cx-q"><p><b>${t}</b><span>${n1(v)}${i && funil[i - 1][1] ? ` <small>${Math.round(v / funil[i - 1][1] * 100)}% do passo anterior</small>` : ''}</span></p><div class="barra"><i style="width:${(v / Math.max(1, funil[0][1]) * 100).toFixed(1)}%"></i></div></div>`).join('')}
                    ${st.planos ? `<p class="subtext adm-equiv">Assinantes de hoje equivalem a <b>${R(as.mes)}</b> por mês, pelos preços atuais.</p>` : ''}</section>
                <details class="card adm-todos"><summary><h2>Todos os números</h2>${ic('chevron')}</summary><div class="adm-tab"><table><thead><tr><th>Evento</th><th>Hoje</th><th>7 dias</th><th>14 dias</th></tr></thead><tbody>${todos.map(([k, a, b, t]) => `<tr><td>${esc(NOMES[k] || k)}</td><td>${n1(a)}</td><td>${n1(b)}</td><td>${n1(t)}</td></tr>`).join('') || '<tr><td colspan="4">Sem dados ainda.</td></tr>'}</tbody></table></div><p class="dica">Contadores anônimos, sem nome nem e-mail de ninguém.</p></details>
            </div>`;
        const aberto = TELAS.resumo.aberto, det = c.querySelector('details'); det.open = !!aberto; det.ontoggle = () => { TELAS.resumo.aberto = det.open; };
        cada(c, '[data-ir]', (b) => ir(b.dataset.ir));
        const rolado = TELAS.resumo.x || 0, fita = c.querySelector('.adm-chips'); fita.scrollLeft = rolado;
        cada(c, '[data-serie]', (b) => { TELAS.resumo.x = fita.scrollLeft; st.serie = b.dataset.serie; desenhar(); });
        cada(c, '[data-ponto]', (b) => { c.querySelectorAll('[data-ponto]').forEach((y) => y.classList.toggle('on', y === b)); $('adm-lido').innerHTML = `<b>${n1(val(st.serie, b.dataset.ponto))}</b> em ${A.dataBR(b.dataset.ponto, true)}`; });
    };

    // =================================================================== SORTEIOS
    const SEC = [['assinantes', 'star', 'Assinantes do Pro'], ['precos', 'moeda', 'Preços e limites'], ['receber', 'wallet', 'Recebimento'], ['links', 'link', 'Links do app'], ['legal', 'doc', 'Dados do responsável']];
    const campo = (id, rot, v, extra = '', dica = '') => `<div class="campo"><label for="${id}">${rot}</label><input type="text" id="${id}" value="${esc(v == null ? '' : v)}" autocomplete="off" ${extra}>${dica ? `<small class="dica">${dica}</small>` : ''}</div>`;
    const virgula = (v) => Number(v).toFixed(2).replace('.', ','), num = (v) => { const n = parseFloat(String(v).replace(/\.(?=\d{3})/g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN; };
    const mon = () => (st.conf && st.conf.monetizacao) || {};
    const RESUMO_SEC = {
        assinantes: () => { const a = assinantes(); return !st.planos ? 'Liberar e consultar pelo ID' : `${plural(a.ativos.length, 'ativo', 'ativos')}${a.vencendo.length ? `, ${a.vencendo.length} ${a.vencendo.length === 1 ? 'vence' : 'vencem'} em 7 dias` : ''}`; },
        precos: () => { const m = mon(); return m.ativo === false ? 'Cobrança desligada' : `${R(m.preco_mensal || 9.9)} mês, ${R(m.preco_trimestral || 26.9)} trimestre, ${R(m.preco_anual || 79.9)} ano`; },
        receber: () => (mon().checkout_api ? 'Pix e cartão pelo Asaas' : mon().link_checkout ? 'Link de pagamento' : mon().chave_pix ? 'Pix manual' : 'Nada configurado'),
        links: () => (((st.conf || {}).divulgacao || {}).url_publica || 'Endereço padrão').replace(/^https?:\/\//, ''),
        legal: () => ((st.conf || {}).legal || {}).responsavel || 'Usando o texto padrão'
    };
    TELAS.sorteios = (c) => {
        const pc = ehPC(), sec = SEC.some(([k]) => k === st.secao) ? st.secao : pc ? 'assinantes' : '';
        const menu = `<nav class="cf-menu"><div class="lista">${SEC.map(([k, i, t]) => `<button type="button" class="lista-item ${k === sec ? 'on' : ''}" data-sec="${k}">${ic(i)}<span class="li-txt"><span class="li-titulo">${t}</span><span class="li-sub">${esc(RESUMO_SEC[k]())}</span></span>${ic('chevron', 'li-seta')}</button>`).join('')}</div>
            <a class="btn cf-ver" href="../index.html" target="_blank" rel="noopener">${ic('eye')}Abrir o app</a></nav>`;
        c.innerHTML = `<div class="miolo cf">${pc || !sec ? menu : ''}${sec ? `<section class="cf-tela"><header>${pc ? '' : `<button type="button" class="icon-btn" data-sec="" aria-label="Voltar">${ic('back')}</button>`}<h2>${SEC.find(([k]) => k === sec)[2]}</h2></header><div class="cf-corpo" id="cf-corpo"></div></section>` : ''}</div>`;
        cada(c, '[data-sec]', (b) => ir('sorteios', b.dataset.sec));
        if (sec) SECOES[sec]($('cf-corpo'));
    };
    // tela com formulário: grava só os campos dela, um a um (não apaga o que não aparece aqui).
    // Vai para configuracoes/, que é público; com barra na frente ("/admin/cpf") vai para o caminho exato
    function formulario(c, html, montarDados) {
        c.innerHTML = `<form novalidate>${html}<div id="fm-erro" class="aviso-faixa perigo hidden" role="alert"></div><div class="cf-salvar"><button type="submit" class="btn btn-primary">Salvar</button></div></form>`;
        const f = c.querySelector('form'), b = f.querySelector('[type=submit]');
        f.addEventListener('input', () => { sujo = true; });
        f.onsubmit = async (e) => {
            e.preventDefault();
            const v = (id) => String($(id).value || '').trim(), r = montarDados(v), er = $('fm-erro');
            er.classList.toggle('hidden', typeof r !== 'string'); if (typeof r === 'string') { er.textContent = r; return; }
            ocupado(b, true);
            if (await fazer(fb.mudarVarios(Object.fromEntries(Object.entries(r).map(([k, x]) => [k[0] === '/' ? k.slice(1) : 'configuracoes/' + k, x]))), 'Salvo. Vale na próxima vez que o app abrir.')) { sujo = false; desenhar(); } else ocupado(b, false);
        };
    }
    const link = (v) => !v || /^https:\/\/[^\s"'<>]{4,}$/i.test(v);
    const SECOES = {
        assinantes(c) {
            const a = assinantes(), nome = { mensal: 'Mensal', trimestral: 'Trimestral', anual: 'Anual', vitalicio: 'Sem prazo' }, vencidos = a.lista.filter((p) => !p.vale);
            const linha = (p) => `<button type="button" class="lista-item" data-uid="${esc(p.uid)}">${ic('star')}<span class="li-txt"><span class="li-titulo">${nome[p.plano] || 'Pro'}, conta ${esc(p.uid.slice(0, 6))}</span><span class="li-sub">${p.ate ? (p.vale ? 'Até ' : 'Venceu em ') + diaBR(p.ate) : 'Não vence'}${p.origem ? ', ' + (p.origem === 'manual' ? 'por você' : 'pelo ' + esc(p.origem === 'asaas' ? 'Asaas' : p.origem)) : ''}</span></span>${p.vale && p.ate && p.ate - Date.now() < 7 * DIA ? '<span class="selo aviso">Vencendo</span>' : ic('chevron', 'li-seta')}</button>`;
            c.innerHTML = `<button type="button" class="btn btn-primary cf-cheio adm-lib" id="as-novo">${ic('plus')}Liberar o Pro para alguém</button>
                ${!st.planos ? '<p class="aviso-faixa ouro">Para ver a lista de assinantes aqui, publique as regras novas do Firebase. Liberar e consultar pelo ID já funciona.</p>' : a.ativos.length ? `<dl class="adm-dl"><div><dt>Ativos</dt><dd>${a.ativos.length}</dd></div><div><dt>Vencem em 7 dias</dt><dd>${a.vencendo.length}</dd></div><div><dt>Por mês, em média</dt><dd>${R(a.mes)}</dd></div></dl><div class="lista">${a.ativos.map(linha).join('')}</div>` : vazio('star', 'Ninguém no Pro ainda', 'Quem pagar pelo app aparece aqui sozinho.')}
                ${vencidos.length ? `<h3 class="lista-rotulo">Vencidos</h3><div class="lista">${vencidos.map(linha).join('')}</div>` : ''}`;
            $('as-novo').onclick = () => liberar('');
            cada(c, '[data-uid]', (b) => liberar(b.dataset.uid));
        },
        precos(c) {
            const m = mon();
            formulario(c, `<label class="liga" style="margin:0"><span><b>Cobrança ligada</b><small>Desligada, todo mundo usa tudo de graça</small></span><input type="checkbox" class="chk-presenca" id="p-ativo"${m.ativo !== false ? ' checked' : ''}><span class="switch"></span></label>
                <div class="adm-3">${campo('p-mensal', 'Mensal (R$)', virgula(m.preco_mensal ?? 9.9), 'inputmode="decimal"')}${campo('p-trim', 'Trimestral (R$)', virgula(m.preco_trimestral ?? 26.9), 'inputmode="decimal"')}${campo('p-anual', 'Anual (R$)', virgula(m.preco_anual ?? 79.9), 'inputmode="decimal"')}</div>
                ${campo('p-teste', 'Dias de teste grátis', m.dias_teste ?? 7, 'inputmode="numeric"', 'Zero desliga o teste.')}
                <div class="linha-2">${campo('p-jog', 'Jogadores no grátis', m.limite_jogadores_gratis ?? 25, 'inputmode="numeric"')}${campo('p-hist', 'Campeonatos no grátis', m.limite_historico_gratis ?? 3, 'inputmode="numeric"')}</div>`, (v) => {
                const p = [num(v('p-mensal')), num(v('p-trim')), num(v('p-anual'))], q = ['p-teste', 'p-jog', 'p-hist'].map((k) => Math.round(num(v(k))));
                if (p.some((x) => !(x > 0))) return 'Os três preços precisam ser maiores que zero.';
                if (q.some((x) => !(x >= 0)) || q[0] > 60 || q[1] < 1) return 'Confira os dias de teste (até 60) e os limites do plano grátis.';
                return { 'monetizacao/ativo': $('p-ativo').checked, 'monetizacao/preco_mensal': p[0], 'monetizacao/preco_trimestral': p[1], 'monetizacao/preco_anual': p[2], 'monetizacao/dias_teste': q[0], 'monetizacao/limite_jogadores_gratis': q[1], 'monetizacao/limite_historico_gratis': q[2] };
            });
        },
        receber(c) {
            const m = mon();
            formulario(c, `${campo('r-api', 'Pagamento automático (Pix e cartão)', m.checkout_api, 'inputmode="url" placeholder="https://...workers.dev/checkout"', 'Endereço do robô do Asaas no Cloudflare. Com ele, o Pro libera sozinho depois do pagamento.')}
                ${campo('r-link', 'Link de pagamento (reserva)', m.link_checkout, 'inputmode="url" placeholder="https://"', 'Usado só se o automático estiver vazio.')}
                ${campo('r-zap', 'WhatsApp do suporte', m.whatsapp_suporte ? A.formatarFone(m.whatsapp_suporte) : '', 'inputmode="tel" placeholder="(88) 99999-9999"', 'Recebe os comprovantes e os pedidos de cadastro de arena.')}
                <h3 class="lista-rotulo">Pix manual</h3><p class="subtext">Aparece no app quando não há pagamento automático. Você confere o comprovante e libera o Pro.</p>${campo('r-pix', 'Chave Pix', m.chave_pix, 'maxlength="80"', 'Quem vai pagar vê esta chave. Se usar uma, prefira a aleatória ou o e-mail, não o CPF.')}${campo('r-nome', 'Nome que aparece no Pix', m.nome_pix, 'maxlength="40"')}`, (v) => {
                const zap = v('r-zap') ? A.normalizarFone(v('r-zap')) : '';
                if (!link(v('r-api')) || !link(v('r-link'))) return 'Os endereços precisam começar com https://';
                if (v('r-api') && !/\/checkout\/?$/.test(v('r-api'))) return 'O endereço do pagamento automático termina em /checkout.';
                if (v('r-zap') && !zap) return 'Confira o WhatsApp (DDD e número).';
                return { 'monetizacao/checkout_api': v('r-api'), 'monetizacao/link_checkout': v('r-link'), 'monetizacao/whatsapp_suporte': zap, 'monetizacao/chave_pix': v('r-pix'), 'monetizacao/nome_pix': v('r-nome') };
            });
        },
        links(c) {
            const d = (st.conf || {}).divulgacao || {};
            formulario(c, `${campo('l-url', 'Endereço público do app', d.url_publica || raiz(), 'inputmode="url"', 'As listas de presença e o placar ao vivo saem com este endereço.')}${campo('l-loja', 'Destino do botão "Criar meu racha grátis"', d.link, 'inputmode="url" placeholder="https://"', 'Aparece para quem abre a lista ou o placar. Vazio, abre o app no navegador.')}`, (v) => {
                if (!link(v('l-url')) || !link(v('l-loja'))) return 'Os endereços precisam começar com https://';
                return { 'divulgacao/url_publica': v('l-url') || null, 'divulgacao/link': v('l-loja') || null };
            });
        },
        legal(c) {
            const l = (st.conf || {}).legal || {};
            const q = st.vende || {};
            formulario(c, `<p class="subtext">A lei do comércio eletrônico (Decreto 7.962/2013) pede que quem compra veja nome, CPF ou CNPJ, endereço e contato de quem vende.</p>
                ${campo('g-nome', 'Nome ou razão social', l.responsavel, 'maxlength="120"', 'Aparece nos Termos, na Privacidade e na tela de compra.')}${campo('g-mail', 'E-mail de contato e de privacidade', l.email, 'maxlength="120" inputmode="email"', 'Aparece nos mesmos lugares.')}
                <h3 class="lista-rotulo">Só na tela de compra do Pro</h3>${campo('g-cpf', 'CPF', q.cpf, 'maxlength="14" inputmode="numeric" class="escondido"', 'Só vê quem tem conta e abre a tela do plano. Não fica no código, nas páginas abertas nem no Google.')}<button type="button" class="btn btn-sm" id="g-ver" aria-pressed="false">Mostrar CPF</button>
                ${campo('g-end', 'Endereço', q.endereco || l.endereco, 'maxlength="200" placeholder="Rua, número, cidade/UF, CEP"', 'Aparece junto do CPF.')}
                <h3 class="lista-rotulo">Quando tiver empresa ou MEI</h3>${campo('g-doc', 'CNPJ', l.documento, 'maxlength="20" inputmode="numeric"', 'É público. Ao salvar um CNPJ, o CPF sai do ar sozinho.')}`, (v) => {
                if (v('g-mail') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('g-mail'))) return 'O e-mail não é válido.';
                const cpf = v('g-cpf') && documento(v('g-cpf'), 11); if (cpf === null) return 'Confira o CPF: algum número não bate.';
                const doc = v('g-doc') && documento(v('g-doc'), 14); if (doc === null) return 'Confira o CNPJ: ele tem 14 números. O CPF vai no campo dele, mais acima.';
                const end = v('g-end'), r = { 'legal/responsavel': v('g-nome') || null, 'legal/documento': doc || null, 'legal/endereco': null, 'legal/email': v('g-mail') || null };
                // ainda não chegou do banco e o campo está vazio: não apaga o que já estava salvo
                if (st.vende !== undefined || cpf || end) Object.assign(r, { '/vendedor/cpf': doc ? null : cpf || null, '/vendedor/endereco': end || null, 'legal/na_compra': cpf || end ? true : null });
                return r;
            });
            $('g-ver').onclick = () => { const some = $('g-cpf').classList.toggle('escondido'); $('g-ver').textContent = some ? 'Mostrar CPF' : 'Esconder CPF'; $('g-ver').setAttribute('aria-pressed', String(!some)); };
        }
    };
    // CPF (11) ou CNPJ (14) com os dígitos conferidos e a pontuação certa; null quando não é válido
    function documento(txt, tam) {
        const n = String(txt).replace(/\D/g, ''), cpf = n.length === 11;
        if (n.length !== tam || /^(\d)\1+$/.test(n)) return null;
        const digito = (t) => { let s = 0, p = 2; for (let i = t - 1; i >= 0; i--) { s += n[i] * p; p = !cpf && p === 9 ? 2 : p + 1; } return s % 11 < 2 ? 0 : 11 - s % 11; };
        if (digito(n.length - 2) !== +n[n.length - 2] || digito(n.length - 1) !== +n[n.length - 1]) return null;
        return cpf ? n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    }
    // liberar, renovar ou tirar o Pro de uma conta (o ID vem na mensagem do comprovante)
    function liberar(uid) {
        const p = (st.planos || {})[uid];
        abrirSheet(uid ? 'Assinante' : 'Liberar o Pro', `<form novalidate>${uid ? `<p class="rotulo">ID da conta</p><p class="cf-email adm-id">${esc(uid)}</p>` : campo('lb-uid', 'ID da conta', '', 'autocapitalize="none" spellcheck="false" maxlength="128"', 'Vem na mensagem do comprovante e nas mensagens do suporte.')}
            <p id="lb-hoje" class="aviso-faixa" style="margin-top:14px">${uid ? 'Consultando…' : 'Cole o ID para ver o plano atual.'}</p>
            <div class="campo"><label for="lb-plano">Dar mais</label><select id="lb-plano"><option value="mensal">1 mês (31 dias)</option><option value="trimestral">3 meses (92 dias)</option><option value="anual">1 ano (366 dias)</option><option value="vitalicio">Sem prazo</option></select><small class="dica">Soma ao tempo que a pessoa ainda tem.</small></div>
            <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="lb-ok">Liberar</button>${p && p.ativo ? '<button type="button" class="btn btn-perigo" id="lb-tirar">Tirar o Pro desta conta</button>' : ''}</div></form>`, (el) => {
            const q = (s) => el.querySelector(s), lerUid = () => { const u = uid || q('#lb-uid').value.trim(); return /^[A-Za-z0-9_-]{6,128}$/.test(u) ? u : ''; };
            let atual = null;
            const consultar = async () => {
                const u = lerUid(); if (!u) { q('#lb-hoje').textContent = 'Cole o ID para ver o plano atual.'; return; }
                try { atual = await fb.ler('planos/' + u); q('#lb-hoje').textContent = !atual || !atual.ativo ? 'Hoje esta conta está no plano grátis.' : atual.ate ? (atual.ate > Date.now() ? 'Hoje é Pro até ' : 'O Pro venceu em ') + diaBR(atual.ate) + '.' : 'Hoje é Pro sem prazo.'; } catch (e) { q('#lb-hoje').textContent = 'Não consegui consultar agora.'; }
            };
            if (uid) consultar(); else q('#lb-uid').onchange = consultar;
            q('form').onsubmit = async (e) => {
                e.preventDefault();
                const u = lerUid(), plano = q('#lb-plano').value; if (!u) return toast('Cole o ID da conta', 'erro');
                ocupado(q('#lb-ok'), true); await consultar();
                const renovou = !!(atual && atual.ativo && (!atual.ate || atual.ate > Date.now())), dados = { ativo: true, plano, origem: 'manual' };
                if (plano !== 'vitalicio') dados.ate = Math.max(Date.now(), renovou && atual.ate ? Number(atual.ate) : 0) + { mensal: 31, trimestral: 92, anual: 366 }[plano] * DIA;
                if (!await fazer(fb.gravar('planos/' + u, dados), 'Pro liberado' + (dados.ate ? ' até ' + diaBR(dados.ate) : ' sem prazo'))) return ocupado(q('#lb-ok'), false);
                if (window.Painel) { const m = mon(), valor = Number({ mensal: m.preco_mensal ?? 9.9, trimestral: m.preco_trimestral ?? 26.9, anual: m.preco_anual ?? 79.9 }[plano]) || 0; Painel.ev('assinatura', { plano, valor, status: renovou ? 'renovada' : 'ativa', origem: 'manual', expira_em: dados.ate ? new Date(dados.ate).toISOString() : undefined }, { usuario: u }); }
                fecharSheet();
            };
            if (q('#lb-tirar')) q('#lb-tirar').onclick = async () => { if (await confirmar({ titulo: 'Tirar o Pro?', texto: 'A conta volta para o plano grátis agora. Nada do racha é apagado.', ok: 'Tirar o Pro', perigo: true }) && await fazer(fb.mudar('planos/' + uid, { ativo: false }), 'Pro retirado')) fecharSheet(); };
        });
    }

    // =================================================================== ARENAS
    const raiz = () => location.origin + location.pathname.replace(/admin\/.*$/, ''), linkReservas = (id) => raiz() + 'arenas/reservar.html?a=' + encodeURIComponent(id);
    TELAS.arenas = (c) => {
        const ids = Object.keys(st.arenas).sort((x, y) => (Number(st.arenas[y].criadoEm) || 0) - (Number(st.arenas[x].criadoEm) || 0)), esp = esperando(), filtro = st.fArenas || (esp.length ? 'esperando' : 'todas');
        const vis = ids.filter((id) => filtro === 'todas' || (filtro === 'aprovadas') === !!st.aprov[id]);
        c.innerHTML = `<div class="miolo"><div class="adm-barra">${chips('f', filtro, [['esperando', `Esperando (${esp.length})`], ['aprovadas', `No ar (${ids.length - esp.length})`], ['todas', 'Todas']])}<button type="button" class="btn btn-primary" id="ar-nova">${ic('plus')}Nova arena</button></div>
            ${vis.length ? `<div class="lista adm-arenas">${vis.map((id) => { const a = st.arenas[id] || {}, ok = !!st.aprov[id], nq = Object.keys(a.quadras || {}).length;
                return `<div class="lista-item" data-a="${esc(id)}" role="button" tabindex="0"><img src="${esc(fotoSegura(a.logo) ? a.logo : '../arenas/img/simbolo.webp')}" alt=""><span class="li-txt"><span class="li-titulo">${esc(a.nome || 'Sem nome')}</span><span class="li-sub">${esc(a.cidade || 'Sem cidade')}, ${plural(nq, 'quadra', 'quadras')}</span></span>${ok ? `<span class="selo bom">No ar</span>${ic('chevron', 'li-seta')}` : `<button type="button" class="btn btn-primary btn-sm" data-aprovar="${esc(id)}">Aprovar</button>`}</div>`; }).join('')}</div>`
            : vazio('pitch', filtro === 'esperando' ? 'Nenhuma arena esperando' : 'Nenhuma arena aqui', 'Quando alguém pedir cadastro pelo WhatsApp, crie a arena e o acesso por aqui.')}</div>`;
        cada(c, '[data-f]', (b) => { st.fArenas = b.dataset.f; desenhar(); });
        $('ar-nova').onclick = novaArena;
        c.querySelectorAll('[data-aprovar]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); aprovar(b.dataset.aprovar, b); }; });
        c.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => verArena(b.dataset.a); b.onkeydown = (e) => { if (e.target === b && /Enter| /.test(e.key)) { e.preventDefault(); verArena(b.dataset.a); } }; });
    };
    async function aprovar(id, b) {
        ocupado(b, true);
        const a = st.arenas[id] || {}, v = A.resumoVitrine(a), m = { ['arenas_aprovadas/' + id]: { em: Date.now() } };
        if (v) m['arenas_vitrine/' + id] = { ...v, atualizado: Date.now() };
        if (!await fazer(fb.mudarVarios(m), 'Arena aprovada')) return ocupado(b, false);
        if (a.whats) abrirSheet('Arena no ar', `<p class="subtext">${esc(a.nome)} já aparece na vitrine e recebe pedidos. Avise a arena:</p><div class="sheet-acoes"><a class="btn btn-primary" target="_blank" rel="noopener" href="${esc(A.linkWhats(a.whats, `Olá! A ${a.nome} foi aprovada no Cabeção Arenas. Ela já aparece na vitrine e recebe pedidos de reserva pelo link:\n${linkReservas(id)}`))}">${ic('zap')}Avisar no WhatsApp</a><button type="button" class="btn" data-fechar>Agora não</button></div>`);
    }
    function verArena(id) {
        const a = st.arenas[id] || {}, ok = !!st.aprov[id], email = (st.acessos[id] || {}).email;
        const item = (i, t, s, attrs, tag = 'button type="button"') => `<${tag} class="lista-item" ${attrs}>${ic(i)}<span class="li-txt"><span class="li-titulo">${t}</span>${s ? `<span class="li-sub">${esc(s)}</span>` : ''}</span></${tag.split(' ')[0]}>`;
        abrirSheet(esc(a.nome || 'Arena'), `<p class="subtext adm-end">${esc([a.endereco, a.cidade].filter(Boolean).join(', ') || 'Sem endereço')}<br>Cadastrada em ${a.criadoEm ? diaBR(a.criadoEm) : 'data desconhecida'}</p>
            ${ok ? '' : `<button type="button" class="btn btn-primary cf-cheio" id="va-ok" style="margin:0 0 10px">${ic('check')}Aprovar e pôr na vitrine</button>`}
            <div class="lista sheet-menu">${a.whats ? item('zap', 'Falar no WhatsApp', A.formatarFone(a.whats), `href="${esc(A.linkWhats(a.whats, `Olá! Aqui é do Cabeção Arenas, sobre a ${a.nome}.`))}" target="_blank" rel="noopener"`, 'a') : ''}
                ${item('copy', 'Copiar o link de reservas', '', 'id="va-link"')}${item('eye', 'Abrir a página da arena', '', `href="${esc(linkReservas(id))}" target="_blank" rel="noopener"`, 'a')}
                ${email ? item('lock', 'Mandar link de nova senha', email, 'id="va-senha"') : ''}
                ${ok ? `<button type="button" class="lista-item perigo" id="va-tirar">${ic('x')}<span class="li-txt"><span class="li-titulo">Tirar da vitrine</span><span class="li-sub">Os pedidos pelo link param; a agenda do dono continua</span></span></button>` : ''}</div>`, (p) => {
            const na = (s, f) => { const b = p.querySelector(s); if (b) b.onclick = () => f(b); };
            na('#va-ok', (b) => aprovar(id, b).then(() => { if (!a.whats) fecharSheet(); }));
            na('#va-link', () => copiar(linkReservas(id), 'Link copiado'));
            na('#va-senha', async () => { if (await confirmar({ titulo: 'Mandar link de nova senha?', texto: 'Vai para ' + email + '.', ok: 'Mandar' })) fb.esqueci(email).then(() => toast('Link enviado')).catch(falhou); });
            na('#va-tirar', async () => { if (await confirmar({ titulo: 'Tirar da vitrine?', texto: `${a.nome} some da lista e para de receber pedidos pelo link.`, ok: 'Tirar', perigo: true }) && await fazer(fb.mudarVarios({ ['arenas_aprovadas/' + id]: null, ['arenas_vitrine/' + id]: null }), 'Arena fora da vitrine')) fecharSheet(); });
        });
    }
    const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
    const gerarSenha = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789', v = new Uint32Array(8); crypto.getRandomValues(v); return 'Gol-' + [...v].map((n) => c[n % c.length]).join(''); };
    function novaArena() {
        abrirSheet('Nova arena', `<form novalidate>${campo('n-nome', 'Nome da arena', '', 'maxlength="60"')}
            <div class="linha-2">${campo('n-cidade', 'Cidade e estado', '', 'maxlength="60" placeholder="Morada Nova/CE"')}${campo('n-whats', 'WhatsApp', '', 'inputmode="tel" maxlength="20" placeholder="(88) 99999-9999"')}</div>
            <div class="linha-2">${campo('n-quadra', 'Primeira quadra', 'Quadra 1', 'maxlength="40"')}${campo('n-preco', 'Preço da hora (R$)', '100', 'inputmode="decimal"')}</div>
            <h3 class="lista-rotulo">Acesso do dono</h3>${campo('n-email', 'E-mail (será o login)', '', 'inputmode="email" autocapitalize="none" maxlength="120"')}
            <div class="campo"><label for="n-senha">Senha inicial</label><div class="cf-add" style="margin:0"><input type="text" id="n-senha" value="${gerarSenha()}" autocomplete="off"><button type="button" class="btn" id="n-gerar" aria-label="Gerar outra senha">${ic('reset')}</button></div></div>
            <div id="n-erro" class="aviso-faixa perigo hidden" role="alert" style="margin-top:14px"></div>
            <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="n-ok">Criar arena e acesso</button></div></form>`, (p) => {
            $('n-gerar').onclick = () => { $('n-senha').value = gerarSenha(); };
            p.querySelector('form').onsubmit = async (e) => {
                e.preventDefault();
                const v = (id) => $(id).value.trim(), erro = (m) => { $('n-erro').textContent = m; $('n-erro').classList.remove('hidden'); ocupado($('n-ok'), false); };
                const nome = v('n-nome'), whats = A.normalizarFone(v('n-whats')), email = v('n-email').toLowerCase(), senha = $('n-senha').value, preco = num(v('n-preco'));
                if (nome.length < 3) return erro('Digite o nome da arena.');
                if (!whats) return erro('Digite o WhatsApp com DDD.');
                if (!(preco > 0)) return erro('Digite o preço da hora.');
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro('O e-mail do dono não é válido.');
                if (senha.length < 8) return erro('A senha precisa de pelo menos 8 caracteres.');
                ocupado($('n-ok'), true);
                let uid;
                try { uid = await fb.criarAcesso(email, senha); } catch (x) { const k = (x && x.code) || ''; return erro(/email-already-in-use/.test(k) ? 'Esse e-mail já tem conta. Use outro.' : /weak/.test(k) ? 'Senha fraca. Use outra.' : 'Não consegui criar o acesso agora.'); }
                let id = slug(nome); if (id.length < 3) id = 'arena'; if (st.arenas[id]) id += '-' + A.idNovo().slice(-4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
                const funcionamento = {}; for (let d = 0; d < 7; d++) funcionamento[d] = { abre: '08:00', fecha: '23:00', fechado: false };
                const arena = { dono: uid, nome, cidade: v('n-cidade'), whats, endereco: '', duracao: 60, funcionamento, quadras: { q1: { nome: v('n-quadra') || 'Quadra 1', tipo: 'Society', preco, ativa: true } }, aceitaPedidos: true, diasAntecedencia: 14, criadoEm: Date.now() };
                try { await fb.mudarVarios({ ['arenas/' + id]: arena, ['arenas_de/' + uid + '/' + id]: true, ['arenas_acessos/' + id]: { email, uid, criado: Date.now() }, ['arenas_aprovadas/' + id]: { em: Date.now() } }); }
                catch (x) { return erro('O acesso foi criado, mas a arena não gravou. Publique as regras novas do Firebase e fale com o suporte antes de repetir este e-mail.'); }
                arenaPronta({ id, nome, email, senha, whats });
            };
        });
    }
    function arenaPronta(r) {
        const txt = `Olá! A ${r.nome} já está no Cabeção Arenas.\n\nPara cuidar dos horários e das reservas, entre aqui:\n${raiz()}arenas/painel.html\n\nE-mail: ${r.email}\nSenha: ${r.senha}\n\nLink de reservas para mandar aos seus clientes (no grupo, na bio, no cartão):\n${linkReservas(r.id)}\n\nDepois de entrar, troque a senha em Arena, Conta e aparência. O e-mail não muda.`;
        abrirSheet('Arena criada', `<p class="subtext">Mande o acesso para o dono. A senha só aparece agora.</p><pre class="adm-pre">${esc(txt)}</pre>
            <div class="sheet-acoes"><a class="btn btn-primary" target="_blank" rel="noopener" href="${esc(A.linkWhats(r.whats, txt))}">${ic('zap')}Mandar no WhatsApp</a><div class="dois-botoes" style="margin:0"><button type="button" class="btn" id="pr-tudo">${ic('copy')}Copiar tudo</button><button type="button" class="btn" id="pr-link">${ic('link')}Só o link</button></div></div>`, (p) => {
            p.querySelector('#pr-tudo').onclick = () => copiar(txt, 'Copiado'); p.querySelector('#pr-link').onclick = () => copiar(linkReservas(r.id), 'Link de reservas copiado');
        });
    }

    // =================================================================== SUPORTE
    const haQuanto = (em) => { const m = Math.max(0, Math.round((Date.now() - (em || 0)) / 6e4)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : m < 43200 ? `há ${Math.floor(m / 1440)} ${m < 2880 ? 'dia' : 'dias'}` : 'em ' + diaBR(em); };
    TELAS.suporte = (c) => {
        const vis = Object.entries(st.suporte).filter(([, m]) => m && (st.fSup === 'todos' || (st.fSup === 'resolvidos') === !!m.ok)).sort((x, y) => (y[1].em || 0) - (x[1].em || 0));
        c.innerHTML = `<div class="miolo">${chips('f', st.fSup, [['abertos', `Abertas (${abertos().length})`], ['resolvidos', 'Resolvidas'], ['todos', 'Todas']])}
            ${vis.length ? `<div class="peds">${vis.map(([id, m]) => { const fone = m.fone || (/WhatsApp:\s*([0-9()\s+-]{10,20})/.exec(m.texto || '') || [])[1], nome = m.de || 'Sem apelido';
                return `<article class="ped card"><div class="ped-cab">${UI.camisa(UI.iniciais(nome))}<div class="ped-txt"><h2>${esc(nome)}</h2><p class="subtext">${haQuanto(m.em)}${m.racha ? ', ' + esc(m.racha) : ''}</p></div>${m.ok ? '<span class="selo bom">Resolvida</span>' : ''}</div>
                    <p class="ped-obs adm-msg">${esc(m.texto)}</p>${m.email ? `<p class="subtext adm-de">${esc(m.email)}</p>` : ''}
                    <div class="adm-resp">${fone ? `<a class="btn" href="${esc(A.linkWhats(fone, `Olá, ${nome}! Aqui é do Cabeção.`))}" target="_blank" rel="noopener">${ic('zap')}Responder</a>` : m.email ? `<a class="btn" href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Suporte Cabeção')}">${ic('mail')}Responder</a>` : ''}
                    ${m.ok ? '' : `<button type="button" class="btn btn-primary" data-ok="${esc(id)}">${ic('check')}Resolvida</button>`}<button type="button" class="icon-btn" data-mais="${esc(id)}" aria-label="Mais opções">${ic('sliders')}</button></div></article>`; }).join('')}</div>`
            : vazio('chat', st.fSup === 'abertos' ? 'Tudo respondido' : 'Nada por aqui', 'As mensagens de "Falar com o suporte" do app chegam nesta tela.')}</div>`;
        cada(c, '[data-f]', (b) => { st.fSup = b.dataset.f; desenhar(); });
        cada(c, '[data-ok]', (b) => { ocupado(b, true); fazer(fb.gravar('suporte/' + b.dataset.ok + '/ok', true), 'Marcada como resolvida'); });
        cada(c, '[data-mais]', (b) => { const id = b.dataset.mais, m = st.suporte[id] || {};
            abrirSheet(esc(m.de || 'Mensagem'), `<div class="lista sheet-menu">${m.uid ? `<button type="button" class="lista-item" id="sp-pro">${ic('star')}<span class="li-txt"><span class="li-titulo">Ver ou liberar o Pro desta conta</span></span></button><button type="button" class="lista-item" id="sp-id">${ic('copy')}<span class="li-txt"><span class="li-titulo">Copiar o ID da conta</span></span></button>` : ''}<button type="button" class="lista-item perigo" id="sp-apagar">${ic('trash')}<span class="li-txt"><span class="li-titulo">Apagar a mensagem</span></span></button></div>`, (p) => {
                if (m.uid) { p.querySelector('#sp-pro').onclick = () => liberar(m.uid); p.querySelector('#sp-id').onclick = () => copiar(m.uid, 'ID copiado'); }
                p.querySelector('#sp-apagar').onclick = async () => { if (await confirmar({ titulo: 'Apagar a mensagem?', texto: 'Não dá para desfazer.', ok: 'Apagar', perigo: true }) && await fazer(fb.apagar('suporte/' + id), 'Mensagem apagada')) fecharSheet(); };
            }); });
    };

    // =================================================================== ANÚNCIOS
    TELAS.anuncios = (c) => {
        const video = st.fAn === 'sorteio', casa = (id) => Base.BANNERS.some((b) => b.id === id), itens = Object.entries((video ? st.videos : st.anuncios) || {}).filter(([id, a]) => a && !casa(id)).sort((a, b) => (a[1].criado || 0) - (b[1].criado || 0)), ligado = video ? st.vativo : st.ativo, meus = video ? [] : Base.BANNERS.map((b) => ({ ...b, fora: !!(st.anuncios || {})[b.id] }));
        const situacao = (a) => (a.ate ? (a.ate < Date.now() ? '<span class="selo erro">Vencido</span>' : `<span class="selo">Até ${diaBR(a.ate)}</span>`) : '<span class="selo">Sem data para acabar</span>');
        c.innerHTML = `<div class="miolo adm-an"><div class="seg"><button type="button" class="${video ? '' : 'on'}" data-t="arenas">Banners nas Arenas</button><button type="button" class="${video ? 'on' : ''}" data-t="sorteio">Vídeo no sorteio</button></div>
            <div class="card adm-liga"><label class="liga"><span><b>${ligado ? 'Ligado' : 'Desligado'}</b><small>${video ? 'Passa um vídeo por vez, sorteado, quando a pessoa toca em Sortear e quando encerra o campeonato. Dá para pular depois de 7 segundos, e no fim aparece o convite para o Pro. Quem é Pro não vê.' : 'Aparecem no topo da vitrine, com o aviso "Publicidade". Cada um fica uns 7 segundos.'}</small></span><input type="checkbox" class="chk-presenca" id="an-liga"${ligado ? ' checked' : ''}><span class="switch"></span></label></div>
            <button type="button" class="btn btn-primary cf-cheio" id="an-novo">${ic('plus')}${video ? 'Novo vídeo' : 'Novo banner'}</button>
            ${meus.length ? `<h3 class="lista-rotulo">Banners do Cabeção</h3><div class="adm-anuncios">${meus.map((b) => `<article class="card ${b.fora ? 'fora' : ''}"><div class="adm-midia banner"><img src="../arenas/${b.img}" alt=""></div><div class="adm-an-pe"><div><b>${esc(b.nome)}</b><small>${b.fora ? 'Fora do carrossel' : 'Passando no carrossel'}</small></div><button type="button" class="btn btn-sm ${b.fora ? '' : 'btn-perigo'}" data-casa="${b.id}">${b.fora ? 'Pôr de volta' : 'Tirar'}</button></div></article>`).join('')}</div>${itens.length ? '<h3 class="lista-rotulo">De anunciantes</h3>' : ''}` : ''}
            ${itens.length ? `<div class="adm-anuncios ${video ? 'adm-em-pe' : ''}">${itens.map(([id, a], i) => `<article class="card"><div class="adm-midia ${video ? '' : 'banner'}">${video ? (/^https:\/\//.test(a.url || '') ? `<video src="${esc(a.url)}" preload="metadata" controls playsinline></video>` : '') : `<img src="${esc(a.img)}" alt="">`}</div><div class="adm-an-pe"><div><b>${video ? i + 1 + '. ' : ''}${esc(a.nome || 'Sem nome')}</b>${a.link ? `<small>${esc(a.link.replace(/^https:\/\//, ''))}</small>` : ''}${video ? '' : situacao(a)}</div><button type="button" class="btn btn-perigo btn-sm" data-tirar="${esc(id)}">Tirar</button></div></article>`).join('')}</div>`
            : video ? `<h3 class="lista-rotulo">Vídeos do Cabeção</h3><div class="adm-anuncios adm-em-pe">${['A lista', 'O sorteio', 'O caixa'].map((x, i) => `<article class="card"><div class="adm-midia"><video src="../img/anuncios/${i + 1}.mp4" preload="metadata" controls playsinline></video></div><div class="adm-an-pe"><div><b>${i + 1}. ${x}</b></div></div></article>`).join('')}</div><p class="dica adm-dica">Se você puser vídeos de anunciantes, eles entram no lugar destes.</p>` : '<p class="dica adm-dica">Banner de anunciante: 1600 por 400. A imagem é cortada e reduzida aqui mesmo.</p>'}</div>`;
        // os banners da casa vêm no site: "tirar" grava o mesmo id já vencido, "pôr de volta" apaga essa marca
        cada(c, '[data-casa]', (b) => { const k = b.dataset.casa, x = Base.BANNERS.find((y) => y.id === k), fora = !!(st.anuncios || {})[k]; ocupado(b, true); fazer(fora ? fb.apagar('arenas_anuncios/' + k) : fb.gravar('arenas_anuncios/' + k, { img: raiz() + 'arenas/' + x.img, nome: x.nome, criado: Date.now(), ate: 1 }), fora ? 'De volta ao carrossel' : 'Tirado do carrossel').then((ok) => { if (!ok) ocupado(b, false); }); });
        cada(c, '[data-t]', (b) => { st.fAn = b.dataset.t; desenhar(); });
        $('an-liga').onchange = (e) => fazer(fb.gravar(video ? 'anuncios_sorteio_ativo' : 'arenas_anuncios_ativo', e.target.checked), e.target.checked ? 'Ligado' : 'Desligado');
        $('an-novo').onclick = video ? novoVideo : novoBanner;
        cada(c, '[data-tirar]', async (b) => { if (await confirmar({ titulo: 'Tirar do ar?', texto: 'O anúncio some para todo mundo agora.', ok: 'Tirar', perigo: true })) fazer(fb.apagar((video ? 'anuncios_sorteio/' : 'arenas_anuncios/') + b.dataset.tirar), 'Tirado do ar'); });
    };
    function novoVideo() {
        abrirSheet('Novo vídeo', `<form novalidate>${campo('v-nome', 'Anunciante', '', 'maxlength="60"')}${campo('v-url', 'Link do vídeo (.mp4)', '', 'inputmode="url" maxlength="300" placeholder="https://"', 'Vídeo em pé (9 por 16), de 10 segundos e até 3 MB.')}<div id="v-erro" class="aviso-faixa perigo hidden" role="alert" style="margin-top:14px"></div><div class="sheet-acoes"><button type="submit" class="btn btn-primary">Pôr no ar</button></div></form>`, (p) => {
            p.querySelector('form').onsubmit = async (e) => {
                e.preventDefault(); const url = $('v-url').value.trim();
                if (!url || !link(url)) { $('v-erro').textContent = 'O link precisa começar com https://'; return $('v-erro').classList.remove('hidden'); }
                if (await fazer(fb.gravar('anuncios_sorteio/' + A.idNovo(), { url: url.slice(0, 300), nome: $('v-nome').value.trim().slice(0, 60), criado: Date.now() }), 'Vídeo no ar')) fecharSheet();
            };
        });
    }
    function novoBanner() {
        let img = '';
        abrirSheet('Novo banner', `<form novalidate><button type="button" class="cf-foto adm-banner" id="b-foto">${ic('image')}<span>Escolher a imagem (1600 por 400)</span></button><input type="file" id="b-arq" accept="image/*" hidden>
            ${campo('b-nome', 'Anunciante', '', 'maxlength="60"')}${campo('b-link', 'Link ao tocar (opcional)', '', 'inputmode="url" maxlength="300" placeholder="https://"')}<div class="campo"><label for="b-dias">Fica no ar por</label><select id="b-dias"><option value="7">7 dias</option><option value="15">15 dias</option><option value="30" selected>30 dias</option><option value="90">90 dias</option><option value="0">Sem data para acabar</option></select></div>
            <div id="b-erro" class="aviso-faixa perigo hidden" role="alert" style="margin-top:14px"></div><div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="b-ok">Pôr no ar</button></div></form>`, (p) => {
            const erro = (m) => { $('b-erro').textContent = m; $('b-erro').classList.toggle('hidden', !m); };
            $('b-foto').onclick = () => $('b-arq').click();
            $('b-arq').onchange = async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { img = await reduzir(f); $('b-foto').style.backgroundImage = `url("${img}")`; $('b-foto').innerHTML = ''; $('b-foto').setAttribute('aria-label', 'Trocar a imagem'); erro(''); } catch (x) { erro('Não consegui usar essa imagem. Tente outra.'); } };
            p.querySelector('form').onsubmit = async (e) => {
                e.preventDefault(); const l = $('b-link').value.trim(), dias = Number($('b-dias').value), d = { img, nome: $('b-nome').value.trim().slice(0, 60), criado: Date.now() };
                if (!img) return erro('Escolha a imagem do banner.');
                if (!link(l)) return erro('O link precisa começar com https://');
                if (l) d.link = l.slice(0, 300); if (dias) d.ate = Date.now() + dias * DIA;
                ocupado($('b-ok'), true); if (await fazer(fb.gravar('arenas_anuncios/' + A.idNovo(), d), 'Banner no ar')) fecharSheet(); else ocupado($('b-ok'), false);
            };
        });
    }
    // corta no meio em 4 por 1 e reduz no próprio aparelho (até uns 200 KB)
    function reduzir(arq) {
        return new Promise((ok, falha) => {
            const url = URL.createObjectURL(arq), img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const r = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0;
                if (r > 4) { sw = img.height * 4; sx = (img.width - sw) / 2; } else { sh = img.width / 4; sy = (img.height - sh) / 2; }
                const f = Math.min(1, 1600 / sw), cv = document.createElement('canvas'); cv.width = Math.round(sw * f); cv.height = Math.round(sh * f);
                const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
                let q = 0.82, out = cv.toDataURL('image/jpeg', q);
                while (out.length > 200000 && q > 0.3) { q -= 0.08; out = cv.toDataURL('image/jpeg', q); }
                if (out.length > 200000) falha(new Error('grande')); else ok(out);
            };
            img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('foto')); };
            img.src = url;
        });
    }

    Base.quando(() => { fb = window.fb; ligarLogin(); });
})();
