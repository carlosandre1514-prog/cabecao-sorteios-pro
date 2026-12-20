// =====================================================================
// reservar.js — página pública de reservas de uma arena (reservar.html?a=<id>)
// O cliente vê só "livre" ou "ocupado" (nunca o nome de quem reservou), escolhe o horário e manda o
// pedido; a arena confirma pelo painel. Depois ele pode avisar no WhatsApp e já pagar no Pix.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const R = A.reais;
    const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
    const id = (new URLSearchParams(location.search).get('a') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const st = { arena: null, data: A.agoraLocal().data, quadra: null, ocupacao: {}, fixasPub: {}, escolha: null, pararDia: null };
    let fb = null, tToast = 0;
    const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(tToast); tToast = setTimeout(() => t.classList.add('hidden'), 3000); };
    const legal = `<p class="legal-pub"><a href="index.html">Cabeção Arenas: todas as arenas</a> · <a href="../termos-uso.html">Termos</a> · <a href="../politica-privacidade.html">Privacidade</a></p>`;
    const aviso = (titulo, msg) => { $('pub').innerHTML = `<div class="entrada-tela" style="min-height:70vh"><img src="../img/icon-192.png" class="logo" alt=""><h1 class="marca" style="font-size:1.4rem">${titulo}</h1><p class="slogan">${msg}</p></div>${legal}`; };

    function iniciar() {
        fb = window.fb;
        // cliente com conta (não anônimo): nome e WhatsApp salvos preenchem o pedido
        fb.aoMudarLogin((u) => {
            st.cliente = u && !u.isAnonymous ? u : null;
            if (st.cliente) fb.ler('arenas_clientes/' + u.uid).then((d) => { st.perfil = d || {}; }).catch(() => {});
            else st.perfil = null;
        });
        if (!id) return aviso('Link incompleto', 'Peça para a arena mandar o link de reservas de novo.');
        fb.ouvir('arenas/' + id, (a) => {
            if (!a) return aviso('Arena não encontrada', 'Confira o link com a arena.');
            const primeira = !st.arena;
            st.arena = a;
            document.title = 'Reservar · ' + a.nome;
            if (a.temFoto && st.foto === undefined) {
                st.foto = null;
                fb.ler('arenas_fotos/' + id).then((f) => { if (typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f)) { st.foto = f; chaveTela = ''; desenhar(); } }).catch(() => {});
            }
            if (Number(a.nGaleria) > 0 && st.galeria === undefined) {
                st.galeria = [];
                for (let n = 1; n <= Math.min(4, Number(a.nGaleria)); n++) fb.ler('arenas_galeria/' + id + '/' + n).then((f) => { if (typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f)) { st.galeria[n - 1] = f; chaveTela = ''; desenhar(); } }).catch(() => {});
            }
            if (primeira) {
                // a arena só recebe pedidos depois de aprovada pelo Cabeção Arenas
                fb.ouvir('arenas_aprovadas/' + id, (v) => { st.aprovada = !!v; chaveTela = ''; desenhar(); });
                fb.ouvir('arenas_fixas_pub/' + id, (v) => { st.fixasPub = v || {}; desenhar(); });
                ouvirDia();
            }
            desenhar();
        });
    }
    function ouvirDia() {
        if (st.pararDia) st.pararDia();
        st.ocupacao = {};
        st.pararDia = fb.ouvir('arenas_ocupacao/' + id + '/' + st.data, (v) => { st.ocupacao = v || {}; desenhar(); });
    }

    // redesenha só quando algo mudou, sem perder o que a pessoa está digitando no formulário
    let chaveTela = '';
    function desenhar() {
        const a = st.arena; if (!a || st.concluido || st.aprovada === undefined) return;
        const chave = JSON.stringify([a, st.data, st.quadra, st.ocupacao, st.fixasPub, st.escolha, A.agoraLocal().minuto, st.foto ? 1 : 0, (st.galeria || []).length]);
        if (chave === chaveTela && $('pub').querySelector('.dias')) return;
        chaveTela = chave;
        const digitado = {};
        ['pd-nome', 'pd-fone', 'pd-obs'].forEach((k) => { const el = $(k); if (el) digitado[k] = el.value; });
        if (!st.aprovada) {
            chaveTela = '';
            return aviso(esc(a.nome), 'Esta arena ainda está sendo liberada pelo Cabeção Arenas. Enquanto isso, reserve direto com a arena' + (a.whats ? `: <a href="${A.linkWhats(a.whats, 'Olá! Quero reservar um horário.')}">WhatsApp</a>` : '.'));
        }
        if (a.aceitaPedidos === false) {
            return aviso(esc(a.nome), 'As reservas pelo link estão fechadas no momento. Fale com a arena' + (a.whats ? `: <a href="${A.linkWhats(a.whats, 'Olá! Quero reservar um horário.')}">WhatsApp</a>` : '.'));
        }
        const hoje = A.agoraLocal().data, max = Number(a.diasAntecedencia) || 14;
        const dias = []; for (let i = 0; i <= max; i++) dias.push(A.somarDias(hoje, i));
        const dia = A.livresPublico({ arena: a, data: st.data, ocupacao: st.ocupacao, fixasPub: st.fixasPub });
        if (!st.quadra || !dia.some((q) => q.quadraId === st.quadra)) st.quadra = dia[0] ? dia[0].quadraId : null;
        const q = dia.find((x) => x.quadraId === st.quadra);
        const livres = q ? q.slots.filter((s) => s.livre && !s.passou).length : 0;
        // a página entra animada na primeira vez; ao trocar dia ou quadra, só os horários
        const pub = $('pub'), anima = !st.animou ? 'tudo' : (st.ultimaEscolha !== st.data + st.quadra ? 'horas' : '');
        st.animou = true; st.ultimaEscolha = st.data + st.quadra;
        pub.classList.toggle('anima', anima === 'tudo');
        clearTimeout(st.tAnima); st.tAnima = setTimeout(() => pub.classList.remove('anima'), 1000);
        const fh = fotosHtml(a);
        $('pub').innerHTML = `
            <a class="voltar-vt" href="index.html"><svg class="i i-sm"><use href="#i-left"/></svg>Todas as arenas</a>
            <div class="res-grid"><div class="res-esq">
            ${fh ? `<div class="capa">${fh}<img class="capa-logo" src="${esc(a.logo || '../img/icon-192.png')}" alt=""></div>` : ''}
            <div class="hero-arena ${fh ? 'com-capa' : ''}">
                ${fh ? '' : `<img src="${esc(a.logo || '../img/icon-192.png')}" alt="">`}
                <div><h1>${esc(a.nome)}</h1><p class="sub">${ic('pin', 'i-sm')} ${esc([a.endereco, a.cidade].filter(Boolean).join(' · ') || 'Reserve seu horário')}</p></div>
            </div>
            ${acoesHtml(a)}
            <p class="titulo-secao">Escolha o dia</p>
            <div class="dias">${dias.map((d) => {
                const fechado = !A.horariosDoDia((a.funcionamento || {})[A.diaSemana(d)], a.duracao).length;
                return `<button type="button" class="dia ${d === st.data ? 'on' : ''} ${fechado ? 'fechado' : ''}" data-data="${d}"><small>${d === hoje ? 'hoje' : A.DIAS[A.diaSemana(d)]}</small><b>${d.slice(8)}</b></button>`;
            }).join('')}</div>
            ${dia.length > 1 ? `<p class="titulo-secao">Quadra</p><div class="chips" style="margin-top:0;">${dia.map((x) => `<button type="button" class="chip ${x.quadraId === st.quadra ? 'on' : ''}" data-quadra="${esc(x.quadraId)}">${esc(x.quadraNome)}${x.tipo ? ' · ' + esc(x.tipo) : ''}</button>`).join('')}</div>` : ''}
            </div><div class="res-dir">
            <p class="titulo-secao">Horários de ${A.dataBR(st.data)} <span class="acao" style="color:var(--texto-3);font-weight:600;">${livres} livre${livres === 1 ? '' : 's'}</span></p>
            ${!q || !q.slots.length ? `<div class="card vazio">${ic('cal')}<p>A arena não abre neste dia.</p></div>`
                : horariosHtml(q, anima === 'horas')}
            <div id="form-area"></div>
            ${sobreHtml(a)}
            ${a.whats ? `<p class="sub" style="text-align:center;margin-top:18px;">Dúvidas? <a href="${A.linkWhats(a.whats, 'Olá! Tenho uma dúvida sobre reservas.')}">Fale com a arena no WhatsApp</a></p>` : ''}
            </div></div>
            ${legal}`;
        const c = $('pub');
        c.querySelectorAll('[data-data]').forEach((b) => b.onclick = () => { st.data = b.dataset.data; st.escolha = null; ouvirDia(); desenhar(); });
        c.querySelectorAll('[data-quadra]').forEach((b) => b.onclick = () => { st.quadra = b.dataset.quadra; st.escolha = null; desenhar(); });
        c.querySelectorAll('[data-hora]').forEach((b) => b.onclick = () => { st.escolha = { data: st.data, quadra: st.quadra, hora: b.dataset.hora, valor: Number(b.dataset.preco) }; desenhar(); });
        const bc = $('res-chegar');
        if (bc) bc.onclick = () => { const l = $('res-locais'); l.classList.toggle('hidden'); bc.setAttribute('aria-expanded', String(!l.classList.contains('hidden'))); };
        const gal = $('res-gal');
        if (gal) gal.onscroll = () => { const n = Math.round(gal.scrollLeft / gal.clientWidth) + 1; const el = $('res-gal-n'); if (el) el.textContent = n + '/' + gal.children.length; };
        const on = c.querySelector('.dia.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
        if (st.escolha && st.escolha.data === st.data) {
            // o horário escolhido acabou de ser ocupado por outra pessoa?
            if (st.ocupacao[A.chaveSlot(st.escolha.quadra, st.escolha.hora)]) { st.escolha = null; toast('Esse horário acabou de ser reservado. Escolha outro.'); return desenhar(); }
            desenharFormulario(Object.keys(digitado).length > 0);
            Object.entries(digitado).forEach(([k, v]) => { if ($(k)) $(k).value = v; });
        }
    }

    // horários que já passaram não aparecem (antes pareciam "ocupados"); o resto vem separado em manhã, tarde e noite
    function horariosHtml(q, anima) {
        const vis = q.slots.filter((s) => !s.passou);
        if (!vis.length) return `<div class="card vazio">${ic('cal')}<p>Os horários de hoje já passaram. Escolha outro dia.</p></div>`;
        const periodo = (s) => { const h = Number(s.hora.slice(0, 2)); return h >= 5 && h < 12 ? 'Manhã' : h >= 12 && h < 18 ? 'Tarde' : 'Noite'; };
        const grupos = []; vis.forEach((s) => { const p = periodo(s); let g = grupos.find((x) => x.p === p); if (!g) grupos.push(g = { p, itens: [] }); g.itens.push(s); });
        const btn = (s) => `<button type="button" class="hora-btn ${s.livre ? '' : 'ocupado'} ${st.escolha && st.escolha.hora === s.hora && st.escolha.data === st.data && st.escolha.quadra === st.quadra ? 'on' : ''}" ${s.livre ? `data-hora="${s.hora}" data-preco="${s.preco}"` : 'disabled'}><b>${s.hora}</b><small>${s.livre ? R(s.preco) : 'ocupado'}</small></button>`;
        return grupos.map((g) => `<p class="periodo">${g.p}</p><div class="horarios ${anima ? 'anima' : ''}">${g.itens.map(btn).join('')}</div>`).join('');
    }

    // fotos: a principal + até 4 extras, passando para o lado
    function fotosHtml(a) {
        const fotos = [st.foto].concat(st.galeria || []).filter(Boolean);
        if (!fotos.length) return '';
        if (fotos.length === 1) return `<div class="res-foto" style="background-image:url('${fotos[0]}')" role="img" aria-label="Foto da ${esc(a.nome)}"></div>`;
        return `<div class="res-gal-wrap"><div class="res-gal" id="res-gal">${fotos.map((f, i) => `<div class="res-foto" style="background-image:url('${f}')" role="img" aria-label="Foto ${i + 1} de ${fotos.length} da ${esc(a.nome)}"></div>`).join('')}</div><span class="res-gal-n" id="res-gal-n">1/${fotos.length}</span></div>`;
    }
    // WhatsApp, Como chegar e quando abre hoje
    function acoesHtml(a) {
        const hoje = A.agoraLocal().data, f = (a.funcionamento || {})[A.diaSemana(hoje)];
        const horas = A.horariosDoDia(f, a.duracao);
        const aberto = f && !f.fechado && horas.length ? `Aberto hoje · ${esc(f.abre)} às ${esc(f.fecha)}` : 'Fechado hoje';
        const cid = a.cidade || '';
        const unidades = [];
        if (a.endereco) unidades.push({ nome: Object.values(a.locais || {}).length ? (a.nome || 'Unidade principal') : '', endereco: [a.endereco, cid].filter(Boolean).join(', ') });
        Object.values(a.locais || {}).forEach((l) => { if (l && l.endereco) unidades.push({ nome: l.nome || 'Outra unidade', endereco: [l.endereco, cid].filter(Boolean).join(', ') }); });
        if (!unidades.length && cid) unidades.push({ nome: '', endereco: cid });
        const mapa = (u) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(u.endereco);
        const precos = Object.values(a.quadras || {}).filter((q) => q.ativa !== false && q.preco > 0).map((q) => q.preco);
        const chegar = unidades.length === 1 ? `<a class="btn btn-cinza" href="${mapa(unidades[0])}" target="_blank" rel="noopener">${ic('pin')}Como chegar</a>`
            : unidades.length > 1 ? `<button type="button" class="btn btn-cinza" id="res-chegar" aria-expanded="false">${ic('pin')}Como chegar</button>` : '';
        return `<div class="res-info"><span class="res-aberto ${f && !f.fechado && horas.length ? 'on' : ''}">${aberto}</span>${precos.length ? `<span class="res-preco">a partir de <b>${R(Math.min.apply(null, precos))}</b>/hora</span>` : ''}</div>
            <div class="res-acoes">
                ${a.whats ? `<a class="btn btn-zap" href="${A.linkWhats(a.whats, 'Olá! Vi a ' + a.nome + ' no Cabeção Arenas.')}" target="_blank" rel="noopener">${ic('zap')}WhatsApp</a>` : ''}
                ${chegar}
            </div>
            ${unidades.length > 1 ? `<div class="res-locais hidden" id="res-locais"><p class="sub">Escolha a unidade:</p>${unidades.map((u) => `<a class="res-local" href="${mapa(u)}" target="_blank" rel="noopener">${ic('pin')}<span><b>${esc(u.nome)}</b><small>${esc(u.endereco)}</small></span></a>`).join('')}</div>` : ''}`;
    }
    // cada etiqueta conhecida ganha seu ícone; as criadas pelo dono usam um traço genérico
    function iconeTag(t) {
        const n = String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const mapa = [['vestiario', 'vestiario'], ['bar', 'bar'], ['lanchonete', 'bar'], ['estacionamento', 'estacionamento'], ['churrasq', 'churrasqueira'], ['bola', 'bola'], ['colete', 'colete'], ['ilumin', 'iluminacao'], ['wi-fi', 'wifi'], ['wifi', 'wifi']];
        const h = mapa.find(([k]) => n.includes(k));
        return h ? h[1] : 'outro';
    }
    const NOMES_PAG = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' };
    function sobreHtml(a) {
        const tags = Object.values(a.tags || {}).filter((t) => typeof t === 'string' && t);
        const pag = Object.keys(NOMES_PAG).filter((k) => (a.pagamento || {})[k]);
        const sobre = typeof a.sobre === 'string' ? a.sobre.trim() : '';
        if (!sobre && !tags.length && !pag.length) return '';
        return `<div class="card res-sobre"><h2>Sobre a arena</h2>${sobre ? `<p>${esc(sobre)}</p>` : ''}${tags.length ? `<div class="vt-tags">${tags.map((t) => `<span><svg class="i i-sm"><use href="#t-${iconeTag(t)}"/></svg>${esc(t)}</span>`).join('')}</div>` : ''}${pag.length ? `<p class="res-pag"><b>Pagamento:</b> ${pag.map((k) => NOMES_PAG[k]).join(' · ')}<small>Combinado direto com a arena pelo WhatsApp. Nada é cobrado aqui.</small></p>` : ''}</div>`;
    }

    function desenharFormulario(semRolar) {
        const e = st.escolha, a = st.arena, qn = ((a.quadras || {})[e.quadra] || {}).nome || '';
        let salvo = {}; try { salvo = JSON.parse(localStorage.getItem('arena_cliente') || '{}'); } catch (x) { /* ok */ }
        if (st.perfil && (st.perfil.nome || st.perfil.fone)) salvo = { nome: st.perfil.nome || salvo.nome, fone: st.perfil.fone || salvo.fone };
        else if (st.cliente && st.cliente.displayName && !salvo.nome) salvo.nome = st.cliente.displayName;
        $('form-area').innerHTML = `
            <div class="card" style="margin-top:16px;border-color:rgba(20,181,81,.45);">
                <h2>${A.dataBR(e.data, true)} às ${e.hora}</h2>
                <p class="sub">${esc(qn)} · ${R(e.valor)}</p>
                <div class="campo"><label for="pd-nome">Seu nome</label><input id="pd-nome" maxlength="60" autocomplete="name" value="${esc(salvo.nome || '')}"></div>
                <div class="campo"><label for="pd-fone">Seu WhatsApp</label><input id="pd-fone" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(88) 99999-9999" value="${esc(salvo.fone || '')}"></div>
                <div class="campo"><label for="pd-obs">Recado (opcional)</label><input id="pd-obs" maxlength="200" placeholder="Ex.: somos 10, precisamos de bola"></div>
                <p class="aviso-publico">Seu nome e WhatsApp vão só para a ${esc(a.nome)}, para confirmar a reserva. Ninguém mais vê. <a href="../politica-privacidade.html">Privacidade</a></p>
                ${st.cliente ? '' : '<p class="aviso-publico"><a href="conta.html">Entre na sua conta</a> para salvar seus dados e ver seus pedidos.</p>'}
                <div id="pd-erro" class="erro hidden" role="alert"></div>
                <div class="btns"><button type="button" class="btn btn-verde" id="pd-ok">Pedir reserva · ${R(e.valor)}</button></div>
            </div>`;
        if (!semRolar) $('form-area').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('pd-ok').onclick = enviar;
    }

    async function enviar() {
        const e = st.escolha, a = st.arena, btn = $('pd-ok');
        const pedido = { data: e.data, quadra: e.quadra, hora: e.hora, nome: $('pd-nome').value.trim().replace(/\s+/g, ' '), fone: A.normalizarFone($('pd-fone').value), valor: e.valor, em: Date.now() };
        const obs = $('pd-obs').value.trim(); if (obs) pedido.obs = obs.slice(0, 200);
        const erro = A.validarPedido({ ...pedido, fone: $('pd-fone').value }, a);
        const mostrarErro = (m) => { const el = $('pd-erro'); el.textContent = m; el.classList.remove('hidden'); };
        if (erro) return mostrarErro(erro);
        if (st.ocupacao[A.chaveSlot(e.quadra, e.hora)]) return mostrarErro('Esse horário acabou de ser reservado. Escolha outro.');
        btn.disabled = true; btn.setAttribute('aria-busy', 'true');
        try {
            // login anônimo + pedido e "último pedido" gravados juntos: as regras recusam outro em menos de 20 s
            const u = await fb.anonimo();
            pedido.uid = u.uid;
            const pid = A.idNovo();
            const varios = { ['arenas_pedidos/' + id + '/' + pid]: pedido, ['arenas_limite/' + u.uid]: fb.agora() };
            // quem tem conta guarda o pedido na lista "Meus pedidos"
            if (!u.isAnonymous) {
                const meu = { arena: id, nomeArena: String(a.nome || '').slice(0, 60), data: pedido.data, hora: pedido.hora, quadra: String(((a.quadras || {})[pedido.quadra] || {}).nome || '').slice(0, 60), em: pedido.em };
                if (pedido.valor) meu.valor = pedido.valor;
                varios['arenas_clientes/' + u.uid + '/pedidos/' + pid] = meu;
                if (!st.perfil || !st.perfil.nome) varios['arenas_clientes/' + u.uid + '/nome'] = pedido.nome;
                if (!st.perfil || !st.perfil.fone) varios['arenas_clientes/' + u.uid + '/fone'] = pedido.fone;
            }
            await fb.mudarVarios(varios);
            try { localStorage.setItem('arena_cliente', JSON.stringify({ nome: pedido.nome, fone: pedido.fone })); } catch (x) { /* ok */ }
            st.concluido = true;
            concluido(pedido);
            if (window.ArenasFx) window.ArenasFx.gol('Pedido enviado para a ' + (st.arena.nome || 'arena') + '!');
        } catch (x) {
            btn.disabled = false; btn.removeAttribute('aria-busy');
            delete pedido.uid;
            mostrarErro(/permission|denied/i.test(String((x && (x.code || x.message)) || ''))
                ? 'Espere alguns segundos antes de mandar outro pedido e tente de novo.'
                : 'Não consegui enviar agora. Confira a internet e tente de novo.');
        }
    }

    function concluido(p) {
        const a = st.arena;
        const pg = Object.keys(NOMES_PAG).filter((k) => (a.pagamento || {})[k]).map((k) => NOMES_PAG[k]);
        const pagTxt = (pg.length ? 'Formas de pagamento: ' + pg.join(', ') + '. ' : '') + 'O pagamento é combinado com a arena pelo WhatsApp' + ((a.pagamento || {}).pix ? ' (se for Pix, ela envia a chave por lá).' : '.');
        const qn = ((a.quadras || {})[p.quadra] || {}).nome || '';
        $('pub').innerHTML = `
            <div class="ok-tela">
                <div class="ok-selo">${ic('check')}</div>
                <h1>Pedido enviado</h1>
                <p class="sub">A ${esc(a.nome)} confirma com você pelo WhatsApp.</p>
                <div class="ticket">
                    <div class="ticket-topo"><img src="${esc(a.logo || '../img/icon-192.png')}" alt=""><div><b>${esc(a.nome)}</b><small>${esc([a.endereco, a.cidade].filter(Boolean).join(' · '))}</small></div></div>
                    <div class="ticket-corte"></div>
                    <dl class="ticket-dados">
                        <div><dt>Data</dt><dd>${A.dataBR(p.data, true)}</dd></div>
                        <div><dt>Horário</dt><dd class="num">${esc(p.hora)}</dd></div>
                        <div><dt>Quadra</dt><dd>${esc(qn)}</dd></div>
                        <div><dt>Valor</dt><dd class="num">${p.valor ? R(p.valor) : 'a combinar'}</dd></div>
                    </dl>
                    <p class="ticket-status">Aguardando a arena confirmar</p>
                </div>
                ${a.whats ? `<a class="btn btn-zap" href="${A.linkWhats(a.whats, A.textoPedidoCliente(a, p))}" target="_blank" rel="noopener">${ic('zap')}Avisar a arena no WhatsApp</a>` : ''}
                <p class="aviso-publico" style="margin-top:12px;">${pagTxt}</p>
                <div class="btns btns-2" style="margin-top:14px;">
                    <button type="button" class="btn btn-cinza" id="outro">Outro horário</button>
                    <a class="btn btn-cinza" href="${st.cliente ? 'conta.html' : 'index.html'}">${st.cliente ? 'Meus pedidos' : 'Outras arenas'}</a>
                </div>
            </div>${legal}`;
        $('outro').onclick = () => { st.escolha = null; st.concluido = false; chaveTela = ''; desenhar(); };
    }

    if (window.fb) iniciar(); else window.addEventListener('fb-pronto', iniciar, { once: true });
})();

// vídeo do topo (mudo; parado para quem pediu menos animação)
(function () {
    var v = document.querySelector('.pub-video');
    if (!v) return;
    v.muted = true;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { v.removeAttribute('autoplay'); v.pause(); return; }
    var p = v.play && v.play();
    if (p && p.catch) p.catch(function () {});
})();
