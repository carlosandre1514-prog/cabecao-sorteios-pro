// =====================================================================
// reservar.js — página pública de reservas de uma arena (reservar.html?a=<id>)
//   &d=2026-12-24&q=<quadra>&h=2000 já abre com o horário escolhido (vem da vitrine).
// O cliente vê só "livre" ou "ocupado" (nunca o nome de quem reservou), escolhe o horário e manda o
// pedido; a arena responde pelo painel e a resposta aparece aqui e em "Minha conta".
// O pagamento é combinado direto com a arena, no WhatsApp.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast } = window.Base;
    const R = (v) => A.reais(v).replace(',00', '');
    const params = new URLSearchParams(location.search);
    const id = (params.get('a') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const st = { arena: null, data: A.agoraLocal().data, quadra: null, dias: {}, fixasPub: {}, escolha: null, pararDia: null, galeria: [] };
    let fb = null, chaveTela = '';
    const max = () => Number((st.arena || {}).diasAntecedencia) || 14;
    const legal = '<p class="rodape"><a href="index.html">Todas as arenas</a> · <a href="../termos-uso.html">Termos</a> · <a href="../politica-privacidade.html">Privacidade</a></p>';
    const NOMES_PAG = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' };

    // tela verde só com um recado (texto já seguro, pode ter link)
    const aviso = (titulo, html, botao) => { chaveTela = ''; $('pub').innerHTML = `<div class="espera gramado"><img src="img/simbolo.webp" width="80" height="85" alt=""><h1>${esc(titulo)}</h1><p>${html}</p>${botao || ''}<a href="index.html">Ver todas as arenas</a></div>`; };
    const botaoZap = (a) => (a.whats ? `<a class="btn btn-ouro" href="${A.linkWhats(a.whats, 'Olá! Quero reservar um horário.')}" target="_blank" rel="noopener">${ic('zap')}Falar com a arena</a>` : '');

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
            document.title = 'Reservar em ' + a.nome;
            if (a.temFoto && st.foto === undefined) {
                st.foto = null;
                fb.ler('arenas_fotos/' + id).then((f) => { if (Base.fotoSegura(f)) { st.foto = f; desenhar(); } }).catch(() => {});
            }
            if (primeira) {
                for (let n = 1; n <= Math.min(4, Number(a.nGaleria) || 0); n++) fb.ler('arenas_galeria/' + id + '/' + n).then((f) => { if (Base.fotoSegura(f)) { st.galeria[n - 1] = f; desenhar(); } }).catch(() => {});
                pedidoDoLink();
                // a arena só recebe pedidos depois de aprovada pelo Cabeção Arenas
                fb.ouvir('arenas_aprovadas/' + id, (v) => { st.aprovada = !!v; desenhar(); });
                fb.ouvir('arenas_fixas_pub/' + id, (v) => { st.fixasPub = v || {}; desenhar(); });
                ouvirDia();
                // quantos horários livres cada dia tem (uma leitura só, de hoje até o limite da arena)
                const hoje = A.agoraLocal().data;
                fb.lerEntre('arenas_ocupacao/' + id, hoje, A.somarDias(hoje, max())).then((v) => { st.dias = { ...(v || {}), ...st.dias }; st.leuDias = true; desenhar(); }).catch(() => {});
            }
            desenhar();
        });
    }
    // horário que veio no link da vitrine
    function pedidoDoLink() {
        const d = params.get('d') || '', q = params.get('q') || '', h = params.get('h') || '', hoje = A.agoraLocal().data;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < hoje || d > A.somarDias(hoje, max())) return;
        st.data = d; st.quadra = q || null;
        if (/^\d{4}$/.test(h)) st.doLink = h.slice(0, 2) + ':' + h.slice(2);
    }
    function ouvirDia() {
        if (st.pararDia) st.pararDia();
        const dia = st.data;
        st.pararDia = fb.ouvir('arenas_ocupacao/' + id + '/' + dia, (v) => { st.dias[dia] = v || {}; if (dia === st.data) st.leuDia = dia; desenhar(); });
    }
    const doDia = (d) => A.livresPublico({ arena: st.arena, data: d, ocupacao: st.dias[d] || {}, fixasPub: st.fixasPub });

    // redesenha só quando algo mudou
    function desenhar() {
        const a = st.arena; if (!a || st.concluido || st.aprovada === undefined) return;
        if (!st.aprovada) return aviso(a.nome, 'Esta arena ainda está sendo liberada pelo Cabeção Arenas. Enquanto isso, reserve direto com ela.', botaoZap(a));
        if (a.aceitaPedidos === false) return aviso(a.nome, 'As reservas pelo link estão fechadas no momento.', botaoZap(a));
        const chave = JSON.stringify([a, st.data, st.quadra, st.dias, st.fixasPub, A.agoraLocal().minuto, st.foto ? 1 : 0, st.galeria.filter(Boolean).length, st.escolha && st.escolha.hora]);
        if (chave === chaveTela) return;
        chaveTela = chave;
        const hoje = A.agoraLocal().data, dias = [];
        for (let i = 0; i <= max(); i++) dias.push(A.somarDias(hoje, i));
        const quadras = doDia(st.data);
        if (!quadras.some((q) => q.quadraId === st.quadra)) st.quadra = quadras[0] ? quadras[0].quadraId : null;
        const q = quadras.find((x) => x.quadraId === st.quadra), livres = q ? q.slots.filter((s) => s.livre && !s.passou).length : 0;
        const vista = st.data + st.quadra, entra = st.ultima !== vista; st.ultima = vista;
        const rolagem = { dias: ($('rs-dias') || {}).scrollLeft, quadras: ($('rs-quadras') || {}).scrollLeft, foto: ($('rs-gal') || {}).scrollLeft };
        $('pub').innerHTML = `<div class="dentro rs-pc" style="padding-inline:0">
            <div>
                ${capaHtml(a)}
                <div class="rs-corpo dentro">
                    ${nomeHtml(a)}
                    <div class="so-pc">${sobreHtml(a)}</div>
                </div>
            </div>
            <div class="rs-marca dentro">
                <h2 class="rs-tit">Escolha o dia</h2>
                <div class="dias" id="rs-dias">${dias.map((d) => {
                    const abre = A.horariosDoDia((a.funcionamento || {})[A.diaSemana(d)], a.duracao).length;
                    const n = abre && (st.leuDias || st.dias[d]) ? doDia(d).reduce((s, x) => s + x.slots.filter((y) => y.livre && !y.passou).length, 0) : null;
                    return `<button type="button" class="dia ${d === st.data ? 'on' : ''} ${!abre ? 'fechado' : n === 0 ? 'cheio' : ''}" data-data="${d}" aria-pressed="${d === st.data}"><span>${d === hoje ? 'hoje' : A.DIAS[A.diaSemana(d)]}</span><b>${Number(d.slice(8))}</b><small>${!abre ? 'fechada' : n === null ? '&nbsp;' : n === 0 ? 'cheio' : n + (n === 1 ? ' livre' : ' livres')}</small></button>`;
                }).join('')}</div>
                ${quadras.length > 1 ? `<div class="chips rs-quadras" id="rs-quadras">${quadras.map((x) => `<button type="button" class="chip ${x.quadraId === st.quadra ? 'on' : ''}" data-quadra="${esc(x.quadraId)}" aria-pressed="${x.quadraId === st.quadra}">${esc(x.quadraNome)}${x.tipo && !x.quadraNome.toLowerCase().includes(x.tipo.toLowerCase()) ? ' · ' + esc(x.tipo) : ''}</button>`).join('')}</div>` : ''}
                <h2 class="rs-tit">${esc(A.dataBR(st.data, true).replace(/\/\d{4}$/, '').replace(/^./, (c) => c.toUpperCase()))}<small>${livres} ${livres === 1 ? 'horário livre' : 'horários livres'}</small></h2>
                ${horariosHtml(q, entra)}
            </div>
            <div class="dentro so-cel">${sobreHtml(a)}</div>
        </div>${legal}`;
        ligar();
        if ($('rs-dias')) { if (rolagem.dias !== undefined) $('rs-dias').scrollLeft = rolagem.dias; else { const on = document.querySelector('.dia.on'); if (on) $('rs-dias').scrollLeft = on.offsetLeft - $('rs-dias').offsetLeft - 120; } }
        if ($('rs-quadras') && rolagem.quadras) $('rs-quadras').scrollLeft = rolagem.quadras;
        if ($('rs-gal') && rolagem.foto) $('rs-gal').scrollLeft = rolagem.foto;
        vigiarEscolha(q);
    }
    function ligar() {
        const c = $('pub');
        c.querySelectorAll('[data-data]').forEach((b) => b.onclick = () => { st.data = b.dataset.data; ouvirDia(); desenhar(); });
        c.querySelectorAll('[data-quadra]').forEach((b) => b.onclick = () => { st.quadra = b.dataset.quadra; desenhar(); });
        c.querySelectorAll('[data-hora]').forEach((b) => b.onclick = () => escolher(b.dataset.hora, Number(b.dataset.preco)));
        const mapa = $('rs-chegar'); if (mapa) mapa.onclick = () => escolherUnidade();
        $('rs-manda').onclick = async () => {
            const url = location.origin + location.pathname + '?a=' + encodeURIComponent(id);
            if (navigator.share) navigator.share({ title: st.arena.nome, text: 'Reserve na ' + st.arena.nome, url }).catch(() => {});
            else toast(await Base.copiar(url) ? 'Link copiado' : url);
        };
        const gal = $('rs-gal');
        if (gal) gal.onscroll = () => { const el = $('rs-n'); if (el) el.textContent = Math.round(gal.scrollLeft / gal.clientWidth) + 1 + ' de ' + gal.children.length; };
    }

    // ---------- partes da página ----------
    function capaHtml(a) {
        const fotos = [st.foto].concat(st.galeria).filter(Boolean);
        return `<div class="rs-capa gramado ${fotos.length ? '' : 'sem-foto'}"><a class="rs-volta" href="index.html" aria-label="Todas as arenas">${ic('back')}</a><button type="button" class="rs-manda" id="rs-manda" aria-label="Mandar o link desta arena">${ic('share')}</button>
            ${fotos.length ? `<div class="rs-gal" id="rs-gal">${fotos.map((f, i) => `<img src="${f}" alt="Foto ${i + 1} de ${fotos.length} da ${esc(a.nome)}">`).join('')}</div>${fotos.length > 1 ? `<span class="rs-n" id="rs-n">1 de ${fotos.length}</span>` : ''}` : ''}</div>`;
    }
    function unidadesDe(a) {
        const cid = a.cidade || '', outras = Object.values(a.locais || {}).filter((l) => l && l.endereco), u = [];
        if (a.endereco) u.push({ nome: outras.length ? a.nome : '', endereco: [a.endereco, cid].filter(Boolean).join(', ') });
        outras.forEach((l) => u.push({ nome: l.nome || 'Outra unidade', endereco: [l.endereco, cid].filter(Boolean).join(', ') }));
        if (!u.length && cid) u.push({ nome: '', endereco: cid });
        return u;
    }
    const mapaDe = (u) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(u.endereco);
    function nomeHtml(a) {
        const f = (a.funcionamento || {})[A.diaSemana(A.agoraLocal().data)], abre = f && !f.fechado && A.horariosDoDia(f, a.duracao).length, u = unidadesDe(a);
        return `<div class="rs-nome"><img src="${esc(Base.logoSeguro(a.logo))}" alt=""><div><h1>${esc(a.nome)}</h1><p>${esc([a.endereco, a.cidade].filter(Boolean).join(', '))}</p><p><span class="rs-aberto ${abre ? '' : 'nao'}">${abre ? 'Aberta hoje' : 'Fechada hoje'}</span>${abre ? `, das ${esc(f.abre)} às ${esc(f.fecha)}` : ''}</p></div></div>
            <div class="rs-acoes">
                ${a.whats ? `<a class="btn" href="${A.linkWhats(a.whats, 'Olá! Vi a ' + a.nome + ' no Cabeção Arenas.')}" target="_blank" rel="noopener">${ic('zap')}WhatsApp</a>` : ''}
                ${u.length === 1 ? `<a class="btn" href="${esc(mapaDe(u[0]))}" target="_blank" rel="noopener">${ic('pin')}Como chegar</a>` : u.length ? `<button type="button" class="btn" id="rs-chegar">${ic('pin')}Como chegar</button>` : ''}
            </div>`;
    }
    function escolherUnidade() {
        Base.abrirSheet('Qual unidade?', `<div class="lista sheet-menu">${unidadesDe(st.arena).map((u) => `<a class="lista-item" href="${esc(mapaDe(u))}" target="_blank" rel="noopener">${ic('pin')}<span class="li-txt"><span class="li-titulo">${esc(u.nome)}</span><span class="li-sub">${esc(u.endereco)}</span></span></a>`).join('')}</div>`);
    }
    // horários que já passaram não aparecem; o resto vem separado em manhã, tarde e noite
    function horariosHtml(q, entra) {
        const recado = (t, s) => `<div class="card vazio rs-vazio">${ic('calendar')}<h3>${t}</h3><p>${s}</p></div>`;
        if (!q || !q.slots.length) return recado('Fechada neste dia', 'Escolha outro dia acima.');
        const vis = q.slots.filter((s) => !s.passou);
        if (!vis.length) return recado('Os horários de hoje já passaram', 'Escolha outro dia acima.');
        const periodo = (s) => { const h = Number(s.hora.slice(0, 2)); return h >= 5 && h < 12 ? 'Manhã' : h >= 12 && h < 18 ? 'Tarde' : 'Noite'; };
        const grupos = []; vis.forEach((s) => { const p = periodo(s); let g = grupos.find((x) => x.p === p); if (!g) grupos.push(g = { p, itens: [] }); g.itens.push(s); });
        return grupos.map((g) => `<h3 class="rs-periodo">${g.p}</h3><div class="rs-horas ${entra ? 'entra' : ''}">${g.itens.map((s) => `<button type="button" class="rs-hora ${st.escolha && st.escolha.hora === s.hora && st.escolha.data === st.data && st.escolha.quadra === st.quadra ? 'on' : ''}" ${s.livre ? `data-hora="${s.hora}" data-preco="${s.preco}"` : 'disabled'}><b>${s.hora}</b><small>${s.livre ? R(s.preco) : 'ocupado'}</small></button>`).join('')}</div>`).join('');
    }
    // cada etiqueta conhecida ganha seu ícone; as criadas pelo dono usam o "certo"
    function iconeTag(t) {
        const n = String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const h = [['vestiario', 't-vestiario'], ['bar', 't-bar'], ['lanchonete', 't-bar'], ['estacionamento', 't-estacionamento'], ['churrasq', 't-churrasqueira'], ['bola', 'ball'], ['colete', 't-colete'], ['ilumin', 't-iluminacao'], ['wi-fi', 't-wifi'], ['wifi', 't-wifi']].find(([k]) => n.includes(k));
        return h ? h[1] : 'check';
    }
    function sobreHtml(a) {
        const tags = Object.values(a.tags || {}).filter((t) => typeof t === 'string' && t);
        const pag = Object.keys(NOMES_PAG).filter((k) => (a.pagamento || {})[k]).map((k) => NOMES_PAG[k]);
        const sobre = typeof a.sobre === 'string' ? a.sobre.trim() : '';
        if (!sobre && !tags.length && !pag.length) return '';
        return `<h2 class="rs-tit">Sobre a arena</h2><div class="card rs-sobre">${sobre ? `<p>${esc(sobre)}</p>` : ''}${tags.length ? `<ul class="rs-tags">${tags.map((t) => `<li>${ic(iconeTag(t))}${esc(t)}</li>`).join('')}</ul>` : ''}${pag.length ? `<p class="rs-pag"><b>Pagamento: ${esc(pag.join(', '))}.</b> ${A.comoPaga(a)} Nada é cobrado por aqui.</p>` : ''}</div>`;
    }

    // ---------- pedido ----------
    function escolher(hora, valor) {
        st.escolha = { data: st.data, quadra: st.quadra, hora, valor };
        desenhar();
        const e = st.escolha, a = st.arena, qn = ((a.quadras || {})[e.quadra] || {}).nome || '';
        let salvo = {}; try { salvo = JSON.parse(localStorage.getItem('arena_cliente') || '{}'); } catch (x) { /* ok */ }
        if (st.perfil && (st.perfil.nome || st.perfil.fone)) salvo = { nome: st.perfil.nome || salvo.nome, fone: st.perfil.fone || salvo.fone };
        else if (st.cliente && st.cliente.displayName && !salvo.nome) salvo.nome = st.cliente.displayName;
        Base.abrirSheet('Pedir reserva', `
            <div class="pd-resumo gramado"><b>${esc(A.dataBR(e.data, true).replace(/\/\d{4}$/, ''))}, ${e.hora}</b><span>${esc(qn)}</span><strong>${R(e.valor)}</strong></div>
            <form id="pd-form" novalidate>
                <div class="campo"><label for="pd-nome">Seu nome</label><input type="text" id="pd-nome" maxlength="60" autocomplete="name" value="${esc(salvo.nome || '')}"></div>
                <div class="campo"><label for="pd-fone">Seu WhatsApp</label><input type="tel" id="pd-fone" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(88) 99999-9999" value="${esc(A.formatarFone(salvo.fone || ''))}"></div>
                <div class="campo"><label for="pd-obs">Recado para a arena (opcional)</label><input type="text" id="pd-obs" maxlength="200" placeholder="Somos 10, precisamos de bola"></div>
                <div id="pd-erro" class="aviso-faixa perigo hidden" style="margin:16px 0 0" role="alert"></div>
                <button type="submit" class="btn btn-ouro pd-ok" id="pd-ok">Pedir reserva</button>
            </form>
            <p class="dica">Só a ${esc(a.nome)} recebe seu nome e WhatsApp, para confirmar. <a href="../politica-privacidade.html">Privacidade</a>${st.cliente ? '' : '. <a href="conta.html">Entre na sua conta</a> para acompanhar seus pedidos.'}</p>`, (p) => {
            p.querySelector('#pd-form').onsubmit = (ev) => { ev.preventDefault(); enviar(); };
            if (!salvo.nome && matchMedia('(min-width: 900px)').matches) p.querySelector('#pd-nome').focus();
        });
    }
    // o horário escolhido foi ocupado por outra pessoa enquanto o painel estava aberto? E o horário que veio no link?
    function vigiarEscolha(q) {
        const e = st.escolha;
        if (e && (st.dias[e.data] || {})[A.chaveSlot(e.quadra, e.hora)]) { st.escolha = null; Base.fecharSheet(); toast('Esse horário acabou de ser reservado. Escolha outro.', 'erro'); return desenhar(); }
        if (st.doLink && st.leuDia === st.data) {
            const s = q && q.slots.find((x) => x.hora === st.doLink); st.doLink = null;
            if (s && s.livre && !s.passou) escolher(s.hora, s.preco); else toast('Esse horário já foi reservado. Veja os outros.', 'erro');
        }
    }
    async function enviar() {
        const e = st.escolha, a = st.arena, btn = $('pd-ok');
        const mostrarErro = (m) => { const el = $('pd-erro'); if (!el) return toast(m, 'erro'); el.textContent = m; el.classList.remove('hidden'); };
        if (!e) return mostrarErro('Escolha o horário de novo.');
        const pedido = { data: e.data, quadra: e.quadra, hora: e.hora, nome: $('pd-nome').value.trim().replace(/\s+/g, ' '), fone: A.normalizarFone($('pd-fone').value), valor: e.valor, em: Date.now() };
        const obs = $('pd-obs').value.trim(); if (obs) pedido.obs = obs.slice(0, 200);
        const erro = A.validarPedido({ ...pedido, fone: $('pd-fone').value }, a);
        if (erro) return mostrarErro(erro);
        if ((st.dias[e.data] || {})[A.chaveSlot(e.quadra, e.hora)]) return mostrarErro('Esse horário acabou de ser reservado. Escolha outro.');
        Base.ocupado(btn, true);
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
            Base.fecharSheet();
            concluido(pedido, pid);
        } catch (x) {
            Base.ocupado(btn, false);
            mostrarErro(/permission|denied/i.test(String((x && (x.code || x.message)) || ''))
                ? 'Espere alguns segundos antes de mandar outro pedido e tente de novo.'
                : 'Não consegui enviar agora. Confira a internet e tente de novo.');
        }
    }

    // ---------- pedido enviado: o "ingresso", que muda sozinho quando a arena responde ----------
    function concluido(p, pid) {
        const a = st.arena, qn = ((a.quadras || {})[p.quadra] || {}).nome || '';
        const pg = Object.keys(NOMES_PAG).filter((k) => (a.pagamento || {})[k]).map((k) => NOMES_PAG[k]);
        $('pub').innerHTML = `<div class="ing-tela gramado"><div class="dentro">
            <h1 id="ing-tit">Pedido enviado</h1><p id="ing-sub">A ${esc(a.nome)} responde por aqui e pelo WhatsApp.</p>
            <div class="ingresso">
                <div class="ing-cab"><img src="${esc(Base.logoSeguro(a.logo))}" alt=""><div><b>${esc(a.nome)}</b><small>${esc([a.endereco, a.cidade].filter(Boolean).join(', '))}</small></div></div>
                <div class="ing-data"><b>${esc(p.hora)}</b><span>${esc(A.dataBR(p.data, true).replace(/\/\d{4}$/, '').replace(', ', ',\n'))}</span></div>
                <div class="ing-corte"></div>
                <div class="ing-linha"><span>${esc(qn)}</span><b>${p.valor ? R(p.valor) : 'a combinar'}</b></div>
                <div class="ing-status" id="ing-status" role="status"><i class="ponto"></i><span>Aguardando a arena responder</span></div>
            </div>
            <div class="ing-acoes">
                ${a.whats ? `<a class="btn btn-ouro" href="${A.linkWhats(a.whats, A.textoPedidoCliente(a, p))}" target="_blank" rel="noopener">${ic('zap')}Avisar a arena no WhatsApp</a>` : ''}
                <div class="dois-botoes" style="margin:0"><button type="button" class="btn btn-cal" id="outro">Outro horário</button><a class="btn btn-cal" href="${st.cliente ? 'conta.html' : 'index.html'}">${st.cliente ? 'Meus pedidos' : 'Outras arenas'}</a></div>
                <button type="button" class="btn-texto" id="ing-cancelar" style="color:var(--sobre-campo-2)">Cancelar este pedido</button>
            </div>
            <p class="ing-pag">${pg.length ? 'A arena aceita ' + esc(pg.map((x) => (x === 'Pix' ? x : x.toLowerCase())).join(', ').replace(/, ([^,]*)$/, ' e $1')) + '. ' : ''}${A.comoPaga(a)} O Cabeção não cobra nada.</p>
        </div></div>`;
        window.scrollTo(0, 0);
        const parar = fb.ouvir('arenas_respostas/' + id + '/' + pid, (v) => {
            const el = $('ing-status'); if (!el || (v !== 'sim' && v !== 'nao')) return;
            el.className = 'ing-status ' + v;
            el.innerHTML = v === 'sim' ? ic('check') + '<span>Reserva confirmada</span>' : ic('x') + '<span>A arena não pôde aceitar</span>';
            $('ing-tit').textContent = v === 'sim' ? 'Horário garantido' : 'Não deu desta vez';
            $('ing-sub').textContent = v === 'sim' ? 'Chegue uns minutos antes e bom jogo.' : 'Escolha outro horário ou fale com a arena.';
            $('ing-cancelar').hidden = true;
            if (v === 'sim' && window.ArenasFx) window.ArenasFx.gol('Reserva confirmada!');
        });
        $('outro').onclick = () => { parar(); st.escolha = null; st.concluido = false; chaveTela = ''; desenhar(); window.scrollTo(0, 0); };
        $('ing-cancelar').onclick = async () => {
            if (!await Base.confirmar({ titulo: 'Cancelar o pedido?', texto: 'O horário continua livre para outra pessoa pedir.', ok: 'Cancelar pedido', perigo: true })) return;
            try { await cancelar(pid); toast('Pedido cancelado'); $('outro').click(); } catch (x) { toast('Não consegui cancelar. Avise a arena pelo WhatsApp.', 'erro'); }
        };
    }
    async function cancelar(pid) {
        const v = { ['arenas_pedidos/' + id + '/' + pid]: null };
        if (st.cliente) v['arenas_clientes/' + st.cliente.uid + '/pedidos/' + pid] = null;
        await fb.mudarVarios(v);
    }

    Base.quando(iniciar);
})();
