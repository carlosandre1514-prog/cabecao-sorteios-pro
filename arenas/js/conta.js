// =====================================================================
// conta.js — conta do CLIENTE do Cabeção Arenas (arenas/conta.html)
// O jogador entra (e-mail/senha ou Google), salva nome e WhatsApp para os pedidos e acompanha
// os pedidos que mandou: aguardando, confirmado ou recusado (arenas_respostas/<arena>/<pedido>).
// Dados em arenas_clientes/<uid> (só ele lê e escreve). O dono da arena usa o painel (painel.html).
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast, ocupado, confirmar } = window.Base;
    let fb = null, modo = 'entrar', uid = null, parar = null, perfil = {};
    const erroLogin = (m) => { const e = $('lg-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };
    const TRADUZ = {
        'auth/invalid-email': 'E-mail inválido.', 'auth/missing-password': 'Digite a senha.',
        'auth/invalid-credential': 'E-mail ou senha errados.', 'auth/wrong-password': 'E-mail ou senha errados.', 'auth/user-not-found': 'E-mail ou senha errados.',
        'auth/email-already-in-use': 'Esse e-mail já tem conta. Toque em "Entrar".', 'auth/weak-password': 'A senha precisa de pelo menos 6 letras ou números.',
        'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.', 'auth/network-request-failed': 'Sem internet. Tente de novo.'
    };
    const traduz = (e) => TRADUZ[e && e.code] || 'Não deu certo. Tente de novo.';

    function mostrar(qual) { ['carregando', 'tela-login', 'tela-conta'].forEach((x) => $(x).classList.toggle('hidden', x !== qual)); }

    function ligarLogin() {
        document.querySelectorAll('.seg [data-modo]').forEach((b) => b.addEventListener('click', () => {
            modo = b.dataset.modo;
            document.querySelectorAll('.seg [data-modo]').forEach((x) => x.classList.toggle('on', x === b));
            $('lg-ok').textContent = modo === 'criar' ? 'Criar conta' : 'Entrar';
            $('lg-aceite-linha').classList.toggle('hidden', modo !== 'criar');
            $('lg-senha').autocomplete = modo === 'criar' ? 'new-password' : 'current-password';
            $('lg-esqueci').classList.toggle('hidden', modo === 'criar');
            $('lg-senha').placeholder = modo === 'criar' ? 'Crie uma senha' : 'Sua senha';
            $('lg-sub').textContent = modo === 'criar' ? 'Leva menos de um minuto.' : 'Entre para reservar mais rápido.';
            erroLogin('');
        }));
        $('form-login').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const email = $('lg-email').value.trim(), senha = $('lg-senha').value;
            if (modo === 'criar' && !$('lg-aceite').checked) return erroLogin('Marque que aceita os Termos para criar a conta.');
            if (modo === 'criar' && window.SenhaForca && !window.SenhaForca.ok(senha)) return erroLogin('A senha precisa de 8 ou mais caracteres, uma letra maiúscula e um símbolo (como ! @ # $).');
            const b = $('lg-ok'); ocupado(b, true); erroLogin('');
            try { if (modo === 'criar') await fb.criarConta(email, senha); else await fb.entrar(email, senha); }
            catch (e) { erroLogin(traduz(e)); }
            ocupado(b, false);
        });
        $('lg-google').addEventListener('click', async () => {
            try { await fb.google(); } catch (e) { if (!/popup-closed|cancelled/.test((e && e.code) || '')) erroLogin('Não deu para entrar com o Google.'); }
        });
        // no app Android o Google não abre dentro do app: fica só e-mail e senha
        if (/CabecaoApp\//.test(navigator.userAgent || '')) $('lg-google').classList.add('hidden');
        $('lg-esqueci').addEventListener('click', async () => {
            const email = $('lg-email').value.trim();
            if (!email) return erroLogin('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
            try { await fb.esqueci(email); toast('Mandamos um link para ' + email); erroLogin(''); } catch (e) { erroLogin(traduz(e)); }
        });
    }

    // ---------- pedidos ----------
    let pedidos = [], aba = 'prox';
    const whatsArena = {}, respostas = {}, ouvindo = {};   // WhatsApp de cada arena e a resposta de cada pedido
    const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    function seloDe(p, passou) {
        const r = respostas[p.id];
        if (r === 'sim') return `<span class="selo bom">${passou ? 'Jogo realizado' : 'Confirmado pela arena'}</span>`;
        if (r === 'nao') return '<span class="selo erro">A arena não pôde aceitar</span>';
        return passou ? '<span class="selo">Já passou</span>' : '<span class="selo aviso">Aguardando a arena</span>';
    }
    function desenharPedidos(lista) {
        if (lista !== undefined) pedidos = Object.entries(lista || {}).map(([id, p]) => ({ id, ...p })).filter((p) => p.data && p.hora);
        const hoje = A.agoraLocal().data;
        const prox = pedidos.filter((p) => p.data >= hoje).sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
        const ant = pedidos.filter((p) => p.data < hoje).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora));
        document.querySelectorAll('[data-aba]').forEach((b) => { const n = (b.dataset.aba === 'prox' ? prox : ant).length; b.classList.toggle('on', b.dataset.aba === aba); b.textContent = (b.dataset.aba === 'prox' ? 'Próximos' : 'Anteriores') + (n ? ' (' + n + ')' : ''); });
        const itens = aba === 'prox' ? prox : ant;
        $('ct-pedidos').innerHTML = itens.length ? itens.map((p) => {
            const [, m, d] = p.data.split('-'), zap = whatsArena[p.arena], passou = p.data < hoje;
            return `<article class="ct-pedido ${passou ? 'passou' : ''}">
                <div class="ct-data ${passou ? '' : 'gramado'}"><b>${Number(d)}</b>${MESES[Number(m) - 1] || ''}</div>
                <div class="ct-info">
                    <h3>${esc(p.nomeArena || 'Arena')}</h3>
                    <p>${esc(A.DIAS_LONGOS[A.diaSemana(p.data)])}, ${esc(p.hora)}${p.quadra ? ', ' + esc(p.quadra) : ''}${p.valor ? ' · ' + A.reais(p.valor).replace(',00', '') : ''}</p>
                    ${seloDe(p, passou)}
                    <div class="ct-acoes">
                        ${zap && !passou ? `<a class="btn-texto" href="${A.linkWhats(zap, 'Olá! Pedi o horário de ' + A.dataBR(p.data, true) + ' às ' + p.hora + ' pelo Cabeção Arenas.')}" target="_blank" rel="noopener">${ic('zap', 'i-sm')}Falar com a arena</a>` : ''}
                        ${passou || respostas[p.id] === 'nao' ? `<a class="btn-texto" href="reservar.html?a=${encodeURIComponent(p.arena || '')}">Reservar de novo</a>` : !respostas[p.id] ? `<button type="button" class="btn-texto perigo" data-cancelar="${esc(p.id)}">Cancelar</button>` : ''}
                    </div>
                </div></article>`;
        }).join('')
            : `<div class="vazio">${ic('calendar')}<h3>${aba === 'prox' ? 'Nenhum jogo marcado' : 'Nada por aqui ainda'}</h3><p>${aba === 'prox' ? 'Escolha uma arena e peça um horário.' : 'Os pedidos que já passaram ficam guardados aqui.'}</p>${aba === 'prox' ? '<a class="btn btn-ouro" href="index.html">Procurar quadra</a>' : ''}</div>`;
        $('ct-pedidos').querySelectorAll('[data-cancelar]').forEach((b) => b.onclick = () => cancelar(pedidos.find((p) => p.id === b.dataset.cancelar)));
        // WhatsApp da arena e resposta do pedido: lidos uma vez para cada um; os próximos ficam acompanhando
        [...new Set(prox.map((p) => p.arena).filter((x) => x && whatsArena[x] === undefined))].forEach((id) => {
            whatsArena[id] = null;
            fb.ler('arenas/' + id + '/whats').then((w) => { if (typeof w === 'string' && w) { whatsArena[id] = w; desenharPedidos(); } }).catch(() => {});
        });
        pedidos.filter((p) => p.arena && !ouvindo[p.id]).forEach((p) => {
            ouvindo[p.id] = true;
            fb.ouvir('arenas_respostas/' + p.arena + '/' + p.id, (v) => { if (v !== 'sim' && v !== 'nao') return; const antes = respostas[p.id]; respostas[p.id] = v; if (antes !== v) desenharPedidos(); });
        });
    }
    async function cancelar(p) {
        if (!p || !await confirmar({ titulo: 'Cancelar o pedido?', texto: `${p.nomeArena}, ${A.dataBR(p.data, true)} às ${p.hora}.`, ok: 'Cancelar pedido', perigo: true })) return;
        try { await fb.mudarVarios({ ['arenas_pedidos/' + p.arena + '/' + p.id]: null, ['arenas_clientes/' + uid + '/pedidos/' + p.id]: null }); toast('Pedido cancelado'); }
        catch (e) { toast('A arena já mexeu neste pedido. Fale com ela no WhatsApp.', 'erro'); }
    }

    // ---------- dados e conta ----------
    function editarDados() {
        Base.abrirSheet('Meus dados', `<form id="form-perfil" novalidate>
            <p class="subtext">Preenchem o pedido sozinhos. A arena só recebe quando você pede um horário.</p>
            <div class="campo"><label for="ct-nome">Seu nome</label><input type="text" id="ct-nome" maxlength="60" autocomplete="name" value="${esc(perfil.nome || '')}"></div>
            <div class="campo"><label for="ct-fone">Seu WhatsApp</label><input type="tel" id="ct-fone" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(88) 99999-9999" value="${esc(A.formatarFone(perfil.fone || ''))}"></div>
            <div id="ct-erro" class="aviso-faixa perigo hidden" style="margin:16px 0 0" role="alert"></div>
            <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="ct-salvar">Salvar</button></div></form>`, (p) => {
            p.querySelector('form').onsubmit = async (ev) => {
                ev.preventDefault();
                const nome = $('ct-nome').value.trim().replace(/\s+/g, ' '), fone = A.normalizarFone($('ct-fone').value), err = $('ct-erro');
                const m = nome.length < 2 ? 'Digite seu nome.' : !fone ? 'Digite seu WhatsApp com DDD.' : '';
                err.textContent = m; err.classList.toggle('hidden', !m);
                if (m || !uid) return;
                ocupado($('ct-salvar'), true);
                try { await fb.mudar('arenas_clientes/' + uid, { nome, fone }); Base.fecharSheet(); toast('Dados salvos'); }
                catch (e) { err.textContent = 'Não consegui salvar. Confira a internet.'; err.classList.remove('hidden'); ocupado($('ct-salvar'), false); }
            };
        });
    }
    function ligarConta() {
        document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; desenharPedidos(); }));
        $('ct-dados').addEventListener('click', editarDados);
        $('ct-sair').addEventListener('click', async () => { if (await confirmar({ titulo: 'Sair da conta?', ok: 'Sair' })) fb.sair(); });
        $('ct-excluir').addEventListener('click', async () => {
            if (!uid || !await confirmar({ titulo: 'Excluir sua conta?', texto: 'Seus dados e a lista de pedidos são apagados e não voltam. Os pedidos já enviados continuam com as arenas.', ok: 'Excluir conta', perigo: true })) return;
            try {
                await fb.apagar('arenas_clientes/' + uid);
                await fb.excluirConta();
                toast('Conta excluída');
            } catch (e) {
                if (e && e.code === 'auth/requires-recent-login') confirmar({ titulo: 'Entre de novo primeiro', texto: 'Por segurança, saia, entre outra vez e toque em "Excluir minha conta".', ok: 'Entendi', nao: '' });
                else toast('Não deu certo. Tente de novo.', 'erro');
            }
        });
    }

    function iniciar() {
        fb = window.fb;
        Base.ligarVideo();
        ligarLogin(); ligarConta();
        fb.aoMudarLogin((u) => {
            if (parar) { parar(); parar = null; }
            // login anônimo (de quem só pediu reserva) não conta como conta
            if (!u || u.isAnonymous) { uid = null; return mostrar('tela-login'); }
            uid = u.uid;
            $('ct-email').textContent = u.email || '';
            mostrar('tela-conta');
            parar = fb.ouvir('arenas_clientes/' + uid, (d) => {
                d = d || {};
                perfil = { nome: d.nome || u.displayName || '', fone: d.fone || '' };
                const nome = perfil.nome || (u.email || 'Você').split('@')[0];
                $('ct-avatar').innerHTML = UI.camisa(UI.iniciais(nome));
                $('ct-ola').textContent = nome;
                $('ct-nome-ver').textContent = perfil.nome || 'Nome e WhatsApp';
                $('ct-fone-ver').textContent = perfil.fone ? A.formatarFone(perfil.fone) : 'Preenchem o pedido de reserva sozinhos';
                desenharPedidos(d.pedidos || {});
            });
        });
    }
    Base.quando(iniciar);
})();
