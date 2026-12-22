// =====================================================================
// painel-arena.js — o painel do dono da arena (Cabeção Arenas)
//   Agenda · Pedidos (do link público) · Mensalistas · Caixa · Arena (em painel-config.js)
// Cada tela tem um endereço (#agenda, #pedidos, #arena-quadras...): o botão voltar do celular funciona.
// As regras (horários, preços, mensalistas, financeiro) ficam em agenda.js; o Firebase em fb.js.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast, abrirSheet, fecharSheet, confirmar, ocupado } = window.Base;
    const R = (v) => A.reais(v).replace(',00', '');
    const TITULOS = { agenda: 'Agenda', pedidos: 'Pedidos', mensalistas: 'Mensalistas', caixa: 'Caixa', arena: 'Arena' };
    const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    const st = {
        user: null, arenaId: null, arena: null, aba: 'agenda', secao: '',
        data: A.agoraLocal().data, quadra: 'todas', verPassados: false,
        reservasDia: {}, fixas: {}, pedidos: null, periodo: 'semana', respostas: {},
        vista: 'dia', quadraSemana: null, semanaDe: null, semanaDados: {}, vitrine: '',
        pararDia: null, parar: []
    };
    let fb = null;
    const ehPC = () => window.matchMedia('(min-width: 960px)').matches;
    let eraPC = ehPC();
    window.addEventListener('resize', () => { if (ehPC() !== eraPC) { eraPC = ehPC(); desenharTopo(); desenhar(); } });

    // ---------- utilidades ----------
    function mostrar(qual) { ['carregando', 'tela-login', 'tela-criar', 'app'].forEach((x) => $(x).classList.toggle('hidden', x !== qual)); }
    const num = (v) => { const n = parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
    const virgula = (v) => (Number(v) || 0).toFixed(2).replace('.', ',');
    const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const caminho = (base, ...resto) => [base, st.arenaId, ...resto].join('/');
    const linkPublico = () => new URL('reservar.html?a=' + encodeURIComponent(st.arenaId), location.href).href;
    const erroTxt = (e) => (/permission/i.test(String(e && (e.code || e.message))) ? 'O banco de dados não deixou. Avise a administração do Cabeção Arenas.' : 'Não deu certo. Confira a internet e tente de novo.');
    const falhou = (e) => toast(erroTxt(e), 'erro');
    const nomeQ = (id) => ((st.arena.quadras || {})[id] || {}).nome || 'Quadra';
    const primeiro = (nome) => String(nome || '').trim().split(/\s+/)[0] || 'cliente';
    const diaMes = (d) => A.dataBR(d, true).replace(/\/\d{4}$/, '');          // "terça, 22/12"
    const linkZap = (fone, texto, conteudo, classe) => `<a class="${classe}" href="${esc(A.linkWhats(fone, texto))}" target="_blank" rel="noopener">${conteudo}</a>`;
    const vazio = (icone, titulo, texto, extra = '') => `<div class="vazio">${ic(icone)}<h3>${titulo}</h3><p>${texto}</p>${extra}</div>`;

    // ---------- entrar (só quem a administração criou; não existe cadastro aqui) ----------
    function ligarLogin() {
        const aviso = (m, ok) => { const e = $('lg-erro'); e.textContent = m; e.className = 'aviso-faixa ' + (ok ? 'ok' : 'perigo'); };
        $('form-login').addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = $('lg-email').value.trim(), senha = $('lg-senha').value;
            if (!email || !senha) return aviso('Preencha o e-mail e a senha.');
            ocupado($('lg-ok'), true);
            try { await fb.entrar(email, senha); }
            catch (er) {
                const c = (er && er.code) || '';
                aviso(/network/.test(c) ? 'Sem internet.' : /too-many/.test(c) ? 'Muitas tentativas. Espere um pouco e tente de novo.' : 'E-mail ou senha incorretos.');
            } finally { ocupado($('lg-ok'), false); $('lg-senha').value = ''; }
        });
        $('lg-esqueci').addEventListener('click', async () => {
            const email = $('lg-email').value.trim();
            if (!email) return aviso('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
            try { await fb.esqueci(email); } catch (er) { /* não revela se o e-mail existe */ }
            aviso('Se esse e-mail tiver acesso, chegou um link para criar outra senha. Olhe também o spam.', true);
        });
        $('cr-sair').addEventListener('click', () => fb.sair());
    }

    // ---------- abrir a arena e escutar o banco ----------
    function pararTudo() { st.parar.forEach((p) => { try { p(); } catch (e) { /* ok */ } }); st.parar = []; if (st.pararDia) st.pararDia(); st.pararDia = null; }
    function abrirArena(id) {
        pararTudo();
        st.arenaId = id; st.pedidos = null; st.pessoas = null;
        // a chave Pix fica num lugar privado (arenas_privado): só o dono lê. Arenas antigas guardavam em arenas/<id>/pix (público): migra sozinho.
        st.pix = undefined;
        st.parar.push(fb.ouvir('arenas_privado/' + id, (v) => {
            st.pix = (v && v.pix) || null;
            if (st.arena) st.arena = Object.assign({}, st.arena, { pix: st.pix });
        }));
        st.parar.push(fb.ouvir('arenas/' + id, (a) => {
            if (!a) return;
            if (a.pix) {
                if (!st.pix) { st.pix = a.pix; fb.mudarVarios({ ['arenas_privado/' + id + '/pix']: a.pix, ['arenas/' + id + '/pix']: null }).catch(() => {}); }
                else fb.mudarVarios({ ['arenas/' + id + '/pix']: null }).catch(() => {});
            }
            st.arena = Object.assign({}, a, { pix: st.pix || null }); desenharTopo(); desenhar(); sincronizarVitrine();
        }));
        st.aprovada = undefined;
        st.parar.push(fb.ouvir('arenas_aprovadas/' + id, (v) => {
            const antes = st.aprovada; st.aprovada = !!v;
            if (antes === st.aprovada) return;
            if (antes === false && st.aprovada && window.ArenasFx) window.ArenasFx.gol('Sua arena foi aprovada!');
            $('aviso-aprov').classList.toggle('hidden', st.aprovada !== false);
            st.vitrine = ''; if (st.arena) sincronizarVitrine();
        }));
        st.parar.push(fb.ouvir(caminho('arenas_fixas'), (v) => { st.fixas = v || {}; if (st.aba !== 'arena') desenhar(); }));
        st.parar.push(fb.ouvir(caminho('arenas_pedidos'), (v) => {
            const antes = st.pedidos; st.pedidos = v || {};
            const novos = antes ? Object.keys(st.pedidos).filter((k) => !antes[k]) : [];
            if (novos.length) { const p = st.pedidos[novos[0]]; toast(novos.length > 1 ? novos.length + ' pedidos novos' : `Pedido novo: ${primeiro(p.nome)}, ${A.dataBR(p.data)} às ${p.hora}`); if (navigator.vibrate) navigator.vibrate(120); }
            desenharBadge(); if (st.aba === 'pedidos') desenhar();
        }));
        ouvirDia();
        lerEndereco();
        mostrar('app');
    }
    function ouvirDia() {
        if (st.pararDia) st.pararDia();
        st.reservasDia = {};
        st.pararDia = fb.ouvir(caminho('arenas_reservas', st.data), (v) => {
            st.reservasDia = v || {};
            if (st.aba !== 'agenda') return;
            if (st.vista === 'semana' && ehPC()) carregarSemana(); else desenhar();
        });
    }
    function desenharTopo() {
        if (!st.arena) return;
        $('topo-nome').textContent = TITULOS[st.aba];
        $('topo-sub').textContent = st.arena.nome || 'Minha arena';
        $('lat-nome').textContent = st.arena.nome || 'Minha arena';
        const logo = Base.logoSeguro(st.arena.logo); $('topo-logo').src = logo; $('lat-logo').src = logo;
    }
    function desenharBadge() {
        const n = Object.keys(st.pedidos || {}).length, b = $('badge-pedidos');
        b.textContent = n; b.classList.toggle('hidden', !n);
        document.title = (n ? '(' + n + ') ' : '') + 'Painel da arena, Cabeção Arenas';
    }
    // lista pública de arenas: grava só os dados públicos, e só quando mudam
    function sincronizarVitrine() {
        if (!st.aprovada) return;   // só arena aprovada pelo administrador aparece na vitrine
        const v = A.resumoVitrine(st.arena), chave = JSON.stringify(v);
        if (chave === st.vitrine) return;
        st.vitrine = chave;
        (v ? fb.gravar('arenas_vitrine/' + st.arenaId, { ...v, atualizado: Date.now() }) : fb.apagar('arenas_vitrine/' + st.arenaId)).catch(() => { st.vitrine = ''; });
    }

    // ---------- navegação ----------
    const ORDEM = Object.keys(TITULOS);
    function ir(aba, secao = '') {
        const alvo = '#' + aba + (secao ? '-' + secao : '');
        if (location.hash === alvo) aplicarIda(aba, secao); else location.hash = alvo;
    }
    function lerEndereco() {
        const [, aba, secao] = /^#([a-z]+)(?:-([a-z]+))?$/.exec(location.hash) || [];
        aplicarIda(TITULOS[aba] ? aba : 'agenda', aba === 'arena' && secao ? secao : '');
    }
    window.addEventListener('hashchange', () => { if (st.arenaId) { fecharSheet(); lerEndereco(); } });
    function aplicarIda(aba, secao) {
        const mudou = aba !== st.aba || secao !== st.secao;
        const jeito = aba !== st.aba ? (ORDEM.indexOf(aba) > ORDEM.indexOf(st.aba) ? 'frente' : 'volta') : secao && !st.secao ? 'frente' : !secao && st.secao ? 'volta' : 'lado';
        st.aba = aba; st.secao = secao;
        document.querySelectorAll('.menu [data-aba]').forEach((x) => { const on = x.dataset.aba === aba; x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
        desenharTopo(); desenhar();
        if (!mudou) return;
        window.scrollTo(0, 0);
        const c = $('conteudo'); c.dataset.jeito = ''; void c.offsetWidth; c.dataset.jeito = jeito;   // anima só ao trocar de tela
        clearTimeout(aplicarIda.t); aplicarIda.t = setTimeout(() => { c.dataset.jeito = ''; }, 500);
    }
    document.querySelector('.menu').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) ir(b.dataset.aba); });
    $('btn-link').addEventListener('click', compartilharLink);
    $('lat-link').addEventListener('click', compartilharLink);
    async function compartilharLink() {
        const url = linkPublico(), texto = `Reserve sua quadra (${st.arena.nome}): ${url}`;
        if (navigator.share && !ehPC()) return navigator.share({ title: st.arena.nome, text: texto }).catch(() => {});
        abrirSheet('Link de reservas', `<p class="subtext">Mande no WhatsApp, coloque na bio do Instagram e no Google.</p><p class="link-ver">${esc(url)}</p><div class="dois-botoes">${linkZap('', texto, ic('zap') + 'WhatsApp', 'btn btn-secondary')}<button type="button" class="btn btn-primary" id="lk-copiar">${ic('copy')}Copiar link</button></div>`, (p) => {
            p.querySelector('#lk-copiar').onclick = async () => { const ok = await Base.copiar(url); toast(ok ? 'Link copiado' : 'Segure o link para copiar', ok ? '' : 'erro'); };
        });
    }
    function desenhar() {
        if (!st.arena) return;
        if (st.aba === 'arena') return window.ConfigArena.desenhar();
        ({ agenda: desenharAgenda, pedidos: desenharPedidos, mensalistas: desenharMensalistas, caixa: desenharCaixa })[st.aba]();
    }
    // de minuto em minuto a agenda anda sozinha (o horário "agora" e os que passaram)
    setInterval(() => { if (!document.hidden && st.arena && st.aba === 'agenda' && $('conteudo').childElementCount) desenhar(); }, 60000);

    // =================================================================== AGENDA
    // "Deixe sua página pronta": o que falta para a página de reservas ficar completa
    function checklistHtml() {
        const a = st.arena || {};
        let fechado = false; try { fechado = localStorage.getItem('ck_fechado_' + st.arenaId) === '1'; } catch (e) { /* ok */ }
        const itens = [
            ['Foto da arena', !!a.temFoto, 'fotos'], ['Endereço', !!a.endereco, 'contato'], ['WhatsApp', !!a.whats, 'contato'],
            ['Preço das quadras', Object.values(a.quadras || {}).some((q) => q && q.ativa !== false && q.preco > 0), 'quadras'],
            ['Horário de funcionamento', !!a.funcionamento, 'horario'], ['Formas de pagamento', !!Object.keys(a.pagamento || {}).length, 'pagamento'], ['Texto sobre a arena', !!a.sobre, 'sobre']
        ];
        const falta = itens.filter(([, ok]) => !ok), feitos = itens.length - falta.length;
        if (fechado || !falta.length) return '';
        return `<section class="card ck"><div class="ck-topo"><h2>Termine sua página de reservas</h2><button type="button" class="icon-btn" id="ck-fechar" aria-label="Esconder">${ic('x')}</button></div>
            <div class="barra"><i style="width:${Math.round(feitos / itens.length * 100)}%"></i></div><p class="subtext">${feitos} de ${itens.length} prontos. Falta:</p>
            <div class="ck-itens">${falta.map(([t, , s]) => `<button type="button" class="chip" data-sec="${s}">${ic('plus')}${t}</button>`).join('')}</div></section>`;
    }
    const estaOcupado = (x) => x.estado !== 'livre' && x.estado !== 'passado';
    const estadoDe = (s) => (s.estado === 'reservada' && s.reserva.status === 'paga' ? 'paga' : s.estado);
    // conta do dia: quantos horários, quantos ocupados
    function contarDia(dia) { let total = 0, oc = 0; dia.forEach((q) => q.slots.forEach((s) => { total++; if (estaOcupado(s)) oc++; })); return { total, oc }; }
    // o horário que está rolando agora
    function ehAgora(data, s) {
        if (data !== A.agoraLocal().data || !s || !s.passou) return false;
        const m = A.minutoNoDia(s.hora, (st.arena.funcionamento || {})[A.diaSemana(data)]), agora = A.agoraLocal().minuto;
        return m <= agora && agora < m + (Number(st.arena.duracao) || 60);
    }
    function celulaHtml(s, attrs, agora) {
        if (!s) return '<div class="cel fechada" aria-label="Fechado"></div>';
        const r = s.reserva, e = estadoDe(s);
        const [txt, sub, oque] = e === 'livre' ? ['', R(s.preco), 'livre'] : e === 'passado' ? ['', '', 'passou, ninguém marcou']
            : e === 'fixa' ? [s.fixa.nome, 'Mensalista', 'mensalista'] : e === 'bloqueio' ? [r.nome || 'Bloqueado', 'Bloqueado', 'bloqueado']
                : [r.nome || 'Reserva', e === 'paga' ? 'Pago' : 'A receber', e === 'paga' ? 'pago' : 'a receber'];
        return `<button type="button" class="cel ${e} ${s.passou && !agora ? 'passou' : ''}" ${attrs} aria-label="${esc(s.hora + ', ' + (txt ? txt + ', ' : '') + oque)}">${txt ? `<b>${esc(txt)}</b>` : ''}${sub ? `<small>${sub}</small>` : ''}</button>`;
    }
    // a grade: uma coluna por quadra (dia) ou por dia (semana)
    function gradeHtml({ titulo, colunas, horas, celula, agora, passou }) {
        const escondidas = st.verPassados ? 0 : horas.filter((h) => passou(h)).length;
        const linhas = horas.filter((h) => st.verPassados || !passou(h));
        return `${escondidas ? `<button type="button" class="ag-passados" id="ag-passados">${ic('clock', 'i-sm')}${escondidas} ${escondidas === 1 ? 'horário já passou' : 'horários já passaram'}. Ver</button>` : ''}
            ${linhas.length ? `<div class="grade-wrap"><table class="grade" style="--c:${colunas.length}"><thead><tr><th><span class="so-leitor">${titulo}</span></th>${colunas.map((c) => `<th class="${c.on ? 'on' : ''}">${c.t}${c.s ? `<small>${c.s}</small>` : ''}</th>`).join('')}</tr></thead>
            <tbody>${linhas.map((h) => `<tr class="${agora(h) ? 'agora' : ''}"><th scope="row">${h}${agora(h) ? '<small>agora</small>' : ''}</th>${colunas.map((c, i) => `<td>${celula(h, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="subtext ag-fim">Os horários de hoje já passaram.</p>'}`;
    }
    const LEGENDA = '<div class="legenda"><span><i class="cel livre"></i>Livre</span><span><i class="cel reservada"></i>A receber</span><span><i class="cel paga"></i>Pago</span><span><i class="cel fixa"></i>Mensalista</span><span><i class="cel bloqueio"></i>Bloqueado</span></div>';
    const segunda = (d) => A.somarDias(d, -((A.diaSemana(d) + 6) % 7));

    function desenharAgenda() {
        const pc = ehPC(), hoje = A.agoraLocal().data, semana = pc && st.vista === 'semana', quadras = A.quadrasAtivas(st.arena);
        if (st.quadra !== 'todas' && !quadras.some((q) => q.id === st.quadra)) st.quadra = 'todas';
        const dia = A.montarDia({ arena: st.arena, data: st.data, reservas: st.reservasDia, fixas: st.fixas });
        const de = segunda(st.data), ate = A.somarDias(de, 6);
        if (semana && st.semanaDe !== de) carregarSemana();
        const fin = semana ? A.resumoFinanceiro({ arena: st.arena, reservasPorData: st.semanaDados || {}, fixas: st.fixas, de, ate })
            : A.resumoFinanceiro({ arena: st.arena, reservasPorData: { [st.data]: st.reservasDia }, fixas: st.fixas, de: st.data, ate: st.data });
        const { total, oc } = contarDia(dia);
        const titulo = semana ? `${de.slice(8)}/${de.slice(5, 7)} a ${ate.slice(8)}/${ate.slice(5, 7)}` : (st.data === hoje ? 'Hoje, ' : '') + (st.data === hoje ? diaMes(st.data) : maiuscula(diaMes(st.data)));
        const dias = []; for (let i = -1; i < 14; i++) dias.push(A.somarDias(st.data < A.somarDias(hoje, -1) || st.data > A.somarDias(hoje, 13) ? st.data : hoje, i));
        const roladoDias = ($('ag-dias') || {}).scrollLeft, roladoGrade = (document.querySelector('.grade-wrap') || {}).scrollLeft;

        let corpo;
        if (!total && !semana) corpo = `<div class="card">${vazio('lock', 'Fechada neste dia', 'Dá para mudar os dias e horários de funcionamento.', '<button type="button" class="btn" data-sec="horario">Mudar funcionamento</button>')}</div>`;
        else if (semana) corpo = semanaHtml(de, hoje, quadras);
        else if (st.quadra === 'todas' && dia.length > 1) {
            corpo = gradeHtml({
                titulo: 'Hora', colunas: dia.map((q) => ({ t: esc(q.quadraNome), s: pc ? esc(q.tipo) : '' })), horas: dia[0].slots.map((s) => s.hora),
                celula: (h, i) => celulaHtml(dia[i].slots.find((s) => s.hora === h), `data-c="${st.data}|${esc(dia[i].quadraId)}|${h}"`, ehAgora(st.data, dia[0].slots.find((s) => s.hora === h))),
                agora: (h) => ehAgora(st.data, dia[0].slots.find((s) => s.hora === h)), passou: (h) => { const s = dia[0].slots.find((x) => x.hora === h); return st.data === hoje && s.passou && !ehAgora(st.data, s); }
            });
        } else corpo = listaHtml(dia.find((q) => q.quadraId === st.quadra) || dia[0], hoje);

        $('conteudo').innerHTML = `
            <section class="ag-topo gramado">
                <div class="ag-nav">
                    <button type="button" class="icon-btn" data-mudar="-1" aria-label="Anterior">${ic('back')}</button>
                    <button type="button" class="ag-data" data-calendario>${titulo}${ic('calendar', 'i-sm')}</button>
                    <button type="button" class="icon-btn" data-mudar="1" aria-label="Próximo">${ic('chevron')}</button>
                    ${pc ? `<button type="button" class="btn btn-cal btn-sm" data-hoje>Hoje</button><div class="seg" role="tablist"><button type="button" class="${semana ? '' : 'on'}" data-vista="dia">Dia</button><button type="button" class="${semana ? 'on' : ''}" data-vista="semana">Semana</button></div>` : ''}
                </div>
                ${pc ? '' : `<div class="ag-dias" id="ag-dias">${dias.map((d) => { const f = !A.horariosDoDia((st.arena.funcionamento || {})[A.diaSemana(d)], st.arena.duracao).length; return `<button type="button" class="${d === st.data ? 'on' : ''} ${f ? 'fechado' : ''}" data-data="${d}" aria-label="${esc(diaMes(d))}"><small>${d === hoje ? 'hoje' : A.DIAS[A.diaSemana(d)]}</small><b>${Number(d.slice(8))}</b></button>`; }).join('')}</div>`}
                <div class="ag-num">
                    <div class="ag-oc"><p><b>${semana ? fin.reservas : oc}</b> ${semana ? 'reservas na semana' : `de ${total} horários ocupados`}</p>${semana ? '' : `<div class="barra"><i style="width:${total ? Math.round(oc / total * 100) : 0}%"></i></div>`}</div>
                    <dl><div><dt>Recebido</dt><dd>${R(fin.recebido)}</dd></div><div><dt>A receber</dt><dd>${R(fin.aReceber)}</dd></div></dl>
                </div>
            </section>
            <div class="miolo">
                ${checklistHtml()}
                ${!semana && quadras.length > 1 && (!pc || quadras.length > 4) ? `<div class="chips ag-quadras"><button type="button" class="chip ${st.quadra === 'todas' ? 'on' : ''}" data-quadra="todas">Todas</button>${quadras.map((q) => `<button type="button" class="chip ${st.quadra === q.id ? 'on' : ''}" data-quadra="${esc(q.id)}">${esc(q.nome)}</button>`).join('')}</div>` : ''}
                ${semana && quadras.length > 1 ? `<div class="chips ag-quadras">${quadras.map((q) => `<button type="button" class="chip ${st.quadraSemana === q.id ? 'on' : ''}" data-qsem="${esc(q.id)}">${esc(q.nome)}</button>`).join('')}</div>` : ''}
                ${corpo}
                ${total || semana ? LEGENDA : ''}
            </div>`;
        ligarAgenda(semana, hoje);
        const fita = $('ag-dias');
        if (fita) { if (roladoDias !== undefined && fita.dataset) fita.scrollLeft = roladoDias; const on = fita.querySelector('.on'); if (on) { const x = on.offsetLeft - fita.offsetLeft; if (x < fita.scrollLeft + 10 || x > fita.scrollLeft + fita.clientWidth - 70) fita.scrollLeft = x - fita.clientWidth / 2 + 30; } }
        if (roladoGrade && document.querySelector('.grade-wrap')) document.querySelector('.grade-wrap').scrollLeft = roladoGrade;
    }
    function listaHtml(q, hoje) {
        if (!q) return '';
        const passados = q.slots.filter((s) => s.passou && !ehAgora(st.data, s)), some = st.data === hoje && !st.verPassados;
        const vis = q.slots.filter((s) => !some || !s.passou || ehAgora(st.data, s));
        const linha = (s) => {
            const e = estadoDe(s), agora = ehAgora(st.data, s), r = s.reserva;
            const [nome, sub] = e === 'livre' ? ['Livre', 'Toque para reservar'] : e === 'passado' ? [agora ? 'Vago agora' : 'Ninguém marcou', ''] : e === 'fixa' ? [s.fixa.nome, 'Mensalista'] : e === 'bloqueio' ? [r.nome || 'Bloqueado', 'Bloqueado'] : [r.nome || 'Reserva', (e === 'paga' ? 'Pago' : 'A receber') + (r.origem === 'link' ? ', veio pelo link' : r.fixa ? ', mensalista' : '')];
            return `<button type="button" class="ln ${e} ${s.passou && !agora ? 'passou' : ''}" data-c="${st.data}|${esc(q.quadraId)}|${s.hora}"><span class="ln-hora">${s.hora}${agora ? '<small>agora</small>' : ''}</span><span class="ln-txt"><b>${esc(nome)}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="ln-fim">${e === 'livre' ? R(s.preco) + ic('plus') : e === 'fixa' ? R(s.fixa.valor) : r && e !== 'bloqueio' ? R(r.valor) : ''}</span></button>`;
        };
        return `${some && passados.length ? `<button type="button" class="ag-passados" id="ag-passados">${ic('clock', 'i-sm')}${passados.length} ${passados.length === 1 ? 'horário já passou' : 'horários já passaram'}. Ver</button>` : ''}
            ${vis.length ? `<div class="lns">${vis.map(linha).join('')}</div>` : '<p class="subtext ag-fim">Os horários de hoje já passaram.</p>'}`;
    }
    function semanaHtml(de, hoje, quadras) {
        if (!st.quadraSemana || !quadras.some((q) => q.id === st.quadraSemana)) st.quadraSemana = quadras[0] && quadras[0].id;
        const dias = []; for (let i = 0; i < 7; i++) dias.push(A.somarDias(de, i));
        const porDia = dias.map((d) => {
            const md = A.montarDia({ arena: st.arena, data: d, reservas: (st.semanaDados || {})[d] || {}, fixas: st.fixas }).find((x) => x.quadraId === st.quadraSemana);
            return Object.fromEntries(((md && md.slots) || []).map((s) => [s.hora, s]));
        });
        const func = st.arena.funcionamento || {}, abre = Math.min(...[0, 1, 2, 3, 4, 5, 6].map((d) => (func[d] && !func[d].fechado ? A.minutos(func[d].abre) : 9999)));
        const ordem = (h) => { const m = A.minutos(h); return m < abre ? m + 1440 : m; };
        const horas = [...new Set(porDia.flatMap((o) => Object.keys(o)))].sort((a, b) => ordem(a) - ordem(b));
        if (!horas.length) return `<div class="card">${vazio('lock', 'Sem horários nesta semana', 'A arena está fechada nesses dias.')}</div>`;
        return gradeHtml({
            titulo: 'Hora', colunas: dias.map((d) => ({ t: `${maiuscula(A.DIAS[A.diaSemana(d)])} ${Number(d.slice(8))}`, s: d === hoje ? 'hoje' : '', on: d === hoje })), horas,
            celula: (h, i) => celulaHtml(porDia[i][h], `data-c="${dias[i]}|${esc(st.quadraSemana)}|${h}"`), agora: () => false, passou: () => false
        });
    }
    function ligarAgenda(semana, hoje) {
        const c = $('conteudo'), todos = (s, f) => c.querySelectorAll(s).forEach((b) => { b.onclick = () => f(b); });
        todos('[data-mudar]', (b) => irParaData(A.somarDias(st.data, Number(b.dataset.mudar) * (semana ? 7 : 1))));
        todos('[data-data]', (b) => irParaData(b.dataset.data));
        todos('[data-hoje]', () => irParaData(hoje));
        todos('[data-calendario]', abrirCalendario);
        todos('[data-quadra]', (b) => { st.quadra = b.dataset.quadra; desenhar(); });
        todos('[data-qsem]', (b) => { st.quadraSemana = b.dataset.qsem; desenhar(); });
        todos('[data-vista]', (b) => { st.vista = b.dataset.vista; st.semanaDe = null; desenhar(); });
        todos('[data-sec]', (b) => ir('arena', b.dataset.sec));
        todos('#ag-passados', () => { st.verPassados = true; desenhar(); });
        todos('#ck-fechar', () => { try { localStorage.setItem('ck_fechado_' + st.arenaId, '1'); } catch (e) { /* ok */ } desenhar(); });
        todos('[data-c]', async (b) => {
            const [d, qid, h] = b.dataset.c.split('|');
            if (d !== st.data) { st.data = d; ouvirDia(); st.reservasDia = (await fb.ler(caminho('arenas_reservas', d))) || {}; }
            const q = A.montarDia({ arena: st.arena, data: d, reservas: st.reservasDia, fixas: st.fixas }).find((x) => x.quadraId === qid), s = q && q.slots.find((x) => x.hora === h);
            if (s) abrirHorario(q, s);
        });
    }
    async function carregarSemana() {
        const de = segunda(st.data);
        st.semanaDe = de;
        try { st.semanaDados = await fb.lerEntre(caminho('arenas_reservas'), de, A.somarDias(de, 6)); } catch (e) { st.semanaDados = st.semanaDados || {}; }
        if (st.aba === 'agenda') desenhar();
    }
    function irParaData(d) {
        const jeito = d > st.data ? 'frente' : 'volta';
        st.data = d; st.verPassados = false; ouvirDia(); desenhar();
        const m = document.querySelector('#conteudo .miolo'); if (m) m.dataset.jeito = jeito;
    }

    // ---------- calendário do mês: ocupação de cada dia e pulo para qualquer data ----------
    function abrirCalendario() {
        const hoje = A.agoraLocal().data;
        let mes = st.data.slice(0, 7);
        const somarMes = (m, n) => { let [a, b] = m.split('-').map(Number); b += n; a += Math.floor((b - 1) / 12); b = ((b - 1) % 12 + 12) % 12 + 1; return a + '-' + String(b).padStart(2, '0'); };
        abrirSheet('Ir para outro dia', '<div id="cal-corpo"></div>', (p) => {
            const corpo = p.querySelector('#cal-corpo');
            async function pintar() {
                const [ano, m] = mes.split('-').map(Number), primeiroDia = mes + '-01', nDias = new Date(Date.UTC(ano, m, 0)).getUTCDate();
                const grade = (dados) => {
                    let html = '<span></span>'.repeat(A.diaSemana(primeiroDia));
                    for (let d = 1; d <= nDias; d++) {
                        const data = mes + '-' + String(d).padStart(2, '0');
                        const { total, oc } = contarDia(A.montarDia({ arena: st.arena, data, reservas: (dados || {})[data] || {}, fixas: st.fixas }));
                        html += `<button type="button" class="${data === hoje ? 'hoje' : ''} ${data === st.data ? 'on' : ''} ${data < hoje ? 'passou' : ''}" data-d="${data}"><b>${d}</b>${dados && total ? `<i style="--p:${Math.round(oc / total * 100)}%"></i>` : ''}<small>${!total ? 'fechada' : dados && oc ? oc : ''}</small></button>`;
                    }
                    return html;
                };
                corpo.innerHTML = `<div class="cal-nav"><button type="button" class="icon-btn" data-m="-1" aria-label="Mês anterior">${ic('back')}</button><b>${MESES[m - 1]} de ${ano}</b><button type="button" class="icon-btn" data-m="1" aria-label="Próximo mês">${ic('chevron')}</button></div>
                    <div class="cal cal-sem">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cal" id="cal-dias">${grade(null)}</div>
                    <div class="campo"><label for="cal-data">Ou escolha a data</label><input type="date" id="cal-data" value="${st.data}"></div>
                    <div class="sheet-acoes"><button type="button" class="btn" id="cal-hoje">Voltar para hoje</button></div>`;
                const ligar = () => corpo.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { fecharSheet(); irParaData(b.dataset.d); }; });
                ligar();
                corpo.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { mes = somarMes(mes, Number(b.dataset.m)); pintar(); }; });
                corpo.querySelector('#cal-hoje').onclick = () => { fecharSheet(); irParaData(hoje); };
                corpo.querySelector('#cal-data').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { fecharSheet(); irParaData(e.target.value); } };
                const meu = mes;
                try { const dados = await fb.lerEntre(caminho('arenas_reservas'), primeiroDia, mes + '-31'); const alvo = corpo.querySelector('#cal-dias'); if (alvo && meu === mes) { alvo.innerHTML = grade(dados || {}); ligar(); } } catch (e) { /* fica sem os números */ }
            }
            pintar();
        });
    }

    // ---------- tocar num horário ----------
    function abrirHorario(q, s) {
        if (s.estado === 'livre' || s.estado === 'passado') return novoHorario(q, s);
        const data = st.data, cab = `<p class="hr-quando">${esc(maiuscula(diaMes(data)))}, ${esc(q.quadraNome)}</p>`;
        if (s.estado === 'bloqueio') {
            return abrirSheet(s.hora + ', bloqueado', `${cab}${s.reserva.nome && s.reserva.nome !== 'Bloqueado' ? `<p class="hr-nome">${esc(s.reserva.nome)}</p>` : ''}
                <div class="sheet-acoes"><button type="button" class="btn btn-primary" id="h-desbloquear">Liberar o horário</button></div>`, (p) => {
                p.querySelector('#h-desbloquear').onclick = () => cancelarReserva(s, data).then(() => { fecharSheet(); toast('Horário liberado'); }).catch(falhou);
            });
        }
        const fixa = s.estado === 'fixa', r = fixa ? { ...s.fixa, quadra: q.quadraId, hora: s.hora, status: 'confirmada' } : s.reserva, paga = r.status === 'paga', fid = s.fixaId || r.fixa;
        abrirSheet(s.hora, `${cab}
            <div class="hr-ficha">${UI.camisa(UI.iniciais(r.nome))}<div><b>${esc(r.nome)}</b><small>${r.fone ? esc(A.formatarFone(r.fone)) : 'Sem WhatsApp'}${fid ? ', mensalista' : r.origem === 'link' ? ', pediu pelo link' : ''}</small></div><div class="hr-valor"><strong>${R(r.valor)}</strong><span class="selo ${paga ? 'bom' : 'aviso'}">${paga ? 'Pago' : 'A receber'}</span></div></div>
            <div class="sheet-acoes">
                ${paga ? '' : `<button type="button" class="btn btn-primary" id="h-pago">${ic('check')}Recebi o pagamento</button>`}
                ${r.fone ? `<div class="dois-botoes" style="margin:0">${linkZap(r.fone, A.textoConfirmacao(st.arena, r, data), ic('zap') + 'Confirmar', 'btn')}${linkZap(r.fone, A.textoLembrete(st.arena, r, data), ic('clock') + 'Lembrar', 'btn')}</div>` : ''}
            </div>
            <div class="lista sheet-menu hr-menu">
                ${paga ? `<button type="button" class="lista-item" id="h-naopago">${ic('reset')}<span class="li-txt"><span class="li-titulo">Marcar como não pago</span></span></button>` : ''}
                ${fid ? `<button type="button" class="lista-item" id="h-falta">${ic('calendar')}<span class="li-txt"><span class="li-titulo">Não vem só neste dia</span><span class="li-sub">O horário fica livre e o mensalista continua</span></span></button>
                <button type="button" class="lista-item perigo" id="h-encerrar">${ic('x')}<span class="li-txt"><span class="li-titulo">Encerrar mensalista a partir deste dia</span></span></button>`
                : `<button type="button" class="lista-item perigo" id="h-cancelar">${ic('trash')}<span class="li-txt"><span class="li-titulo">Cancelar reserva</span></span></button>`}
            </div>`, (p) => {
            const no = (id, f) => { const b = p.querySelector('#' + id); if (b) b.onclick = () => f(b); };
            no('h-pago', async (b) => {
                ocupado(b, true);
                try { await marcarPago({ data, chave: s.chave, quadra: q.quadraId, hora: s.hora, nome: r.nome, fone: r.fone, valor: r.valor, fixaId: fixa ? fid : null }); fecharSheet(); toast('Pagamento registrado'); }
                catch (e) { ocupado(b, false); falhou(e); }
            });
            no('h-naopago', () => fb.mudar(caminho('arenas_reservas', data, s.chave), { status: 'confirmada', pagoEm: null }).then(fecharSheet).catch(falhou));
            no('h-cancelar', async () => {
                if (!await confirmar({ titulo: 'Cancelar a reserva?', texto: `${r.nome}, ${diaMes(data)} às ${s.hora}. O horário volta a ficar livre.`, ok: 'Cancelar reserva', perigo: true })) return;
                cancelarReserva(s, data).then(() => { fecharSheet(); toast('Reserva cancelada'); }).catch(falhou);
            });
            no('h-falta', async () => { try { await darFolga(fid, data, fixa ? null : s); fecharSheet(); toast('Horário livre só neste dia'); } catch (e) { falhou(e); } });
            no('h-encerrar', () => encerrarFixa(fid, data));
        });
    }
    // opções de repetição a partir de um dia: toda semana, 15 em 15, nª semana do mês, última do mês, dia do mês
    function opcoesRepeticao(data) {
        const dia = A.diaSemana(data), n = A.semanaDoMes(data), D = Number(data.slice(8));
        const ops = [['semanal', A.descreverFixa({ dia })], ['quinzenal', 'A cada 15 dias']];
        if (n <= 4) ops.push(['mensal:' + n, A.descreverFixa({ dia, freq: 'mensal', semana: n })]);
        if (A.ehUltimaDoMes(data)) ops.push(['mensal:-1', A.descreverFixa({ dia, freq: 'mensal', semana: -1 })]);
        ops.push(['mensal-dia', A.descreverFixa({ freq: 'mensal-dia', diaMes: D })]);
        return ops;
    }
    function repeticao(valor, data) {
        const dia = A.diaSemana(data);
        if (valor === 'quinzenal') return { dia, freq: 'quinzenal' };
        if (valor && valor.startsWith('mensal:')) return { dia, freq: 'mensal', semana: Number(valor.split(':')[1]) };
        if (valor === 'mensal-dia') return { dia, freq: 'mensal-dia', diaMes: Number(data.slice(8)) };
        return { dia };
    }
    const datasCurtas = (lista) => lista.map((d) => d.slice(8) + '/' + d.slice(5, 7)).join(', ');
    // quem já reservou aqui: sugere o nome e preenche o WhatsApp sozinho
    async function carregarPessoas() {
        if (st.pessoas) return st.pessoas;
        const m = new Map(), por = (x) => { if (x && x.nome && x.status !== 'bloqueio') { const k = x.nome.trim().toLowerCase(); if (!m.has(k) || x.fone) m.set(k, { nome: x.nome.trim(), fone: x.fone || '' }); } };
        st.pessoas = m;
        try { const hoje = A.agoraLocal().data; Object.values(await fb.lerEntre(caminho('arenas_reservas'), A.somarDias(hoje, -60), A.somarDias(hoje, 30)) || {}).forEach((d) => Object.values(d || {}).forEach(por)); } catch (e) { /* sem sugestões */ }
        Object.values(st.fixas || {}).forEach(por);
        return m;
    }
    function sugerirPessoas(nome, fone) {
        const dl = document.createElement('datalist'); dl.id = 'pessoas'; nome.after(dl); nome.setAttribute('list', 'pessoas');
        carregarPessoas().then((m) => { dl.innerHTML = [...m.values()].slice(0, 300).map((x) => `<option value="${esc(x.nome)}">${x.fone ? esc(A.formatarFone(x.fone)) : ''}</option>`).join(''); });
        nome.addEventListener('input', () => { const x = st.pessoas && st.pessoas.get(nome.value.trim().toLowerCase()); if (x && x.fone && !fone.value.trim()) fone.value = A.formatarFone(x.fone); });
    }
    function novoHorario(q, s) {
        const data = st.data;
        abrirSheet(s.hora, `<p class="hr-quando">${esc(maiuscula(diaMes(data)))}, ${esc(q.quadraNome)}</p>
            <div class="seg" role="tablist"><button type="button" class="on" data-tipo="avulsa">Reserva</button><button type="button" data-tipo="fixa">Fixo</button><button type="button" data-tipo="bloqueio">Bloquear</button></div>
            <form novalidate>
                <div class="campo"><label for="nv-nome" id="nv-rot">Nome</label><input type="text" id="nv-nome" maxlength="60" autocomplete="off" placeholder="Quem vai jogar"></div>
                <div class="linha-2 nv-pessoa">
                    <div class="campo"><label for="nv-fone">WhatsApp</label><input type="tel" id="nv-fone" inputmode="tel" maxlength="20" placeholder="(88) 99999-9999"></div>
                    <div class="campo"><label for="nv-valor">Valor (R$)</label><input type="text" id="nv-valor" inputmode="decimal" value="${virgula(s.preco)}"></div>
                </div>
                <label class="liga nv-avulsa"><span>Já está pago</span><input type="checkbox" class="chk-presenca" id="nv-pago"><span class="switch"></span></label>
                <div class="nv-fixa hidden">
                    <div class="campo"><label for="nv-freq">Repete</label><select id="nv-freq">${opcoesRepeticao(data).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>
                    <p class="dica" id="nv-prox"></p>
                </div>
                <div id="nv-erro" class="aviso-faixa perigo hidden" role="alert"></div>
                <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="nv-ok">Salvar</button></div>
            </form>`, (p) => {
            let tipo = 'avulsa';
            const el = (id) => p.querySelector('#' + id);
            sugerirPessoas(el('nv-nome'), el('nv-fone'));
            p.querySelectorAll('[data-tipo]').forEach((b) => { b.onclick = () => {
                tipo = b.dataset.tipo;
                p.querySelectorAll('[data-tipo]').forEach((x) => x.classList.toggle('on', x === b));
                p.querySelector('.nv-pessoa').classList.toggle('hidden', tipo === 'bloqueio');
                p.querySelector('.nv-avulsa').classList.toggle('hidden', tipo !== 'avulsa');
                p.querySelector('.nv-fixa').classList.toggle('hidden', tipo !== 'fixa');
                el('nv-rot').textContent = tipo === 'bloqueio' ? 'Motivo (opcional)' : 'Nome';
                el('nv-nome').placeholder = tipo === 'bloqueio' ? 'Manutenção, evento' : tipo === 'fixa' ? 'Nome do grupo ou do time' : 'Quem vai jogar';
                el('nv-ok').textContent = tipo === 'bloqueio' ? 'Bloquear horário' : tipo === 'fixa' ? 'Salvar horário fixo' : 'Salvar';
            }; });
            const prox = () => { el('nv-prox').textContent = 'Próximos jogos: ' + datasCurtas(A.proximasDatas({ ...repeticao(el('nv-freq').value, data), inicio: data }, data, 4)) + '.'; };
            el('nv-freq').onchange = prox; prox();
            p.querySelector('form').onsubmit = async (ev) => {
                ev.preventDefault();
                const ok = el('nv-ok'), erro = (m) => { el('nv-erro').textContent = m; el('nv-erro').classList.remove('hidden'); };
                const nome = el('nv-nome').value.trim(), foneTxt = el('nv-fone').value.trim(), fone = A.normalizarFone(foneTxt), valor = num(el('nv-valor').value), pago = el('nv-pago').checked;
                if (tipo !== 'bloqueio' && nome.length < 2) return erro('Digite o nome.');
                if (tipo !== 'bloqueio' && foneTxt && !fone) return erro('Confira o WhatsApp (DDD e número).');
                ocupado(ok, true);
                try {
                    if (tipo === 'fixa') await criarFixa({ ...repeticao(el('nv-freq').value, data), quadra: q.quadraId, hora: s.hora, nome, fone, valor, inicio: data });
                    else await gravarReserva(q.quadraId, s.hora, tipo === 'bloqueio'
                        ? { quadra: q.quadraId, hora: s.hora, nome: nome || 'Bloqueado', status: 'bloqueio', valor: 0, origem: 'dono' }
                        : { quadra: q.quadraId, hora: s.hora, nome, fone, valor, status: pago ? 'paga' : 'confirmada', origem: 'dono' }, data);
                    if (tipo === 'avulsa' && fone) avisarCliente('Reserva salva', { quadra: q.quadraId, hora: s.hora, nome, fone, valor, status: pago ? 'paga' : 'confirmada' }, data);
                    else { fecharSheet(); toast(tipo === 'fixa' ? 'Horário fixo criado' : tipo === 'bloqueio' ? 'Horário bloqueado' : 'Reserva salva'); }
                } catch (e) { ocupado(ok, false); erro(/^Já/.test((e && e.message) || '') ? e.message : erroTxt(e)); }
            };
            if (ehPC()) el('nv-nome').focus();
        });
    }
    // depois de salvar ou aceitar: a mensagem pronta para o WhatsApp do cliente
    function avisarCliente(titulo, r, data) {
        abrirSheet(titulo, `<div class="hr-ficha">${UI.camisa(UI.iniciais(r.nome))}<div><b>${esc(r.nome)}</b><small>${esc(maiuscula(diaMes(data)))}, ${esc(r.hora)}, ${esc(nomeQ(r.quadra))}</small></div><div class="hr-valor"><strong>${R(r.valor)}</strong></div></div>
            <div class="sheet-acoes">${linkZap(r.fone, A.textoConfirmacao(st.arena, r, data), ic('zap') + 'Mandar confirmação', 'btn btn-primary')}<button type="button" class="btn" data-fechar>Agora não</button></div>`);
    }

    // ---------- gravações ----------
    async function gravarReserva(quadra, hora, dados, data = st.data) {
        const chave = A.chaveSlot(quadra, hora);
        st.pessoas = null;
        await fb.gravar(caminho('arenas_reservas', data, chave), { ...dados, em: Date.now() });
        if (dados.status !== undefined) await fb.gravar(caminho('arenas_ocupacao', data, chave), 1);
    }
    // mensalista do dia vira uma reserva paga; reserva comum só muda a situação
    function marcarPago(x) {
        if (x.fixaId) return gravarReserva(x.quadra, x.hora, { quadra: x.quadra, hora: x.hora, nome: x.nome, fone: x.fone || '', valor: Number(x.valor) || 0, status: 'paga', origem: 'mensalista', fixa: x.fixaId, pagoEm: Date.now() }, x.data);
        return fb.mudar(caminho('arenas_reservas', x.data, x.chave), { status: 'paga', pagoEm: Date.now() });
    }
    const nasDuas = (f) => Promise.all(['arenas_fixas', 'arenas_fixas_pub'].map(f));
    async function cancelarReserva(s, data) {
        await fb.apagar(caminho('arenas_reservas', data, s.chave));
        await fb.apagar(caminho('arenas_ocupacao', data, s.chave));
        // mensalista que tinha virado reserva do dia: o dia fica de folga
        if (s.reserva && s.reserva.fixa) await nasDuas((b) => fb.gravar(caminho(b, s.reserva.fixa, 'excecoes', data), true));
    }
    async function darFolga(fid, data, s) {
        if (s) await cancelarReserva(s, data);
        await nasDuas((b) => fb.gravar(caminho(b, fid, 'excecoes', data), true));
    }
    async function criarFixa(f) {
        const conflito = Object.values(st.fixas || {}).find((x) => A.fixasConflitam(f, x, f.inicio));
        if (conflito) throw new Error('Já existe um horário fixo que cai nesse mesmo dia e hora (' + conflito.nome + ', ' + A.descreverFixa(conflito).toLowerCase() + ').');
        const id = A.idNovo(), limpo = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));
        await fb.gravar(caminho('arenas_fixas', id), { ...limpo, em: Date.now() });
        const pub = { quadra: f.quadra, dia: f.dia, hora: f.hora, inicio: f.inicio };
        ['freq', 'semana', 'diaMes'].forEach((k) => { if (f[k] !== undefined) pub[k] = f[k]; });
        await fb.gravar(caminho('arenas_fixas_pub', id), pub);
    }
    async function encerrarFixa(fid, aPartir) {
        const f = st.fixas[fid]; if (!f) return;
        if (!await confirmar({ titulo: 'Encerrar ' + f.nome + '?', texto: `O horário fica livre a partir de ${diaMes(aPartir)}.`, ok: 'Encerrar', perigo: true })) return;
        try {
            const fim = A.somarDias(aPartir, -1);
            if (fim < f.inicio) await nasDuas((b) => fb.apagar(caminho(b, fid)));
            else await nasDuas((b) => fb.gravar(caminho(b, fid, 'fim'), fim));
            fecharSheet(); toast('Mensalista encerrado');
        } catch (e) { falhou(e); }
    }

    // =================================================================== PEDIDOS
    const haQuanto = (em) => { const m = Math.max(0, Math.round((Date.now() - (em || Date.now())) / 6e4)); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} ${m < 2880 ? 'dia' : 'dias'}`; };
    function desenharPedidos() {
        const lista = Object.entries(st.pedidos || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
        const hoje = A.agoraLocal().data;
        $('conteudo').innerHTML = `<div class="miolo">
            ${st.arena.aceitaPedidos === false ? '<p class="aviso-faixa ouro">Os pedidos pelo link estão desligados. <button type="button" class="btn-texto" data-sec="pagina">Ligar</button></p>' : ''}
            ${lista.length ? `<div class="peds">${lista.map((p) => `
                <article class="ped card">
                    <div class="ped-cab"><div class="ped-data ${p.data < hoje ? 'passou' : 'gramado'}"><small>${A.DIAS[A.diaSemana(p.data)]}</small><b>${Number(p.data.slice(8))}</b></div>
                        <div class="ped-txt"><h2>${esc(p.hora)}, ${esc(nomeQ(p.quadra))}</h2><p>${esc(p.nome)}</p><p class="subtext">${esc(A.formatarFone(p.fone))} · ${haQuanto(p.em)}</p></div>
                        ${p.valor ? `<strong class="ped-valor">${R(p.valor)}</strong>` : ''}</div>
                    ${p.obs ? `<p class="ped-obs">${esc(p.obs)}</p>` : ''}
                    ${p.data < hoje ? '<p class="aviso-faixa">Este dia já passou.</p>' : ''}
                    <div class="ped-acoes">${linkZap(p.fone, `Olá, ${primeiro(p.nome)}! Aqui é da ${st.arena.nome}, sobre o seu pedido de reserva.`, ic('zap'), 'btn ped-zap" aria-label="Conversar no WhatsApp')}<button type="button" class="btn" data-recusar="${esc(p.id)}">Recusar</button><button type="button" class="btn btn-primary" data-aceitar="${esc(p.id)}">${ic('check')}Aceitar</button></div>
                </article>`).join('')}</div>`
            : `<div class="card">${vazio('inbox', st.pedidos ? 'Nenhum pedido esperando' : 'Carregando pedidos', 'Quando alguém pedir um horário pelo seu link, aparece aqui na hora.', '<button type="button" class="btn btn-primary" id="pd-link">Divulgar meu link</button>')}</div>`}</div>`;
        const c = $('conteudo'), achar = (id) => lista.find((x) => x.id === id);
        c.querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => ir('arena', b.dataset.sec); });
        if (c.querySelector('#pd-link')) c.querySelector('#pd-link').onclick = compartilharLink;
        c.querySelectorAll('[data-aceitar]').forEach((b) => { b.onclick = () => aceitarPedido(achar(b.dataset.aceitar), b); });
        c.querySelectorAll('[data-recusar]').forEach((b) => { b.onclick = () => recusarPedido(achar(b.dataset.recusar)); });
    }
    // o cliente vê a resposta na página dele (só "sim" ou "nao", sem nenhum dado)
    const responder = (pid, v) => fb.gravar(caminho('arenas_respostas', pid), v).catch(() => {});
    async function aceitarPedido(p, btn) {
        ocupado(btn, true);
        try {
            const reservas = await fb.ler(caminho('arenas_reservas', p.data)) || {}, chave = A.chaveSlot(p.quadra, p.hora);
            const fixa = Object.values(st.fixas || {}).some((f) => f.quadra === p.quadra && f.hora === p.hora && A.fixaValeNoDia(f, p.data));
            if (reservas[chave] || fixa) { ocupado(btn, false); return toast('Esse horário já está ocupado. Recuse e ofereça outro.', 'erro'); }
            const valor = Number(p.valor) || A.precoHorario((st.arena.quadras || {})[p.quadra] || {}, p.hora, A.diaSemana(p.data));
            const r = { quadra: p.quadra, hora: p.hora, nome: p.nome, fone: p.fone, valor, status: 'confirmada', origem: 'link' };
            await gravarReserva(p.quadra, p.hora, r, p.data);
            responder(p.id, 'sim');
            await fb.apagar(caminho('arenas_pedidos', p.id));
            avisarCliente('Reserva confirmada', r, p.data);
        } catch (e) { ocupado(btn, false); falhou(e); }
    }
    function recusarPedido(p) {
        abrirSheet('Recusar pedido?', `<p class="subtext">${esc(p.nome)}, ${esc(diaMes(p.data))} às ${esc(p.hora)}.</p>
            <div class="sheet-acoes">${linkZap(p.fone, A.textoRecusa(st.arena, p), ic('zap') + 'Recusar e avisar no WhatsApp', 'btn btn-primary" id="rc-zap')}<button type="button" class="btn" id="rc-so">Só recusar</button></div>`, (el) => {
            const fazer = async () => { try { responder(p.id, 'nao'); await fb.apagar(caminho('arenas_pedidos', p.id)); fecharSheet(); toast('Pedido recusado'); } catch (e) { falhou(e); } };
            el.querySelector('#rc-zap').addEventListener('click', () => { setTimeout(fazer, 50); });
            el.querySelector('#rc-so').onclick = fazer;
        });
    }

    // =================================================================== MENSALISTAS
    function desenharMensalistas() {
        const hoje = A.agoraLocal().data;
        const ativas = Object.entries(st.fixas || {}).filter(([, f]) => !f.fim || f.fim >= hoje).map(([fid, f]) => [fid, f, A.proximasDatas(f, hoje, 1)[0] || '']);
        const porMes = ativas.reduce((soma, [, f]) => soma + (Number(f.valor) || 0) * A.vezesPorMes(f), 0);
        const grupos = [1, 2, 3, 4, 5, 6, 0, 'mes'].map((d) => ({ d, itens: ativas.filter(([, f]) => (d === 'mes' ? f.freq === 'mensal-dia' : f.freq !== 'mensal-dia' && Number(f.dia) === d)).sort((a, b) => a[1].hora.localeCompare(b[1].hora)) })).filter((g) => g.itens.length);
        $('conteudo').innerHTML = `
            <section class="tot gramado"><p>Entra por mês, em média</p><strong>${R(Math.round(porMes))}</strong><p>${ativas.length} ${ativas.length === 1 ? 'horário fixo' : 'horários fixos'}</p><button type="button" class="btn btn-ouro" id="mn-novo">${ic('plus')}Novo horário fixo</button></section>
            <div class="miolo">${grupos.length ? `<div class="mns">${grupos.map((g) => `<section><h2 class="lista-rotulo">${g.d === 'mes' ? 'Dia certo do mês' : maiuscula(A.DIAS_LONGOS[g.d])}</h2><div class="lista">${g.itens.map(([fid, f, prox]) => `
                <button type="button" class="lista-item" data-f="${esc(fid)}">${UI.camisa(UI.iniciais(f.nome))}<span class="li-txt"><span class="li-titulo">${esc(f.nome)}</span><span class="li-sub">${esc(f.hora)}, ${esc(nomeQ(f.quadra))}${f.freq && f.freq !== 'semanal' ? ' · ' + esc(A.descreverFixa(f)) : ''}</span></span><span class="li-fim"><b>${R(f.valor)}</b>${ic('chevron', 'li-seta')}</span></button>`).join('')}</div></section>`).join('')}</div>`
                : `<div class="card">${vazio('repeat', 'Nenhum horário fixo', 'O time que joga toda semana fica com o horário garantido, sem marcar de novo. Também dá para repetir a cada 15 dias ou uma vez por mês.')}</div>`}</div>`;
        const c = $('conteudo');
        c.querySelector('#mn-novo').onclick = novoMensalista;
        c.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => abrirMensalista(b.dataset.f); });
    }
    function abrirMensalista(fid) {
        const f = st.fixas[fid], hoje = A.agoraLocal().data; if (!f) return;
        const datas = A.proximasDatas(f, hoje, 5);
        abrirSheet(esc(f.nome), `<div class="hr-ficha">${UI.camisa(UI.iniciais(f.nome))}<div><b>${esc(A.descreverFixa(f))}, ${esc(f.hora)}</b><small>${esc(nomeQ(f.quadra))}${f.fone ? ', ' + esc(A.formatarFone(f.fone)) : ''}</small></div><div class="hr-valor"><strong>${R(f.valor)}</strong></div></div>
            <h3 class="lista-rotulo">Próximos jogos</h3><ul class="mn-datas">${datas.map((d) => `<li>${esc(maiuscula(diaMes(d)))}<button type="button" class="btn-texto" data-folga="${d}">Não vem</button></li>`).join('') || '<li>Nenhum</li>'}</ul>
            <div class="sheet-acoes">${f.fone ? linkZap(f.fone, `Fala, ${primeiro(f.nome)}! Aqui é da ${st.arena.nome}.`, ic('zap') + 'Conversar no WhatsApp', 'btn btn-primary') : ''}<button type="button" class="btn btn-perigo" id="mn-fim">Encerrar mensalista</button></div>`, (p) => {
            p.querySelector('#mn-fim').onclick = () => encerrarFixa(fid, hoje);
            p.querySelectorAll('[data-folga]').forEach((b) => { b.onclick = async () => { try { await darFolga(fid, b.dataset.folga); b.closest('li').remove(); toast('Horário livre em ' + A.dataBR(b.dataset.folga)); } catch (e) { falhou(e); } }; });
        });
    }
    function novoMensalista() {
        const quadras = A.quadrasAtivas(st.arena), hoje = A.agoraLocal().data;
        if (!quadras.length) return toast('Cadastre uma quadra primeiro', 'erro');
        abrirSheet('Novo horário fixo', `<form novalidate>
            <div class="campo"><label for="mn-nome">Nome do grupo ou do time</label><input type="text" id="mn-nome" maxlength="60" autocomplete="off" placeholder="Pelada dos Amigos"></div>
            <div class="linha-2">
                <div class="campo"><label for="mn-fone">WhatsApp</label><input type="tel" id="mn-fone" inputmode="tel" maxlength="20" placeholder="(88) 99999-9999"></div>
                <div class="campo"><label for="mn-quadra">Quadra</label><select id="mn-quadra">${quadras.map((q) => `<option value="${esc(q.id)}">${esc(q.nome)}</option>`).join('')}</select></div>
            </div>
            <div class="campo"><label for="mn-freq">Repete</label><select id="mn-freq">${Object.entries(A.FREQS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="linha-2">
                <div class="campo mn-sem hidden"><label for="mn-semana">Qual</label><select id="mn-semana">${[1, 2, 3, 4, -1].map((n) => `<option value="${n}">${A.ORDINAIS[n]}</option>`).join('')}</select></div>
                <div class="campo mn-dsem"><label for="mn-dia">Dia</label><select id="mn-dia">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}">${A.DIAS_LONGOS[d]}</option>`).join('')}</select></div>
                <div class="campo mn-dmes hidden"><label for="mn-diames">Dia do mês</label><select id="mn-diames">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">dia ${i + 1}</option>`).join('')}</select></div>
                <div class="campo"><label for="mn-hora">Horário</label><select id="mn-hora"></select></div>
            </div>
            <div class="campo"><label for="mn-valor">Valor por jogo (R$)</label><input type="text" id="mn-valor" inputmode="decimal"></div>
            <p class="dica" id="mn-prox"></p>
            <div id="mn-erro" class="aviso-faixa perigo hidden" role="alert"></div>
            <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="mn-ok">Salvar horário fixo</button></div></form>`, (p) => {
            const el = (id) => p.querySelector('#' + id);
            const freq = el('mn-freq'), dia = el('mn-dia'), semana = el('mn-semana'), diaM = el('mn-diames'), hora = el('mn-hora'), quadra = el('mn-quadra'), valor = el('mn-valor');
            sugerirPessoas(el('mn-nome'), el('mn-fone'));
            // a regra escolhida, com o início no próximo dia em que ela cai (hoje, se cair hoje)
            const regra = () => {
                const f = { freq: freq.value, dia: Number(dia.value) };
                if (f.freq === 'mensal') f.semana = Number(semana.value);
                if (f.freq === 'mensal-dia') f.diaMes = Number(diaM.value);
                if (f.freq === 'semanal') delete f.freq;
                const primeira = A.proximasDatas({ ...f, inicio: hoje }, hoje, 1)[0] || hoje;
                if (f.freq === 'mensal-dia') f.dia = A.diaSemana(primeira);
                return { ...f, inicio: primeira };
            };
            const atualizar = (mudouDia) => {
                p.querySelector('.mn-sem').classList.toggle('hidden', freq.value !== 'mensal');
                p.querySelector('.mn-dsem').classList.toggle('hidden', freq.value === 'mensal-dia');
                p.querySelector('.mn-dmes').classList.toggle('hidden', freq.value !== 'mensal-dia');
                const r = regra(), wd = A.diaSemana(r.inicio);
                if (mudouDia) {
                    const antes = hora.value || '19:00', horas = A.horariosDoDia((st.arena.funcionamento || {})[wd], st.arena.duracao);
                    hora.innerHTML = horas.length ? horas.map((h) => `<option${h === antes ? ' selected' : ''}>${h}</option>`).join('') : '<option value="">fechada</option>';
                }
                valor.value = virgula(A.precoHorario((st.arena.quadras || {})[quadra.value], hora.value, wd));
                el('mn-prox').textContent = 'Próximos jogos: ' + datasCurtas(A.proximasDatas(r, hoje, 4)) + '.';
            };
            [freq, dia, semana, diaM].forEach((x) => { x.onchange = () => atualizar(true); });
            hora.onchange = () => atualizar(false); quadra.onchange = () => atualizar(false);
            atualizar(true);
            p.querySelector('form').onsubmit = async (ev) => {
                ev.preventDefault();
                const erro = (m) => { el('mn-erro').textContent = m; el('mn-erro').classList.remove('hidden'); };
                const nome = el('mn-nome').value.trim(), foneTxt = el('mn-fone').value.trim(), fone = A.normalizarFone(foneTxt);
                if (nome.length < 2) return erro('Digite o nome do grupo.');
                if (foneTxt && !fone) return erro('Confira o WhatsApp (DDD e número).');
                if (!hora.value) return erro('A arena está fechada nesse dia.');
                ocupado(el('mn-ok'), true);
                try { await criarFixa({ ...regra(), quadra: quadra.value, hora: hora.value, nome, fone, valor: num(valor.value) }); st.pessoas = null; fecharSheet(); toast('Horário fixo criado'); }
                catch (e) { ocupado(el('mn-ok'), false); erro(/^Já/.test((e && e.message) || '') ? e.message : erroTxt(e)); }
            };
        });
    }

    // =================================================================== CAIXA
    const PERIODOS = { hoje: 'Hoje', semana: 'Semana', mes: 'Este mês', passado: 'Mês passado' };
    function intervalo(qual) {
        const hoje = A.agoraLocal().data;
        if (qual === 'hoje') return [hoje, hoje];
        if (qual === 'semana') { const s = segunda(hoje); return [s, A.somarDias(s, 6)]; }
        const [a, m] = hoje.split('-').map(Number), mes = qual === 'mes' ? [a, m] : (m === 1 ? [a - 1, 12] : [a, m - 1]);
        const prox = mes[1] === 12 ? `${mes[0] + 1}-01-01` : `${mes[0]}-${String(mes[1] + 1).padStart(2, '0')}-01`;
        return [`${mes[0]}-${String(mes[1]).padStart(2, '0')}-01`, A.somarDias(prox, -1)];
    }
    async function desenharCaixa() {
        const [de, ate] = intervalo(st.periodo), hoje = A.agoraLocal().data, vez = desenharCaixa.vez = (desenharCaixa.vez || 0) + 1;
        if (!$('cx-corpo')) $('conteudo').innerHTML = '<section class="tot gramado"><div class="spinner"></div></section><div id="cx-corpo"></div>';
        let porData = {};
        try { porData = await fb.lerEntre(caminho('arenas_reservas'), de, ate) || {}; } catch (e) { toast('Sem internet: os valores podem estar incompletos', 'erro'); }
        if (st.aba !== 'caixa' || vez !== desenharCaixa.vez) return;
        const conta = (a, b) => A.resumoFinanceiro({ arena: st.arena, reservasPorData: porData, fixas: st.fixas, de: a, ate: b });
        const r = conta(de, ate), pend = A.pendentesPagamento({ reservasPorData: porData, fixas: st.fixas, de, ate: ate < hoje ? ate : hoje });
        const dias = []; for (let d = de; d <= ate; d = A.somarDias(d, 1)) dias.push({ d, ...conta(d, d) });
        const teto = Math.max(1, ...dias.map((x) => x.previsto)), quadras = A.quadrasAtivas(st.arena), mais = Math.max(1, ...quadras.map((q) => (r.porQuadra[q.id] || {}).previsto || 0));
        $('conteudo').innerHTML = `
            <section class="tot gramado">
                <div class="seg">${Object.entries(PERIODOS).map(([k, t]) => `<button type="button" class="${st.periodo === k ? 'on' : ''}" data-per="${k}">${t}</button>`).join('')}</div>
                <p>Recebido${st.periodo === 'hoje' ? ' hoje' : `, ${de.slice(8)}/${de.slice(5, 7)} a ${ate.slice(8)}/${ate.slice(5, 7)}`}</p><strong>${R(r.recebido)}</strong>
                <dl><div><dt>Previsto</dt><dd>${R(r.previsto)}</dd></div><div><dt>A receber</dt><dd>${R(r.aReceber)}</dd></div><div><dt>Reservas</dt><dd>${r.reservas}</dd></div></dl>
            </section>
            <div class="miolo cx" id="cx-corpo">
                ${dias.length > 1 ? `<section class="card cx-dias"><h2>Dia a dia</h2><p class="subtext" id="cx-dia">Toque numa barra para ver o dia.</p>
                    <div class="barras">${dias.map((x) => `<button type="button" data-dia="${x.d}" aria-label="${esc(diaMes(x.d))}: recebido ${R(x.recebido)} de ${R(x.previsto)}"><span style="height:${(x.previsto / teto * 100).toFixed(1)}%"><i style="height:${x.previsto ? (x.recebido / x.previsto * 100).toFixed(1) : 0}%"></i></span></button>`).join('')}</div>
                    <div class="barras-eixo">${dias.length <= 7 ? dias.map((x) => `<span class="${x.d === hoje ? 'on' : ''}">${A.DIAS[A.diaSemana(x.d)]}</span>`).join('') : `<span>${Number(dias[0].d.slice(8))}</span><span>${Number(dias[Math.floor(dias.length / 2)].d.slice(8))}</span><span>${Number(dias[dias.length - 1].d.slice(8))}</span>`}</div>
                    <p class="cx-leg"><span><i class="r"></i>Recebido</span><span><i></i>A receber</span></p></section>` : ''}
                <section class="card"><h2>Por quadra</h2>${quadras.map((q) => { const x = r.porQuadra[q.id] || { previsto: 0, recebido: 0, reservas: 0 };
                    return `<div class="cx-q"><p><b>${esc(q.nome)}</b><span>${R(x.recebido)} <small>de ${R(x.previsto)}</small></span></p><div class="barra dupla"><i class="p" style="width:${(x.previsto / mais * 100).toFixed(1)}%"></i><i style="width:${(x.recebido / mais * 100).toFixed(1)}%"></i></div><small>${x.reservas} ${x.reservas === 1 ? 'reserva' : 'reservas'}</small></div>`; }).join('')}</section>
                <section class="card cx-pend"><h2>Falta receber${pend.length ? `<span class="selo aviso">${R(pend.reduce((s, x) => s + x.valor, 0))}</span>` : ''}</h2>
                    ${pend.length ? `<ul>${pend.map((x, i) => `<li><div><b>${esc(x.nome || 'Reserva')}</b><small>${x.data === hoje ? 'hoje' : A.dataBR(x.data)} às ${esc(x.hora)}<br>${esc(nomeQ(x.quadra))}</small></div><strong>${R(x.valor)}</strong>
                        <span>${x.fone ? linkZap(x.fone, textoCobranca(x), ic('zap'), 'icon-btn" aria-label="Cobrar no WhatsApp') : ''}<button type="button" class="btn btn-sm" data-recebi="${i}">Recebi</button></span></li>`).join('')}</ul>` : vazio('check', 'Tudo recebido', 'Ninguém devendo até hoje neste período.')}</section>
            </div>`;
        const c = $('conteudo');
        c.querySelectorAll('[data-per]').forEach((b) => { b.onclick = () => { st.periodo = b.dataset.per; desenhar(); }; });
        c.querySelectorAll('[data-dia]').forEach((b) => { b.onclick = () => { const x = dias.find((y) => y.d === b.dataset.dia); c.querySelectorAll('[data-dia]').forEach((y) => y.classList.toggle('on', y === b)); $('cx-dia').textContent = `${maiuscula(diaMes(x.d))}: ${R(x.recebido)} recebido${x.aReceber ? `, ${R(x.aReceber)} a receber` : ''}, ${x.reservas} ${x.reservas === 1 ? 'reserva' : 'reservas'}.`; }; });
        c.querySelectorAll('[data-recebi]').forEach((b) => { b.onclick = async () => { ocupado(b, true); try { await marcarPago(pend[Number(b.dataset.recebi)]); toast('Pagamento registrado'); desenhar(); } catch (e) { ocupado(b, false); falhou(e); } }; });
    }
    function textoCobranca(x) {
        let t = `Fala, ${primeiro(x.nome)}! O jogo de ${A.dataBR(x.data, true)} às ${x.hora} na ${st.arena.nome} ficou em aberto: ${R(x.valor)}.`;
        if (st.arena.pix && st.arena.pix.chave) t += `\nPix: ${st.arena.pix.chave}${st.arena.pix.nome ? ' (' + st.arena.pix.nome + ')' : ''}`;
        return t + '\nValeu!';
    }

    // =================================================================== início
    function iniciar() {
        fb = window.fb;
        Base.ligarVideo();
        ligarLogin();
        window.ConfigArena.ligar({ st, fb, R, ir, ehPC, num, virgula, maiuscula, linkPublico, compartilharLink, erroTxt, falhou });
        fb.aoMudarLogin(async (user) => {
            pararTudo();
            st.user = user; st.arena = null; st.arenaId = null;
            if (!user) return mostrar('tela-login');
            mostrar('carregando');
            try {
                const minhas = await fb.ler('arenas_de/' + user.uid), id = minhas && Object.keys(minhas)[0];
                if (id) abrirArena(id); else mostrar('tela-criar');
            } catch (e) { mostrar('tela-criar'); }
        });
    }
    Base.quando(iniciar);
})();
