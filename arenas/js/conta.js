// =====================================================================
// conta.js — conta do CLIENTE do Cabeção Arenas (arenas/conta.html)
// O jogador entra (e-mail/senha ou Google), salva nome e WhatsApp para os pedidos
// e vê os pedidos que mandou. Dados em arenas_clientes/<uid> (só ele lê e escreve).
// O dono da arena usa o painel (painel.html), não esta página.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let fb = null, modo = 'entrar', uid = null, tToast = 0, parar = null;
    const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(tToast); tToast = setTimeout(() => t.classList.add('hidden'), 3000); };
    const ocupado = (b, sim) => { b.disabled = sim; if (sim) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); };
    const erroLogin = (m) => { const e = $('lg-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };
    const TRADUZ = {
        'auth/invalid-email': 'E-mail inválido.', 'auth/missing-password': 'Digite a senha.',
        'auth/invalid-credential': 'E-mail ou senha errados.', 'auth/wrong-password': 'E-mail ou senha errados.', 'auth/user-not-found': 'E-mail ou senha errados.',
        'auth/email-already-in-use': 'Esse e-mail já tem conta. Toque em "Entrar".', 'auth/weak-password': 'A senha precisa de pelo menos 6 letras ou números.',
        'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.', 'auth/network-request-failed': 'Sem internet. Tente de novo.'
    };
    const traduz = (e) => TRADUZ[e && e.code] || 'Não deu certo. Tente de novo.';

    function mostrar(qual) {
        ['carregando', 'tela-login', 'tela-conta'].forEach((id) => $(id).classList.toggle('hidden', id !== qual));
        document.querySelector('.fundo-3d').classList.toggle('hidden', qual !== 'tela-login');
    }

    function ligarLogin() {
        document.querySelectorAll('.abas [data-modo]').forEach((b) => b.addEventListener('click', () => {
            modo = b.dataset.modo;
            document.querySelectorAll('.abas [data-modo]').forEach((x) => x.classList.toggle('on', x === b));
            $('lg-ok').textContent = modo === 'criar' ? 'Criar conta' : 'Entrar';
            $('lg-aceite-linha').classList.toggle('hidden', modo !== 'criar');
            $('lg-senha').autocomplete = modo === 'criar' ? 'new-password' : 'current-password';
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

    let pedidos = [], aba = 'prox';
    const whatsArena = {};   // id da arena -> WhatsApp (lido uma vez de arenas/<id>, que é público)
    const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    function desenharPedidos(lista) {
        if (lista !== undefined) pedidos = Object.values(lista || {}).filter((p) => p && p.data && p.hora);
        const hoje = A.agoraLocal().data;
        const prox = pedidos.filter((p) => p.data >= hoje).sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
        const ant = pedidos.filter((p) => p.data < hoje).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora));
        $('ct-qtd').textContent = pedidos.length ? pedidos.length + (pedidos.length === 1 ? ' pedido' : ' pedidos') : '';
        document.querySelectorAll('[data-aba]').forEach((b) => { b.classList.toggle('on', b.dataset.aba === aba); b.textContent = (b.dataset.aba === 'prox' ? 'Próximos' : 'Anteriores') + ' (' + (b.dataset.aba === 'prox' ? prox : ant).length + ')'; });
        const itens = aba === 'prox' ? prox : ant;
        $('ct-pedidos').innerHTML = itens.length ? itens.map((p) => {
            const [, m, d] = p.data.split('-'), zap = whatsArena[p.arena];
            return `<div class="card ct-pedido ${p.data < hoje ? 'passou' : ''}">
                <div class="ct-data"><b>${d}</b><small>${MESES[Number(m) - 1] || ''}</small></div>
                <div class="ct-info">
                    <h3>${esc(p.nomeArena || 'Arena')}</h3>
                    <p>${esc(A.dataBR(p.data, true))} às <b>${esc(p.hora)}</b></p>
                    <p class="ct-sub">${p.quadra ? esc(p.quadra) : ''}${p.quadra && p.valor ? ' · ' : ''}${p.valor ? A.reais(p.valor) : ''}</p>
                    <span class="ct-status ${p.data < hoje ? '' : 'on'}">${p.data < hoje ? 'Já passou' : 'Aguardando a arena confirmar'}</span>
                    <div class="ct-acoes">
                        ${zap && p.data >= hoje ? `<a class="btn btn-zap btn-peq" href="${A.linkWhats(zap, 'Olá! Pedi o horário de ' + A.dataBR(p.data, true) + ' às ' + p.hora + ' pelo Cabeção Arenas.')}" target="_blank" rel="noopener">WhatsApp da arena</a>` : ''}
                        <a class="btn btn-cinza btn-peq" href="reservar.html?a=${encodeURIComponent(p.arena || '')}">${p.data < hoje ? 'Reservar de novo' : 'Ver arena'}</a>
                    </div>
                </div></div>`;
        }).join('')
            : `<div class="card vazio"><svg class="i"><use href="#i-cal"/></svg><p>${pedidos.length ? (aba === 'prox' ? 'Nenhum pedido para os próximos dias.' : 'Nenhum pedido anterior.') : 'Você ainda não pediu nenhum horário.'}</p>${pedidos.length ? '' : '<div class="btns"><a class="btn btn-verde" href="index.html">Procurar quadra</a></div>'}</div>`;
        // WhatsApp da arena: lido uma vez por arena
        [...new Set(prox.map((p) => p.arena).filter((x) => x && whatsArena[x] === undefined))].forEach((id) => {
            whatsArena[id] = null;
            fb.ler('arenas/' + id + '/whats').then((w) => { if (typeof w === 'string' && w) { whatsArena[id] = w; desenharPedidos(); } }).catch(() => {});
        });
    }

    function ligarConta() {
        document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; desenharPedidos(); }));
        $('form-perfil').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const nome = $('ct-nome').value.trim().replace(/\s+/g, ' '), fone = A.normalizarFone($('ct-fone').value);
            const err = $('ct-erro');
            const m = nome.length < 2 ? 'Digite seu nome.' : !fone ? 'Digite seu WhatsApp com DDD.' : '';
            err.textContent = m; err.classList.toggle('hidden', !m);
            if (m || !uid) return;
            const b = $('ct-salvar'); ocupado(b, true);
            try { await fb.mudar('arenas_clientes/' + uid, { nome, fone }); toast('Dados salvos'); }
            catch (e) { err.textContent = 'Não consegui salvar. Confira a internet.'; err.classList.remove('hidden'); }
            ocupado(b, false);
        });
        $('ct-sair').addEventListener('click', () => fb.sair());
        $('ct-excluir').addEventListener('click', async () => {
            if (!uid || !confirm('Excluir sua conta e apagar seus dados e a lista de pedidos? Os pedidos já enviados continuam com as arenas.')) return;
            try {
                await fb.apagar('arenas_clientes/' + uid);
                await fb.excluirConta();
                toast('Conta excluída');
            } catch (e) {
                if (e && e.code === 'auth/requires-recent-login') { alert('Por segurança, saia, entre de novo e toque em "Excluir minha conta" outra vez.'); }
                else toast('Não deu certo. Tente de novo.');
            }
        });
    }

    function iniciar() {
        fb = window.fb;
        ligarLogin(); ligarConta();
        fb.aoMudarLogin((u) => {
            if (parar) { parar(); parar = null; }
            // login anônimo (de quem só pediu reserva) não conta como conta
            if (!u || u.isAnonymous) { uid = null; return mostrar('tela-login'); }
            uid = u.uid;
            $('ct-email').textContent = u.email || '';
            $('ct-avatar').textContent = ((u.displayName || u.email || '?').trim()[0] || '?').toUpperCase();
            mostrar('tela-conta');
            parar = fb.ouvir('arenas_clientes/' + uid, (d) => {
                d = d || {};
                if (document.activeElement !== $('ct-nome')) $('ct-nome').value = d.nome || u.displayName || '';
                if (d.nome) $('ct-avatar').textContent = d.nome.trim()[0].toUpperCase();
                if (document.activeElement !== $('ct-fone')) $('ct-fone').value = d.fone || '';
                desenharPedidos(d.pedidos || {});
            });
        });
    }
    if (window.fb) iniciar(); else window.addEventListener('fb-pronto', iniciar, { once: true });
})();

// vídeo de fundo da entrada (mudo; parado para quem pediu menos animação)
(function () {
    var v = document.querySelector('.fundo-video');
    if (!v) return;
    v.muted = true;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { v.removeAttribute('autoplay'); v.pause(); return; }
    var p = v.play && v.play();
    if (p && p.catch) p.catch(function () {});
})();
