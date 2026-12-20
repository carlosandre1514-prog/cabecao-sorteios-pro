// =====================================================================
// painel-arena.js — o app do dono da arena (Cabeção Arenas)
//   Agenda (dia, quadra, horários) · Pedidos (do link público) · Mensalistas · Caixa · Arena (configurações)
// As regras (horários, preços, mensalistas, financeiro) ficam em agenda.js; o Firebase em fb.js.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const R = A.reais;
    const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
    const VERSAO_TERMOS = '2026-11-19+arenas-2026-12-18';   // termos com o item 9-A (Cabeção Arenas)
    const TIPOS = ['Society', 'Futsal', 'Campo', 'Areia', 'Vôlei', 'Beach tennis', 'Outro'];

    const st = {
        user: null, arenaId: null, arena: null, aba: 'agenda',
        data: A.agoraLocal().data, quadra: 'todas',
        reservasDia: {}, fixas: {}, pedidos: {}, periodo: 'semana',
        vista: 'dia', quadraSemana: null, semanaDe: null, semanaDados: {}, vitrine: '',
        pararDia: null, parar: []
    };
    let fb = null;
    const ehPC = () => window.matchMedia('(min-width: 900px)').matches;
    const TITULOS = { agenda: 'Agenda', pedidos: 'Pedidos pelo link', mensalistas: 'Mensalistas', caixa: 'Caixa', arena: 'Arena e quadras' };
    let eraPC = ehPC();
    window.addEventListener('resize', () => { if (ehPC() !== eraPC) { eraPC = ehPC(); desenharTopo(); desenhar(); } });

    // ---------- utilidades de tela ----------
    function mostrar(qual) {
        ['carregando', 'tela-login', 'tela-criar', 'app'].forEach((id) => $(id).classList.toggle('hidden', id !== qual));
        const f = $('fundo-3d'); if (f) f.classList.toggle('hidden', qual !== 'tela-login' && qual !== 'tela-criar');
    }
    let tToast = 0;
    function toast(msg, tipo) {
        const t = $('toast');
        t.textContent = msg; t.className = 'toast' + (tipo === 'erro' ? ' erro' : '');
        clearTimeout(tToast); tToast = setTimeout(() => t.classList.add('hidden'), 3200);
    }
    function abrirSheet(titulo, html, ligar) {
        const p = $('sheet-painel');
        p.innerHTML = `<div class="sheet-alca"></div><div class="sheet-cab"><h2>${titulo}</h2><button type="button" class="icon-btn" data-fechar aria-label="Fechar">${ic('x')}</button></div>${html}`;
        $('sheet').classList.remove('hidden');
        if (ligar) ligar(p);
    }
    function fecharSheet() { $('sheet').classList.add('hidden'); $('sheet-painel').innerHTML = ''; }
    $('sheet').addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) fecharSheet(); });
    const ocupado = (btn, sim) => { if (!btn) return; btn.disabled = sim; if (sim) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy'); };
    const num = (v) => { const n = parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
    const virgula = (v) => (Number(v) || 0).toFixed(2).replace('.', ',');
    const abrirZap = (fone, texto) => window.open(A.linkWhats(fone, texto), '_blank');
    const caminho = (base, ...resto) => [base, st.arenaId, ...resto].join('/');
    const linkPublico = () => new URL('reservar.html?a=' + encodeURIComponent(st.arenaId), location.href).href;
    const erroTxt = (e) => /permission/i.test(String(e && (e.code || e.message))) ? 'O Firebase não deixou. Publique as regras novas do banco (database.rules.json).' : 'Não deu certo. Confira a internet e tente de novo.';

    // ---------- login (só entra quem a administração criou; não existe cadastro aqui) ----------
    function ligarLogin() {
        const f = $('form-login');
        const aviso = (m, ok) => { const e = $('lg-erro'); e.textContent = m; e.className = 'erro' + (ok ? ' ok-msg' : ''); };
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = $('lg-email').value.trim(), senha = $('lg-senha').value;
            if (!email || !senha) return aviso('Preencha o e-mail e a senha.');
            ocupado($('lg-ok'), true);
            try { await fb.entrar(email, senha); }
            catch (er) {
                const c = er && er.code || '';
                aviso(/network/.test(c) ? 'Sem internet.' : /too-many/.test(c) ? 'Muitas tentativas. Espere um pouco e tente de novo.' : 'E-mail ou senha incorretos.');
            } finally { ocupado($('lg-ok'), false); $('lg-senha').value = ''; }
        });
        $('lg-esqueci').addEventListener('click', async () => {
            const email = $('lg-email').value.trim();
            if (!email) return aviso('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
            try { await fb.esqueci(email); } catch (er) { /* não revela se o e-mail existe */ }
            aviso('Se esse e-mail tiver acesso, chegou um link para criar outra senha (veja o spam).', true);
        });
    }
    function ligarCriar() { $('cr-sair').addEventListener('click', () => fb.sair()); }

    // ---------- abrir a arena e escutar o banco ----------
    function pararTudo() { st.parar.forEach((p) => { try { p(); } catch (e) { /* ok */ } }); st.parar = []; if (st.pararDia) st.pararDia(); st.pararDia = null; }
    function abrirArena(id) {
        pararTudo();
        st.arenaId = id;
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
            st.vitrine = ''; desenharAprovacao(); if (st.arena) sincronizarVitrine();
        }));
        st.parar.push(fb.ouvir(caminho('arenas_fixas'), (v) => { st.fixas = v || {}; desenhar(); }));
        st.parar.push(fb.ouvir(caminho('arenas_pedidos'), (v) => { st.pedidos = v || {}; desenharBadge(); if (st.aba === 'pedidos') desenhar(); }));
        ouvirDia();
        mostrar('app');
        const c = $('conteudo'); c.classList.add('anima'); setTimeout(() => c.classList.remove('anima'), 1200);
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
        // no computador o topo mostra a seção (o nome da arena fica no menu lateral)
        $('topo-nome').textContent = ehPC() ? TITULOS[st.aba] : (st.arena.nome || 'Minha arena');
        $('topo-sub').textContent = ehPC() ? (st.arena.nome || '') + (st.arena.cidade ? ' · ' + st.arena.cidade : '') : [st.arena.cidade, 'Cabeção Arenas'].filter(Boolean).join(' · ');
        $('lat-nome').textContent = st.arena.nome || 'Minha arena';
        if (st.arena.logo) { $('topo-logo').src = st.arena.logo; $('lat-logo').src = st.arena.logo; }
    }
    // aviso enquanto o administrador não aprova a arena
    function desenharAprovacao() {
        const el = $('aviso-aprov'); if (!el) return;
        el.classList.toggle('hidden', st.aprovada !== false);
    }
    function desenharBadge() {
        const n = Object.keys(st.pedidos || {}).length;
        [$('badge-pedidos'), $('badge-lat')].forEach((b) => { b.textContent = n; b.classList.toggle('hidden', !n); });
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
    function irParaAba(aba) {
        st.aba = aba;
        document.querySelectorAll('.nav-in [data-aba], .lateral-nav [data-aba]').forEach((x) => x.classList.toggle('on', x.dataset.aba === aba));
        window.scrollTo(0, 0);
        desenharTopo(); desenhar();
        // as telas entram com animação só ao trocar de aba (não a cada atualização do banco)
        const c = $('conteudo'); c.classList.remove('anima'); void c.offsetWidth; c.classList.add('anima');
        clearTimeout(irParaAba.t); irParaAba.t = setTimeout(() => c.classList.remove('anima'), 900);
    }
    document.querySelectorAll('.nav-in, .lateral-nav').forEach((m) => m.addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) irParaAba(b.dataset.aba); }));
    $('btn-link').addEventListener('click', compartilharLink);
    $('lat-link').addEventListener('click', compartilharLink);
    function compartilharLink() {
        const url = linkPublico(), texto = `Reserve sua quadra no ${st.arena.nome}: ${url}`;
        if (navigator.share) navigator.share({ title: st.arena.nome, text: texto }).catch(() => {});
        else abrirZap('', texto);
    }
    function desenhar() {
        if (!st.arena) return;
        $('conteudo').classList.remove('cfg');
        ({ agenda: desenharAgenda, pedidos: desenharPedidos, mensalistas: desenharMensalistas, caixa: desenharCaixa, arena: desenharConfig })[st.aba]();
    }

    // =================================================================== AGENDA
    // "Deixe sua arena pronta": o que falta para a página de reservas ficar completa
    function checklistHtml() {
        const a = st.arena || {};
        let fechado = false; try { fechado = localStorage.getItem('ck_fechado_' + st.arenaId) === '1'; } catch (e) { /* ok */ }
        const quadrasOk = Object.values(a.quadras || {}).some((q) => q && q.ativa !== false && q.preco > 0);
        const itens = [
            ['Foto da arena', !!a.temFoto], ['Endereço', !!a.endereco], ['WhatsApp', !!a.whats], ['Quadra com preço', quadrasOk],
            ['Horário de funcionamento', !!a.funcionamento], ['Formas de pagamento', !!Object.keys(a.pagamento || {}).length], ['Texto sobre a arena', !!a.sobre]
        ];
        const feitos = itens.filter(([, ok]) => ok).length;
        if (fechado || feitos === itens.length) return '';
        return `<div class="card checklist"><div class="ck-topo"><div><h2>Deixe sua arena pronta</h2><p class="sub">${feitos} de ${itens.length} passos feitos. Falta:</p></div><button type="button" class="icon-btn" id="ck-fechar" aria-label="Esconder">${ic('x')}</button></div>
            <div class="ck-barra"><i style="width:${Math.round(feitos / itens.length * 100)}%"></i></div>
            <div class="ck-itens">${itens.filter(([, ok]) => !ok).map(([t]) => `<span><b></b>${t}</span>`).join('')}</div>
            <div class="btns"><button type="button" class="btn btn-verde" data-ir="arena">Completar agora</button></div></div>`;
    }
    function ligarChecklist(c) {
        const b = c.querySelector('#ck-fechar');
        if (b) b.onclick = () => { try { localStorage.setItem('ck_fechado_' + st.arenaId, '1'); } catch (e) { /* ok */ } desenhar(); };
    }
    function desenharAgenda() {
        if (ehPC()) return desenharAgendaPC();
        const hoje = A.agoraLocal().data;
        const dia = A.montarDia({ arena: st.arena, data: st.data, reservas: st.reservasDia, fixas: st.fixas });
        const fin = A.resumoFinanceiro({ arena: st.arena, reservasPorData: { [st.data]: st.reservasDia }, fixas: st.fixas, de: st.data, ate: st.data });
        const total = dia.reduce((s, q) => s + q.slots.length, 0), ocupados = dia.reduce((s, q) => s + q.slots.filter((x) => x.estado !== 'livre' && x.estado !== 'passado').length, 0);
        const dias = []; for (let i = -1; i < 14; i++) dias.push(A.somarDias(hoje, i));
        const quadras = A.quadrasAtivas(st.arena);
        if (st.quadra !== 'todas' && !quadras.some((q) => q.id === st.quadra)) st.quadra = 'todas';
        const vis = st.quadra === 'todas' ? dia : dia.filter((q) => q.quadraId === st.quadra);
        const selo = (s) => s.estado === 'passado' ? '—' : s.estado === 'livre' ? 'Livre' : s.estado === 'fixa' ? 'Mensalista' : s.estado === 'bloqueio' ? 'Bloqueado'
            : s.reserva && s.reserva.status === 'paga' ? 'Pago' : 'A receber';
        const classe = (s) => s.estado === 'reservada' && s.reserva.status === 'paga' ? 'paga' : s.estado;
        // o horário que está rolando agora ganha o selo "AGORA"
        const func = (st.arena.funcionamento || {})[A.diaSemana(st.data)], dur = Number(st.arena.duracao) || 60, agoraMin = A.agoraLocal().minuto;
        const ehAgora = (s) => st.data === hoje && s.passou && (() => { const m = A.minutoNoDia(s.hora, func); return m <= agoraMin && agoraMin < m + dur; })();
        const nome = (s) => s.estado === 'livre' || s.estado === 'passado' ? (s.passou ? (ehAgora(s) ? 'Vago' : 'Já passou') : 'Livre · ' + R(s.preco))
            : s.estado === 'fixa' ? esc(s.fixa.nome) : esc(s.reserva.nome || 'Reserva');
        const sub = (s) => s.estado === 'fixa' ? `${A.descreverFixa(s.fixa)} · ${R(s.fixa.valor)}`
            : s.estado === 'reservada' ? `${R(s.reserva.valor)}${s.reserva.origem === 'link' ? ' · pelo link' : ''}${s.reserva.fixa ? ' · mensalista' : ''}`
                : s.estado === 'bloqueio' ? 'Horário fechado' : s.estado === 'passado' ? (ehAgora(s) ? 'Horário vago, já começou' : 'Ninguém marcou') : 'Toque para reservar';
        $('conteudo').innerHTML = `
            ${checklistHtml()}
            <div class="nav-dia">
                <button type="button" class="icon-btn" data-mudar="-1" aria-label="Dia anterior">${ic('left')}</button>
                <h2>${st.data === hoje ? 'Hoje · ' : ''}${A.dataBR(st.data, true)}</h2>
                <button type="button" class="icon-btn" data-mudar="1" aria-label="Próximo dia">${ic('right')}</button>
                <button type="button" class="icon-btn" data-calendario aria-label="Abrir o calendário">${ic('cal')}</button>
            </div>
            <div class="dias" style="margin-top:12px;">${dias.map((d) => {
                const fechado = !A.horariosDoDia((st.arena.funcionamento || {})[A.diaSemana(d)], st.arena.duracao).length;
                return `<button type="button" class="dia ${d === st.data ? 'on' : ''} ${fechado ? 'fechado' : ''}" data-data="${d}"><small>${A.DIAS[A.diaSemana(d)]}</small><b>${d.slice(8)}</b></button>`;
            }).join('')}</div>
            <div class="placar">
                <div class="placar-anel" style="--p:${total ? Math.round(ocupados / total * 100) : 0}"><b class="num">${ocupados}<small>/${total}</small></b><span>ocupados</span></div>
                <div class="placar-num">
                    <div class="verde"><small>Recebido</small><strong class="num">${R(fin.recebido)}</strong></div>
                    <div class="ouro"><small>A receber</small><strong class="num">${R(fin.aReceber)}</strong></div>
                </div>
            </div>
            ${quadras.length > 1 ? `<div class="chips"><button type="button" class="chip ${st.quadra === 'todas' ? 'on' : ''}" data-quadra="todas">Todas</button>${quadras.map((q) => `<button type="button" class="chip ${st.quadra === q.id ? 'on' : ''}" data-quadra="${q.id}">${esc(q.nome)}</button>`).join('')}</div>` : ''}
            ${!total ? `<div class="card vazio" style="margin-top:14px;">${ic('lock')}<p>A arena está fechada neste dia.</p><button type="button" class="link-btn" data-ir="arena">Mudar o horário de funcionamento</button></div>` : ''}
            ${vis.map((q) => `
                ${dia.length > 1 && st.quadra === 'todas' ? `<p class="titulo-secao">${esc(q.quadraNome)}${q.tipo ? ' · ' + esc(q.tipo) : ''}</p>` : '<div style="height:4px"></div>'}
                <div class="slots">${q.slots.map((s) => `
                    <button type="button" class="slot ${classe(s)} ${ehAgora(s) ? 'agora' : s.passou ? 'passado' : ''}" data-slot="${q.quadraId}|${s.hora}">
                        <span class="slot-hora">${s.hora}${ehAgora(s) ? '<i class="ao-vivo">agora</i>' : ''}</span>
                        <span class="slot-txt"><b>${nome(s)}</b><small>${sub(s)}</small></span>
                        <span class="selo">${s.estado === 'livre' ? ic('plus', 'i-sm') : selo(s)}</span>
                    </button>`).join('')}</div>`).join('')}`;
        const c = $('conteudo');
        c.querySelectorAll('[data-mudar]').forEach((b) => b.addEventListener('click', () => irParaData(A.somarDias(st.data, Number(b.dataset.mudar)))));
        c.querySelectorAll('[data-data]').forEach((b) => b.addEventListener('click', () => irParaData(b.dataset.data)));
        c.querySelectorAll('[data-calendario]').forEach((b) => b.addEventListener('click', abrirCalendario));
        c.querySelectorAll('[data-quadra]').forEach((b) => b.addEventListener('click', () => { st.quadra = b.dataset.quadra; desenhar(); }));
        c.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => irParaAba(b.dataset.ir)));
        ligarChecklist(c);
        c.querySelectorAll('[data-slot]').forEach((b) => b.addEventListener('click', () => {
            const [qid, hora] = b.dataset.slot.split('|');
            const q = dia.find((x) => x.quadraId === qid), s = q && q.slots.find((x) => x.hora === hora);
            if (s) abrirHorario(q, s);
        }));
        const on = c.querySelector('.dia.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    }

    // ---------- calendário do mês: ocupação de cada dia e pulo para qualquer data (até anos na frente) ----------
    const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    function abrirCalendario() {
        const hoje = A.agoraLocal().data;
        let mes = st.data.slice(0, 7);
        const somarMes = (m, n) => { let [a, b] = m.split('-').map(Number); b += n; a += Math.floor((b - 1) / 12); b = ((b - 1) % 12 + 12) % 12 + 1; return a + '-' + String(b).padStart(2, '0'); };
        abrirSheet('Calendário', '<div id="cal-corpo"></div>', (p) => {
            const corpo = p.querySelector('#cal-corpo');
            async function pintar() {
                const [ano, m] = mes.split('-').map(Number), primeiro = mes + '-01', nDias = new Date(Date.UTC(ano, m, 0)).getUTCDate();
                corpo.innerHTML = `<div class="cal-nav"><button type="button" class="icon-btn" data-m="-12" aria-label="Ano anterior">${ic('left')}</button><span class="cal-ano">${ano}</span><button type="button" class="icon-btn" data-m="12" aria-label="Próximo ano">${ic('right')}</button></div>
                    <div class="cal-nav"><button type="button" class="icon-btn" data-m="-1" aria-label="Mês anterior">${ic('left')}</button><b class="cal-mes">${MESES[m - 1]}</b><button type="button" class="icon-btn" data-m="1" aria-label="Próximo mês">${ic('right')}</button></div>
                    <div class="cal-grade cal-sem">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
                    <div class="cal-grade" id="cal-dias"><div class="carregando" style="grid-column:1/-1;min-height:120px"></div></div>
                    <div class="campo"><label for="cal-data">Ir direto para uma data</label><input type="date" id="cal-data" value="${st.data}"></div>
                    <div class="btns btns-2"><button type="button" class="btn btn-cinza" data-m-hoje>Hoje</button><button type="button" class="btn btn-cinza" data-fechar>Fechar</button></div>`;
                corpo.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mes = somarMes(mes, Number(b.dataset.m)); pintar(); });
                corpo.querySelector('[data-m-hoje]').onclick = () => { fecharSheet(); irParaData(hoje); };
                corpo.querySelector('#cal-data').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { fecharSheet(); irParaData(e.target.value); } };
                let dados = {};
                try { dados = await fb.lerEntre(caminho('arenas_reservas'), primeiro, mes + '-31'); } catch (e) { /* mostra sem números */ }
                const alvo = corpo.querySelector('#cal-dias'); if (!alvo || mes !== primeiro.slice(0, 7)) return;
                const vazios = A.diaSemana(primeiro);
                let html = '<span></span>'.repeat(vazios);
                for (let d = 1; d <= nDias; d++) {
                    const data = mes + '-' + String(d).padStart(2, '0');
                    const dia = A.montarDia({ arena: st.arena, data, reservas: dados[data] || {}, fixas: st.fixas });
                    const total = dia.reduce((x, q) => x + q.slots.length, 0), oc = dia.reduce((x, q) => x + q.slots.filter((y) => y.estado !== 'livre' && y.estado !== 'passado').length, 0);
                    const nivel = !total ? 'fechado' : oc >= total ? 'cheio' : oc ? 'parcial' : '';
                    html += `<button type="button" class="cal-dia ${nivel} ${data === hoje ? 'hoje' : ''} ${data === st.data ? 'on' : ''} ${data < hoje ? 'passou' : ''}" data-d="${data}"><b>${d}</b><small>${total ? (oc ? oc + '/' + total : '') : '—'}</small></button>`;
                }
                alvo.innerHTML = html;
                alvo.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { fecharSheet(); irParaData(b.dataset.d); });
            }
            pintar();
        });
    }
    function irParaData(d) {
        st.data = d; ouvirDia(); desenhar();
        const c = $('conteudo'); c.classList.add('anima-slots'); clearTimeout(irParaData.t); irParaData.t = setTimeout(() => c.classList.remove('anima-slots'), 700);
    }

    // ---------- agenda no computador: grade ----------
    const segunda = (d) => A.somarDias(d, -((A.diaSemana(d) + 6) % 7));
    async function carregarSemana() {
        const de = segunda(st.data), ate = A.somarDias(de, 6);
        try { st.semanaDados = await fb.lerEntre(caminho('arenas_reservas'), de, ate); } catch (e) { st.semanaDados = st.semanaDados || {}; }
        st.semanaDe = de;
        if (st.aba === 'agenda') desenhar();
    }
    function celulaHtml(s, attrs) {
        if (!s) return '<div class="celula fechada">—</div>';
        const r = s.reserva, cls = s.estado === 'reservada' && r.status === 'paga' ? 'paga' : s.estado;
        let corpo;
        if (s.estado === 'livre') corpo = `<small class="preco">${R(s.preco)}</small><b class="mais">+ Reservar</b>`;
        else if (s.estado === 'passado') corpo = '<small>—</small>';
        else if (s.estado === 'fixa') corpo = `<b>${esc(s.fixa.nome)}</b><small>${A.descreverFixa(s.fixa)} · ${R(s.fixa.valor)}</small>`;
        else if (s.estado === 'bloqueio') corpo = `<b>${esc(r.nome || 'Bloqueado')}</b><small>Bloqueado</small>`;
        else corpo = `<b>${esc(r.nome || 'Reserva')}</b><small>${r.status === 'paga' ? 'Pago' : 'A receber'} · ${R(r.valor)}${r.origem === 'link' ? ' · link' : ''}</small>`;
        return `<button type="button" class="celula ${cls} ${s.passou ? 'passado' : ''}" ${attrs}>${corpo}</button>`;
    }
    function desenharAgendaPC() {
        const hoje = A.agoraLocal().data, quadras = A.quadrasAtivas(st.arena);
        if (!st.quadraSemana || !quadras.some((q) => q.id === st.quadraSemana)) st.quadraSemana = quadras[0] && quadras[0].id;
        const semana = st.vista === 'semana';
        const de = segunda(st.data);
        if (semana && st.semanaDe !== de) { carregarSemana(); }
        const pendentes = Object.keys(st.pedidos || {}).length;
        let titulo, grade;
        if (!semana) {
            const dia = A.montarDia({ arena: st.arena, data: st.data, reservas: st.reservasDia, fixas: st.fixas });
            const fin = A.resumoFinanceiro({ arena: st.arena, reservasPorData: { [st.data]: st.reservasDia }, fixas: st.fixas, de: st.data, ate: st.data });
            const total = dia.reduce((s, q) => s + q.slots.length, 0), ocup = dia.reduce((s, q) => s + q.slots.filter((x) => x.estado !== 'livre' && x.estado !== 'passado').length, 0);
            titulo = (st.data === hoje ? 'Hoje · ' : '') + A.dataBR(st.data, true);
            const horas = dia.length ? dia[0].slots.map((s) => s.hora) : [];
            grade = `
                <div class="resumo">
                    <div><small>Horários ocupados</small><strong class="num">${ocup}/${total}</strong></div>
                    <div class="verde"><small>Recebido no dia</small><strong class="num">${R(fin.recebido)}</strong></div>
                    <div class="ouro"><small>A receber no dia</small><strong class="num">${R(fin.aReceber)}</strong></div>
                    <div><small>Pedidos esperando</small><strong class="num">${pendentes}</strong></div>
                </div>
                ${horas.length ? `<div class="grade-wrap"><table class="grade">
                    <thead><tr><th class="hora-col">Hora</th>${dia.map((q) => `<th>${esc(q.quadraNome)}<small>${esc(q.tipo || '')}</small></th>`).join('')}</tr></thead>
                    <tbody>${horas.map((h, i) => `<tr><td class="hora-col">${h}</td>${dia.map((q) => `<td>${celulaHtml(q.slots[i], `data-c="${st.data}|${q.quadraId}|${h}"`)}</td>`).join('')}</tr>`).join('')}</tbody>
                </table></div>` : `<div class="card vazio" style="margin-top:14px;">${ic('lock')}<p>A arena está fechada neste dia.</p><button type="button" class="link-btn" data-ir="arena">Mudar o horário de funcionamento</button></div>`}`;
        } else {
            const ate = A.somarDias(de, 6), dias = []; for (let i = 0; i < 7; i++) dias.push(A.somarDias(de, i));
            titulo = `Semana de ${A.dataBR(de)} a ${A.dataBR(ate)}`;
            const q = quadras.find((x) => x.id === st.quadraSemana);
            const porDia = dias.map((d) => {
                const md = A.montarDia({ arena: st.arena, data: d, reservas: (st.semanaDados || {})[d] || {}, fixas: st.fixas }).find((x) => x.quadraId === st.quadraSemana);
                return Object.fromEntries(((md && md.slots) || []).map((s) => [s.hora, s]));
            });
            const func = st.arena.funcionamento || {};
            const abreMin = Math.min(...[0, 1, 2, 3, 4, 5, 6].map((d) => (func[d] && !func[d].fechado ? A.minutos(func[d].abre) : 9999)));
            const ordem = (h) => { const m = A.minutos(h); return m < abreMin ? m + 1440 : m; };
            const horas = [...new Set(porDia.flatMap((o) => Object.keys(o)))].sort((a, b) => ordem(a) - ordem(b));
            const fin = A.resumoFinanceiro({ arena: st.arena, reservasPorData: st.semanaDados || {}, fixas: st.fixas, de, ate });
            grade = `
                <div class="chips">${quadras.map((x) => `<button type="button" class="chip ${x.id === st.quadraSemana ? 'on' : ''}" data-qsem="${x.id}">${esc(x.nome)}</button>`).join('')}</div>
                <div class="resumo">
                    <div><small>Reservas na semana (todas as quadras)</small><strong class="num">${fin.reservas}</strong></div>
                    <div class="verde"><small>Recebido</small><strong class="num">${R(fin.recebido)}</strong></div>
                    <div class="ouro"><small>A receber</small><strong class="num">${R(fin.aReceber)}</strong></div>
                    <div><small>Pedidos esperando</small><strong class="num">${pendentes}</strong></div>
                </div>
                ${q && horas.length ? `<div class="grade-wrap"><table class="grade">
                    <thead><tr><th class="hora-col">${esc(q.nome)}</th>${dias.map((d) => `<th class="${d === hoje ? 'hoje-col' : ''}">${A.DIAS[A.diaSemana(d)]} ${d.slice(8)}/${d.slice(5, 7)}<small>${d === hoje ? 'hoje' : ''}</small></th>`).join('')}</tr></thead>
                    <tbody>${horas.map((h) => `<tr><td class="hora-col">${h}</td>${dias.map((d, i) => `<td>${celulaHtml(porDia[i][h], `data-c="${d}|${st.quadraSemana}|${h}"`)}</td>`).join('')}</tr>`).join('')}</tbody>
                </table></div>` : `<div class="card vazio" style="margin-top:14px;">${ic('lock')}<p>Sem horários nesta semana.</p></div>`}`;
        }
        $('conteudo').innerHTML = `
            <div class="barra-agenda">
                <span class="data-txt">${titulo.charAt(0).toUpperCase() + titulo.slice(1)}</span>
                <button type="button" class="icon-btn" data-mudar="-1" aria-label="Anterior">${ic('left')}</button>
                <button type="button" class="btn btn-cinza btn-peq" data-hoje>Hoje</button>
                <button type="button" class="icon-btn" data-mudar="1" aria-label="Próximo">${ic('right')}</button>
                <button type="button" class="btn btn-cinza btn-peq" data-calendario>${ic('cal', 'i-sm')}Calendário</button>
                <input type="date" id="ag-data" value="${st.data}" aria-label="Ir para a data">
                <div class="seg-vista" role="tablist"><button type="button" class="${semana ? '' : 'on'}" data-vista="dia">${ic('grade', 'i-sm')}Dia</button><button type="button" class="${semana ? 'on' : ''}" data-vista="semana">${ic('cal', 'i-sm')}Semana</button></div>
            </div>
            ${checklistHtml()}
            ${grade}
            <div class="legenda">
                <span><i style="--c:transparent;border-style:dashed"></i>Livre (clique para reservar)</span><span><i style="--c:rgba(110,166,255,.4)"></i>A receber</span>
                <span><i style="--c:rgba(20,181,81,.5)"></i>Pago</span><span><i style="--c:rgba(180,140,255,.45)"></i>Mensalista</span><span><i style="--c:#30363a"></i>Bloqueado</span>
            </div>`;
        const c = $('conteudo');
        const passo = semana ? 7 : 1;
        c.querySelectorAll('[data-mudar]').forEach((b) => b.onclick = () => irParaData(A.somarDias(st.data, Number(b.dataset.mudar) * passo)));
        c.querySelector('[data-hoje]').onclick = () => irParaData(hoje);
        c.querySelectorAll('[data-calendario]').forEach((b) => b.onclick = abrirCalendario);
        c.querySelector('#ag-data').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) irParaData(e.target.value); };
        c.querySelectorAll('[data-vista]').forEach((b) => b.onclick = () => { st.vista = b.dataset.vista; st.semanaDe = null; desenhar(); });
        c.querySelectorAll('[data-qsem]').forEach((b) => b.onclick = () => { st.quadraSemana = b.dataset.qsem; desenhar(); });
        c.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => irParaAba(b.dataset.ir)));
        ligarChecklist(c);
        c.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => {
            const [d, qid, h] = b.dataset.c.split('|');
            const abrir = () => {
                const md = A.montarDia({ arena: st.arena, data: d, reservas: st.reservasDia, fixas: st.fixas }).find((x) => x.quadraId === qid);
                const s = md && md.slots.find((x) => x.hora === h);
                if (s) abrirHorario(md, s);
            };
            if (d !== st.data) { st.data = d; ouvirDia(); fb.ler(caminho('arenas_reservas', d)).then((v) => { st.reservasDia = v || {}; abrir(); }); }
            else abrir();
        });
    }

    // ---------- tocar num horário ----------
    function abrirHorario(q, s) {
        const titulo = `${s.hora} · ${esc(q.quadraNome)}`, quando = `<p class="sub">${A.dataBR(st.data, true)}</p>`;
        if (s.estado === 'livre' || s.estado === 'passado') return novoHorario(q, s, titulo, quando);
        if (s.estado === 'bloqueio') {
            return abrirSheet(titulo, `${quando}<p style="margin:12px 0 0;">Horário bloqueado${s.reserva.nome && s.reserva.nome !== 'Bloqueado' ? ': ' + esc(s.reserva.nome) : ''}.</p>
                <div class="btns"><button type="button" class="btn btn-cinza" id="h-desbloquear">Desbloquear</button></div>`, (p) => {
                p.querySelector('#h-desbloquear').onclick = () => cancelarReserva(s).then(() => { fecharSheet(); toast('Horário liberado'); });
            });
        }
        const r = s.estado === 'fixa' ? { ...s.fixa, quadra: q.quadraId, hora: s.hora, status: 'confirmada' } : s.reserva;
        const paga = r.status === 'paga';
        abrirSheet(titulo, `${quando}
            <div class="card" style="margin-top:12px;">
                <div class="item"><div class="txt"><b>${esc(r.nome)}</b><small>${r.fone ? esc(r.fone) : 'sem WhatsApp'}${s.estado === 'fixa' || r.fixa ? ' · mensalista' : ''}</small></div><span class="valor">${R(r.valor)}</span></div>
                <div class="item"><div class="txt"><b>${paga ? 'Pago' : 'A receber'}</b><small>${paga ? 'Pagamento registrado' : 'Toque abaixo quando receber'}</small></div><span class="selo" style="${paga ? 'color:#7fe04a;background:rgba(20,181,81,.14)' : 'color:#f6b90c;background:rgba(246,185,12,.12)'}">${paga ? 'Pago' : 'Pendente'}</span></div>
            </div>
            <div class="btns">
                ${paga ? '<button type="button" class="btn btn-cinza" id="h-naopago">Marcar como não pago</button>' : '<button type="button" class="btn btn-verde" id="h-pago">' + ic('check') + 'Recebi o pagamento</button>'}
                ${r.fone ? `<div class="btns btns-2" style="margin:0;"><button type="button" class="btn btn-zap" id="h-zap">${ic('zap')}Confirmar</button><button type="button" class="btn btn-cinza" id="h-lembrete">Lembrete</button></div>` : ''}
                ${s.estado === 'fixa' || r.fixa ? '<button type="button" class="btn btn-cinza" id="h-falta">Não vem só neste dia</button><button type="button" class="btn btn-perigo" id="h-encerrar">Encerrar mensalista a partir deste dia</button>'
                : '<button type="button" class="btn btn-perigo" id="h-cancelar">Cancelar reserva</button>'}
            </div>`, (p) => {
            const fid = s.fixaId || r.fixa;
            const pagar = p.querySelector('#h-pago');
            if (pagar) pagar.onclick = async () => {
                ocupado(pagar, true);
                try {
                    if (s.estado === 'fixa') await gravarReserva(q.quadraId, s.hora, { quadra: q.quadraId, hora: s.hora, nome: r.nome, fone: r.fone || '', valor: Number(r.valor) || 0, status: 'paga', origem: 'mensalista', fixa: fid });
                    else await fb.mudar(caminho('arenas_reservas', st.data, s.chave), { status: 'paga', pagoEm: Date.now() });
                    fecharSheet(); toast('Pagamento registrado');
                } catch (e) { ocupado(pagar, false); toast(erroTxt(e), 'erro'); }
            };
            const naoPago = p.querySelector('#h-naopago');
            if (naoPago) naoPago.onclick = () => fb.mudar(caminho('arenas_reservas', st.data, s.chave), { status: 'confirmada', pagoEm: null }).then(fecharSheet).catch((e) => toast(erroTxt(e), 'erro'));
            const zap = p.querySelector('#h-zap'); if (zap) zap.onclick = () => abrirZap(r.fone, A.textoConfirmacao(st.arena, r, st.data));
            const lembrete = p.querySelector('#h-lembrete'); if (lembrete) lembrete.onclick = () => abrirZap(r.fone, A.textoLembrete(st.arena, r, st.data));
            const cancelar = p.querySelector('#h-cancelar');
            if (cancelar) cancelar.onclick = () => cancelarReserva(s).then(() => { fecharSheet(); toast('Reserva cancelada: o horário voltou a ficar livre'); }).catch((e) => toast(erroTxt(e), 'erro'));
            const falta = p.querySelector('#h-falta');
            if (falta) falta.onclick = async () => {
                try {
                    if (s.estado !== 'fixa') await cancelarReserva(s);
                    await Promise.all(['arenas_fixas', 'arenas_fixas_pub'].map((b) => fb.gravar(caminho(b, fid, 'excecoes', st.data), true)));
                    fecharSheet(); toast('Horário livre só neste dia');
                } catch (e) { toast(erroTxt(e), 'erro'); }
            };
            const encerrar = p.querySelector('#h-encerrar');
            if (encerrar) encerrar.onclick = () => encerrarFixa(fid, st.data).then(fecharSheet);
        });
    }
    // opções de repetição a partir de um dia: toda semana, 15 em 15, nª semana do mês, última do mês, dia do mês
    function opcoesRepeticao(data) {
        const dia = A.diaSemana(data), n = A.semanaDoMes(data), D = Number(data.slice(8));
        const ops = [
            ['semanal', 'Toda semana · ' + A.descreverFixa({ dia })],
            ['quinzenal', 'A cada 15 dias · ' + A.descreverFixa({ dia, freq: 'quinzenal' })]
        ];
        if (n <= 4) ops.push(['mensal:' + n, 'Uma vez por mês · ' + A.descreverFixa({ dia, freq: 'mensal', semana: n })]);
        if (A.ehUltimaDoMes(data)) ops.push(['mensal:-1', 'Uma vez por mês · ' + A.descreverFixa({ dia, freq: 'mensal', semana: -1 })]);
        ops.push(['mensal-dia', 'Uma vez por mês · ' + A.descreverFixa({ freq: 'mensal-dia', diaMes: D })]);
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
    function novoHorario(q, s, titulo, quando) {
        abrirSheet(titulo, `${quando}
            <div class="chips" role="tablist" style="margin-top:12px;">
                <button type="button" class="chip on" data-tipo="avulsa">Reserva</button>
                <button type="button" class="chip" data-tipo="fixa">Fixo (repete)</button>
                <button type="button" class="chip" data-tipo="bloqueio">Bloquear</button>
            </div>
            <div id="nv-campos">
                <div class="campo"><label for="nv-nome">Nome</label><input id="nv-nome" maxlength="60" autocomplete="off" placeholder="Quem vai jogar"></div>
                <div class="campo nv-pessoa"><label for="nv-fone">WhatsApp</label><input id="nv-fone" inputmode="tel" maxlength="20" placeholder="(88) 99999-9999"></div>
                <div class="campo nv-pessoa"><label for="nv-valor">Valor (R$)</label><input id="nv-valor" inputmode="decimal" value="${virgula(s.preco)}"></div>
                <label class="chk nv-avulsa"><input type="checkbox" id="nv-pago"><span>Já está pago</span></label>
                <div class="nv-fixa hidden">
                    <div class="campo"><label for="nv-freq">Repete</label><select id="nv-freq">${opcoesRepeticao(st.data).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>
                    <p class="dica" id="nv-prox"></p>
                </div>
            </div>
            <div id="nv-erro" class="erro hidden"></div>
            <div class="btns"><button type="button" class="btn btn-verde" id="nv-ok">Salvar</button></div>`, (p) => {
            let tipo = 'avulsa';
            p.querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => {
                tipo = b.dataset.tipo;
                p.querySelectorAll('[data-tipo]').forEach((x) => x.classList.toggle('on', x === b));
                p.querySelectorAll('.nv-pessoa').forEach((el) => el.classList.toggle('hidden', tipo === 'bloqueio'));
                p.querySelector('.nv-avulsa').classList.toggle('hidden', tipo !== 'avulsa');
                p.querySelector('.nv-fixa').classList.toggle('hidden', tipo !== 'fixa');
                p.querySelector('#nv-nome').placeholder = tipo === 'bloqueio' ? 'Motivo (opcional): manutenção, evento…' : tipo === 'fixa' ? 'Nome do grupo ou do time' : 'Quem vai jogar';
            });
            const prox = () => {
                const f = { ...repeticao(p.querySelector('#nv-freq').value, st.data), inicio: st.data };
                p.querySelector('#nv-prox').textContent = `Às ${s.hora}. Próximos jogos: ${datasCurtas(A.proximasDatas(f, st.data, 4))}. Dá para dar folga num dia ou encerrar quando quiser.`;
            };
            p.querySelector('#nv-freq').onchange = prox; prox();
            const ok = p.querySelector('#nv-ok');
            ok.onclick = async () => {
                const erro = (m) => { const e = p.querySelector('#nv-erro'); e.textContent = m; e.classList.remove('hidden'); };
                const nome = p.querySelector('#nv-nome').value.trim(), foneTxt = p.querySelector('#nv-fone').value.trim();
                const fone = A.normalizarFone(foneTxt), valor = num(p.querySelector('#nv-valor').value);
                if (tipo !== 'bloqueio' && nome.length < 2) return erro('Digite o nome.');
                if (tipo !== 'bloqueio' && foneTxt && !fone) return erro('Confira o WhatsApp (DDD + número).');
                const pago = !!(p.querySelector('#nv-pago') || {}).checked;   // lido antes de o painel fechar
                ocupado(ok, true);
                try {
                    if (tipo === 'fixa') await criarFixa({ ...repeticao(p.querySelector('#nv-freq').value, st.data), quadra: q.quadraId, hora: s.hora, nome, fone, valor, inicio: st.data });
                    else await gravarReserva(q.quadraId, s.hora, tipo === 'bloqueio'
                        ? { quadra: q.quadraId, hora: s.hora, nome: nome || 'Bloqueado', status: 'bloqueio', valor: 0, origem: 'dono' }
                        : { quadra: q.quadraId, hora: s.hora, nome, fone, valor, status: pago ? 'paga' : 'confirmada', origem: 'dono' });
                    fecharSheet();
                    toast(tipo === 'fixa' ? 'Horário fixo criado' : tipo === 'bloqueio' ? 'Horário bloqueado' : 'Reserva salva');
                    if (tipo === 'avulsa' && fone) setTimeout(() => {
                        if (confirm('Mandar a confirmação no WhatsApp para ' + nome.split(' ')[0] + '?')) abrirZap(fone, A.textoConfirmacao(st.arena, { quadra: q.quadraId, hora: s.hora, nome, valor, status: pago ? 'paga' : 'confirmada' }, st.data));
                    }, 200);
                } catch (e) { ocupado(ok, false); erro(e.message && e.message.startsWith('Já') ? e.message : erroTxt(e)); }
            };
            setTimeout(() => p.querySelector('#nv-nome').focus(), 80);
        });
    }

    // ---------- gravações ----------
    async function gravarReserva(quadra, hora, dados, data = st.data) {
        const chave = A.chaveSlot(quadra, hora);
        await fb.gravar(caminho('arenas_reservas', data, chave), { ...dados, em: Date.now() });
        if (dados.status !== undefined) await fb.gravar(caminho('arenas_ocupacao', data, chave), 1);
    }
    async function cancelarReserva(s) {
        await fb.apagar(caminho('arenas_reservas', st.data, s.chave));
        await fb.apagar(caminho('arenas_ocupacao', st.data, s.chave));
        if (s.reserva && s.reserva.fixa) {   // mensalista que tinha virado reserva do dia: o dia fica de folga
            await Promise.all(['arenas_fixas', 'arenas_fixas_pub'].map((b) => fb.gravar(caminho(b, s.reserva.fixa, 'excecoes', st.data), true)));
        }
    }
    async function criarFixa(f) {
        const conflito = Object.values(st.fixas || {}).find((x) => A.fixasConflitam(f, x, f.inicio));
        if (conflito) throw new Error('Já existe um horário fixo que cai nesse mesmo dia e hora (' + conflito.nome + ', ' + A.descreverFixa(conflito).toLowerCase() + ').');
        const id = A.idNovo();
        const limpo = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));
        await fb.gravar(caminho('arenas_fixas', id), { ...limpo, em: Date.now() });
        const pub = { quadra: f.quadra, dia: f.dia, hora: f.hora, inicio: f.inicio };
        ['freq', 'semana', 'diaMes'].forEach((k) => { if (f[k] !== undefined) pub[k] = f[k]; });
        await fb.gravar(caminho('arenas_fixas_pub', id), pub);
    }
    async function encerrarFixa(fid, aPartir) {
        const f = st.fixas[fid]; if (!f) return;
        if (!confirm(`Encerrar o mensalista ${f.nome}? O horário fica livre a partir de ${A.dataBR(aPartir)}.`)) return;
        try {
            const fim = A.somarDias(aPartir, -1);
            if (fim < f.inicio) await Promise.all(['arenas_fixas', 'arenas_fixas_pub'].map((b) => fb.apagar(caminho(b, fid))));
            else await Promise.all(['arenas_fixas', 'arenas_fixas_pub'].map((b) => fb.gravar(caminho(b, fid, 'fim'), fim)));
            toast('Mensalista encerrado');
        } catch (e) { toast(erroTxt(e), 'erro'); }
    }

    // =================================================================== PEDIDOS
    function desenharPedidos() {
        const lista = Object.entries(st.pedidos || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
        const q = (id) => ((st.arena.quadras || {})[id] || {}).nome || 'quadra';
        $('conteudo').innerHTML = `
            <p class="titulo-secao">Pedidos pelo link <span class="acao"><button type="button" class="link-btn" id="pd-link">${ic('share', 'i-sm')} Divulgar o link</button></span></p>
            ${st.arena.aceitaPedidos === false ? '<div class="card"><p class="sub">Os pedidos pelo link estão desligados. Ligue em Arena, na seção Reservas pelo link.</p></div>' : ''}
            ${lista.length ? '<div class="lista-cards">' + lista.map((p) => `
                <div class="card pedido">
                    <div class="quando">${A.dataBR(p.data)} · ${esc(p.hora)}</div>
                    <p class="sub">${esc(q(p.quadra))}${p.valor ? ' · ' + R(p.valor) : ''}</p>
                    <div class="item" style="padding-bottom:0;"><div class="txt"><b>${esc(p.nome)}</b><small>${esc(A.formatarFone(p.fone))}${p.obs ? ' · ' + esc(p.obs) : ''}</small></div>
                        <button type="button" class="icon-btn" data-pzap="${p.id}" aria-label="Conversar no WhatsApp">${ic('zap')}</button></div>
                    <div class="btns btns-2"><button type="button" class="btn btn-cinza" data-recusar="${p.id}">Recusar</button><button type="button" class="btn btn-verde" data-aceitar="${p.id}">${ic('check')}Aceitar</button></div>
                </div>`).join('') + '</div>' : `<div class="card vazio">${ic('inbox')}<p>Nenhum pedido agora. Quando alguém pedir um horário pelo link, aparece aqui.</p></div>`}`;
        const c = $('conteudo');
        c.querySelector('#pd-link').onclick = compartilharLink;
        const achar = (id) => lista.find((x) => x.id === id);
        c.querySelectorAll('[data-pzap]').forEach((b) => b.onclick = () => abrirZap(achar(b.dataset.pzap).fone, `Olá, ${achar(b.dataset.pzap).nome.split(' ')[0]}! Aqui é do ${st.arena.nome}, sobre o seu pedido de reserva.`));
        c.querySelectorAll('[data-aceitar]').forEach((b) => b.onclick = () => aceitarPedido(achar(b.dataset.aceitar), b));
        c.querySelectorAll('[data-recusar]').forEach((b) => b.onclick = () => recusarPedido(achar(b.dataset.recusar)));
    }
    async function aceitarPedido(p, btn) {
        ocupado(btn, true);
        try {
            const reservas = await fb.ler(caminho('arenas_reservas', p.data)) || {};
            const chave = A.chaveSlot(p.quadra, p.hora);
            const fixa = Object.values(st.fixas || {}).some((f) => f.quadra === p.quadra && f.hora === p.hora && A.fixaValeNoDia(f, p.data));
            if (reservas[chave] || fixa) {
                ocupado(btn, false);
                toast('Esse horário já está ocupado. Recuse e ofereça outro.', 'erro');
                return;
            }
            const q = (st.arena.quadras || {})[p.quadra] || {};
            const valor = Number(p.valor) || A.precoHorario(q, p.hora, A.diaSemana(p.data));
            const r = { quadra: p.quadra, hora: p.hora, nome: p.nome, fone: p.fone, valor, status: 'confirmada', origem: 'link' };
            await gravarReserva(p.quadra, p.hora, r, p.data);
            await fb.apagar(caminho('arenas_pedidos', p.id));
            toast('Reserva confirmada');
            abrirZap(p.fone, A.textoConfirmacao(st.arena, r, p.data));
        } catch (e) { ocupado(btn, false); toast(erroTxt(e), 'erro'); }
    }
    function recusarPedido(p) {
        abrirSheet('Recusar pedido', `<p class="sub">${A.dataBR(p.data, true)} às ${esc(p.hora)} · ${esc(p.nome)}</p>
            <div class="btns"><button type="button" class="btn btn-zap" id="rc-zap">${ic('zap')}Recusar e avisar no WhatsApp</button><button type="button" class="btn btn-cinza" id="rc-so">Só recusar</button></div>`, (el) => {
            const fazer = async (avisar) => {
                try { await fb.apagar(caminho('arenas_pedidos', p.id)); fecharSheet(); toast('Pedido recusado'); if (avisar) abrirZap(p.fone, A.textoRecusa(st.arena, p)); }
                catch (e) { toast(erroTxt(e), 'erro'); }
            };
            el.querySelector('#rc-zap').onclick = () => fazer(true);
            el.querySelector('#rc-so').onclick = () => fazer(false);
        });
    }

    // =================================================================== MENSALISTAS
    function desenharMensalistas() {
        const hoje = A.agoraLocal().data;
        const q = (id) => ((st.arena.quadras || {})[id] || {}).nome || 'quadra';
        const ativas = Object.entries(st.fixas || {}).filter(([, f]) => !f.fim || f.fim >= hoje)
            .map(([fid, f]) => [fid, f, A.proximasDatas(f, hoje, 1)[0] || '9999'])
            .sort((a, b) => (a[2] + a[1].hora).localeCompare(b[2] + b[1].hora));   // o próximo jogo primeiro
        const porMes = ativas.reduce((soma, [, f]) => soma + (Number(f.valor) || 0) * A.vezesPorMes(f), 0);
        const semana = ativas.filter(([, f]) => (f.freq || 'semanal') === 'semanal').length;
        $('conteudo').innerHTML = `
            <div class="resumo">
                <div><small>Horários fixos</small><strong class="num">${ativas.length}</strong></div>
                <div><small>Toda semana</small><strong class="num">${semana}</strong></div>
                <div class="verde"><small>Por mês (estimado)</small><strong class="num">${R(porMes)}</strong></div>
            </div>
            <p class="titulo-secao">Mensalistas e grupos fixos</p>
            <div class="card">${ativas.length ? ativas.map(([fid, f, prox]) => `
                <div class="item">
                    <div class="txt"><b>${esc(f.nome)}</b><small><span class="tag-rep">${esc(A.descreverFixa(f))} · ${esc(f.hora)}</span> ${esc(q(f.quadra))} · ${R(f.valor)}${prox !== '9999' ? ' · próximo: ' + A.dataBR(prox) : ''}${f.fone ? ' · ' + esc(f.fone) : ''}</small></div>
                    ${f.fone ? `<button type="button" class="icon-btn" data-fzap="${fid}" aria-label="WhatsApp">${ic('zap')}</button>` : ''}
                    <button type="button" class="icon-btn" data-fim="${fid}" aria-label="Encerrar">${ic('x')}</button>
                </div>`).join('') : `<div class="vazio">${ic('repeat')}<p>Nenhum horário fixo. Pode ser toda semana, de 15 em 15 dias ou uma vez por mês (ex.: toda 1ª sexta, ou todo dia 10). Toque num horário livre na Agenda e escolha "Fixo", ou use o botão abaixo.</p></div>`}</div>
            <div class="btns"><button type="button" class="btn btn-verde" id="mn-novo">${ic('plus')}Novo horário fixo</button></div>`;
        const c = $('conteudo');
        c.querySelectorAll('[data-fzap]').forEach((b) => b.onclick = () => { const f = st.fixas[b.dataset.fzap]; abrirZap(f.fone, `Fala, ${f.nome.split(' ')[0]}! Aqui é do ${st.arena.nome}.`); });
        c.querySelectorAll('[data-fim]').forEach((b) => b.onclick = () => encerrarFixa(b.dataset.fim, hoje));
        c.querySelector('#mn-novo').onclick = novoMensalista;
    }
    function novoMensalista() {
        const quadras = A.quadrasAtivas(st.arena), hoje = A.agoraLocal().data;
        abrirSheet('Novo horário fixo', `
            <div class="campo"><label for="mn-freq">Repete</label><select id="mn-freq">${Object.entries(A.FREQS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="linha-2">
                <div class="campo mn-sem hidden"><label for="mn-semana">Qual</label><select id="mn-semana">${[1, 2, 3, 4, -1].map((n) => `<option value="${n}">${A.ORDINAIS[n]}</option>`).join('')}</select></div>
                <div class="campo mn-dsem"><label for="mn-dia">Dia</label><select id="mn-dia">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}">${A.DIAS_LONGOS[d]}</option>`).join('')}</select></div>
                <div class="campo mn-dmes hidden"><label for="mn-diames">Dia do mês</label><select id="mn-diames">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">dia ${i + 1}</option>`).join('')}</select></div>
                <div class="campo"><label for="mn-hora">Horário</label><select id="mn-hora"></select></div>
            </div>
            <p class="dica" id="mn-prox"></p>
            <div class="campo"><label for="mn-quadra">Quadra</label><select id="mn-quadra">${quadras.map((q) => `<option value="${q.id}">${esc(q.nome)}</option>`).join('')}</select></div>
            <div class="campo"><label for="mn-nome">Nome do grupo ou do time</label><input id="mn-nome" maxlength="60" placeholder="Ex.: Pelada dos Amigos"></div>
            <div class="linha-2">
                <div class="campo"><label for="mn-fone">WhatsApp do responsável</label><input id="mn-fone" inputmode="tel" maxlength="20"></div>
                <div class="campo"><label for="mn-valor">Valor por jogo (R$)</label><input id="mn-valor" inputmode="decimal"></div>
            </div>
            <div id="mn-erro" class="erro hidden"></div>
            <div class="btns"><button type="button" class="btn btn-verde" id="mn-ok">Salvar horário fixo</button></div>`, (p) => {
            const el = (id) => p.querySelector('#' + id);
            const freq = el('mn-freq'), dia = el('mn-dia'), semana = el('mn-semana'), diaMes = el('mn-diames'), hora = el('mn-hora'), quadra = el('mn-quadra'), valor = el('mn-valor');
            // a regra escolhida, com o início no próximo dia em que ela cai (hoje, se cair hoje)
            const regra = () => {
                const f = { freq: freq.value, dia: Number(dia.value) };
                if (f.freq === 'mensal') f.semana = Number(semana.value);
                if (f.freq === 'mensal-dia') f.diaMes = Number(diaMes.value);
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
                    const antes = hora.value, horas = A.horariosDoDia((st.arena.funcionamento || {})[wd], st.arena.duracao);
                    hora.innerHTML = horas.length ? horas.map((h) => `<option${h === antes ? ' selected' : ''}>${h}</option>`).join('') : '<option value="">fechado</option>';
                }
                valor.value = virgula(A.precoHorario((st.arena.quadras || {})[quadra.value], hora.value, wd));
                const proximas = A.proximasDatas(r, hoje, 4);
                el('mn-prox').textContent = `${A.descreverFixa(r)}${hora.value ? ' às ' + hora.value : ''}. Próximos jogos: ${datasCurtas(proximas)}.`;
            };
            [freq, dia, semana, diaMes].forEach((x) => x.onchange = () => atualizar(true));
            hora.onchange = () => atualizar(false); quadra.onchange = () => atualizar(false);
            atualizar(true);
            el('mn-ok').onclick = async () => {
                const erro = (m) => { const e = el('mn-erro'); e.textContent = m; e.classList.remove('hidden'); };
                const nome = el('mn-nome').value.trim(), foneTxt = el('mn-fone').value.trim(), fone = A.normalizarFone(foneTxt);
                if (!hora.value) return erro('A arena está fechada nesse dia.');
                if (nome.length < 2) return erro('Digite o nome do grupo.');
                if (foneTxt && !fone) return erro('Confira o WhatsApp.');
                try { await criarFixa({ ...regra(), quadra: quadra.value, hora: hora.value, nome, fone, valor: num(valor.value) }); fecharSheet(); toast('Horário fixo criado'); }
                catch (e) { erro(e.message && e.message.startsWith('Já') ? e.message : erroTxt(e)); }
            };
        });
    }

    // =================================================================== CAIXA
    const PERIODOS = { hoje: 'Hoje', semana: 'Esta semana', mes: 'Este mês', passado: 'Mês passado' };
    function intervalo(qual) {
        const hoje = A.agoraLocal().data;
        if (qual === 'hoje') return [hoje, hoje];
        if (qual === 'semana') { const seg = A.somarDias(hoje, -((A.diaSemana(hoje) + 6) % 7)); return [seg, A.somarDias(seg, 6)]; }
        const [a, m] = hoje.split('-').map(Number);
        const mes = qual === 'mes' ? [a, m] : (m === 1 ? [a - 1, 12] : [a, m - 1]);
        const ini = `${mes[0]}-${String(mes[1]).padStart(2, '0')}-01`;
        const prox = mes[1] === 12 ? `${mes[0] + 1}-01-01` : `${mes[0]}-${String(mes[1] + 1).padStart(2, '0')}-01`;
        return [ini, A.somarDias(prox, -1)];
    }
    async function desenharCaixa() {
        const [de, ate] = intervalo(st.periodo);
        $('conteudo').innerHTML = `<div class="chips" style="margin-top:6px;">${Object.entries(PERIODOS).map(([k, t]) => `<button type="button" class="chip ${st.periodo === k ? 'on' : ''}" data-per="${k}">${t}</button>`).join('')}</div><div id="cx-corpo" class="carregando" style="min-height:200px"></div>`;
        $('conteudo').querySelectorAll('[data-per]').forEach((b) => b.onclick = () => { st.periodo = b.dataset.per; desenhar(); });
        let porData = {};
        try { porData = await fb.lerEntre(caminho('arenas_reservas'), de, ate); } catch (e) { /* sem internet: mostra o que der */ }
        if (st.aba !== 'caixa') return;
        const r = A.resumoFinanceiro({ arena: st.arena, reservasPorData: porData, fixas: st.fixas, de, ate });
        const pend = A.pendentesPagamento({ reservasPorData: porData, fixas: st.fixas, de, ate: ate < A.agoraLocal().data ? ate : A.agoraLocal().data });
        const quadras = A.quadrasAtivas(st.arena);
        const corpo = $('cx-corpo'); corpo.className = '';
        corpo.innerHTML = `
            <p class="sub" style="margin:12px 2px 0;">${A.dataBR(de)} a ${A.dataBR(ate)}</p>
            <div class="resumo">
                <div><small>Previsto</small><strong class="num">${R(r.previsto)}</strong></div>
                <div class="verde"><small>Recebido</small><strong class="num">${R(r.recebido)}</strong></div>
                <div class="ouro"><small>A receber</small><strong class="num">${R(r.aReceber)}</strong></div>
            </div>
            <p class="titulo-secao">Por quadra</p>
            <div class="card">${quadras.map((q) => { const x = r.porQuadra[q.id] || { previsto: 0, recebido: 0, reservas: 0 }; const pct = x.previsto ? Math.round(100 * x.recebido / x.previsto) : 0;
                return `<div class="item" style="display:block;"><div style="display:flex;justify-content:space-between;"><b>${esc(q.nome)}</b><span class="valor">${R(x.recebido)} <small style="color:var(--texto-3)">de ${R(x.previsto)}</small></span></div><small style="color:var(--texto-3)">${x.reservas} reserva${x.reservas === 1 ? '' : 's'}</small><div class="barra"><span style="width:${pct}%"></span></div></div>`; }).join('')}</div>
            <p class="titulo-secao">Falta pagar (até hoje)</p>
            <div class="card">${pend.length ? pend.map((x, i) => `
                <div class="item"><div class="txt"><b>${esc(x.nome || 'Reserva')}</b><small>${A.dataBR(x.data)} ${esc(x.hora)} · ${esc(((st.arena.quadras || {})[x.quadra] || {}).nome || '')}${x.fixaId ? ' · mensalista' : ''}</small></div>
                    <span class="valor">${R(x.valor)}</span>${x.fone ? `<button type="button" class="icon-btn" data-cobrar="${i}" aria-label="Cobrar no WhatsApp">${ic('zap')}</button>` : ''}</div>`).join('') : `<div class="vazio">${ic('check')}<p>Ninguém devendo neste período.</p></div>`}</div>`;
        corpo.querySelectorAll('[data-cobrar]').forEach((b) => b.onclick = () => {
            const x = pend[Number(b.dataset.cobrar)];
            let t = `Fala, ${String(x.nome).split(' ')[0]}! O jogo de ${A.dataBR(x.data, true)} às ${x.hora} no ${st.arena.nome} ficou em aberto: ${R(x.valor)}.`;
            if (st.arena.pix && st.arena.pix.chave) t += `\nPix: ${st.arena.pix.chave}${st.arena.pix.nome ? ' (' + st.arena.pix.nome + ')' : ''}`;
            abrirZap(x.fone, t + '\nValeu!');
        });
    }

    // =================================================================== ARENA (configurações)
    function desenharConfig() {
        const a = st.arena, link = linkPublico(), func = a.funcionamento || {};
        const quadras = Object.entries(a.quadras || {}).sort(([, x], [, y]) => String(x.nome).localeCompare(String(y.nome), 'pt-BR', { numeric: true }));
        $('conteudo').innerHTML = `
            <p class="titulo-secao">Reservas pelo link</p>
            <div class="card">
                <p class="sub" style="word-break:break-all;">${esc(link)}</p>
                <div class="btns btns-2"><button type="button" class="btn btn-cinza" id="cf-copiar">${ic('copy')}Copiar</button><button type="button" class="btn btn-verde" id="cf-share">${ic('share')}Divulgar</button></div>
                <div class="linha-troca" style="margin-top:8px;"><div class="txt"><b>Aceitar pedidos pelo link</b><small>O cliente escolhe o horário e você confirma</small></div><label class="troca"><input type="checkbox" id="cf-pedidos" ${a.aceitaPedidos !== false ? 'checked' : ''}><span></span></label></div>
                <div class="linha-troca"><div class="txt"><b>Aparecer na vitrine de arenas</b><small>A lista pública com todas as arenas do Cabeção Arenas</small></div><label class="troca"><input type="checkbox" id="cf-vitrine" ${a.naVitrine !== false ? 'checked' : ''}><span></span></label></div>
                <div class="campo"><label for="cf-antec">Mostrar horários de até</label><select id="cf-antec">${[7, 14, 30, 60].map((d) => `<option value="${d}" ${Number(a.diasAntecedencia || 14) === d ? 'selected' : ''}>${d} dias para frente</option>`).join('')}</select></div>
            </div>

            <p class="titulo-secao">Quadras <span class="acao"><button type="button" class="link-btn" id="cf-nova-quadra">${ic('plus', 'i-sm')} Adicionar</button></span></p>
            <div class="card">${quadras.map(([id, q]) => `
                <button type="button" class="item" data-quadra-ed="${id}" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;color:inherit;text-align:left;cursor:pointer;">
                    <div class="txt"><b>${esc(q.nome)}${q.ativa === false ? ' (desativada)' : ''}</b><small>${esc(q.tipo || '')} · ${R(q.preco)}${q.precoNoite ? ' · noite ' + R(q.precoNoite) : ''}${q.precoFds ? ' · fim de semana ' + R(q.precoFds) : ''}</small></div>${ic('right', 'i-sm')}
                </button>`).join('')}</div>

            <p class="titulo-secao">Funcionamento</p>
            <div class="card">
                ${[1, 2, 3, 4, 5, 6, 0].map((d) => { const f = func[d] || { abre: '08:00', fecha: '23:00' }; return `
                    <div class="linha-troca">
                        <div class="txt"><b style="text-transform:capitalize;">${A.DIAS_LONGOS[d]}</b></div>
                        <input type="time" class="entrada" style="width:104px;min-height:40px;padding:0 8px;" data-abre="${d}" value="${esc(f.abre)}">
                        <input type="time" class="entrada" style="width:104px;min-height:40px;padding:0 8px;" data-fecha="${d}" value="${esc(f.fecha)}">
                        <label class="troca" title="Aberto"><input type="checkbox" data-aberto="${d}" ${f.fechado ? '' : 'checked'}><span></span></label>
                    </div>`; }).join('')}
                <div class="campo"><label for="cf-duracao">Cada horário dura</label><select id="cf-duracao">${[60, 90, 120].map((m) => `<option value="${m}" ${Number(a.duracao || 60) === m ? 'selected' : ''}>${m === 60 ? '1 hora' : m === 90 ? '1h30' : '2 horas'}</option>`).join('')}</select></div>
                <div class="btns"><button type="button" class="btn btn-verde" id="cf-salvar-func">Salvar funcionamento</button></div>
            </div>

            <p class="titulo-secao">Banner e logo</p>
            <div class="card">
                <div class="capa-ed"><div class="foto-arena ${a.temFoto ? '' : 'vazia'}" id="cf-foto-ver">${a.temFoto ? '' : `${ic('foto')}<span>Sem banner</span>`}</div><img class="capa-logo" id="cf-logo-ver" src="${esc(a.logo || 'img/icone-192.png')}" alt="Logo"></div>
                <p class="dica" style="margin-top:10px;">O banner é a foto grande no topo da sua página e no cartão da vitrine (use uma foto da quadra, deitada). O logo é a marca pequena, como a foto de perfil de uma loja.</p>
                <input type="file" id="cf-logo-arq" accept="image/*" class="hidden">
                <div class="btns btns-2"><button type="button" class="btn btn-cinza" id="cf-logo-trocar">${ic('foto')}${a.logo ? 'Trocar logo' : 'Colocar logo'}</button>${a.logo ? '<button type="button" class="btn btn-cinza" id="cf-logo-tirar">Tirar logo</button>' : ''}</div>
                <input type="file" id="cf-foto-arq" accept="image/*" class="hidden">
                <div class="btns btns-2"><button type="button" class="btn btn-verde" id="cf-foto-trocar">${ic('foto')}${a.temFoto ? 'Trocar banner' : 'Colocar banner'}</button>${a.temFoto ? '<button type="button" class="btn btn-cinza" id="cf-foto-tirar">Tirar banner</button>' : ''}</div>
            </div>

            <p class="titulo-secao">Mais fotos</p>
            <div class="card">
                <div class="galeria-ed" id="cf-galeria">${[1, 2, 3, 4].map((n) => `<button type="button" class="gal-slot ${n <= (Number(a.nGaleria) || 0) ? '' : 'vazia'}" data-gal="${n}" aria-label="Foto ${n + 1}">${n <= (Number(a.nGaleria) || 0) ? '' : ic('plus')}</button>`).join('')}</div>
                <p class="dica" style="margin-top:10px;">Até 4 fotos extras (além da principal). Toque numa foto para trocar ou tirar. Passam para o lado na página de reservas.</p>
                <input type="file" id="cf-gal-arq" accept="image/*" class="hidden">
            </div>

            <p class="titulo-secao">Sobre a arena</p>
            <div class="card">
                <div class="campo" style="margin-top:0;"><label for="cf-sobre">Apresentação (até 300 letras)</label><textarea id="cf-sobre" maxlength="300" rows="3" placeholder="Ex.: Quadras de grama sintética, vestiário e bar. Aniversários e torneios.">${esc(a.sobre || '')}</textarea></div>
                <p class="titulo-secao" style="margin-top:14px;">Etiquetas da arena</p>
                <div class="chips" id="cf-tags" style="margin-top:0;"></div>
                <div class="linha-add"><input id="cf-tag-novo" class="entrada" maxlength="24" placeholder="Nova etiqueta (ex.: Aluguel de chuteira)"><button type="button" class="btn btn-cinza" id="cf-tag-add">Adicionar</button></div>
                <p class="dica" style="margin-top:8px;">Sugestões (toque para adicionar):</p>
                <div class="chips" id="cf-tags-sug" style="margin-top:0;"></div>
                <div class="btns"><button type="button" class="btn btn-verde" id="cf-salvar-sobre">Salvar</button></div>
            </div>

            <p class="titulo-secao">Formas de pagamento</p>
            <div class="card">
                <div class="chips" style="margin-top:0;">${[['dinheiro', 'Dinheiro'], ['pix', 'Pix'], ['cartao', 'Cartão']].map(([k, t]) => `<button type="button" class="chip ${(a.pagamento || {})[k] ? 'on' : ''}" data-pag="${k}">${t}</button>`).join('')}</div>
                <p class="dica" style="margin-top:10px;">Aparece para o cliente na página de reservas. O pagamento não é feito pelo sistema: você confirma o horário pelo WhatsApp e, se for Pix, manda a chave por lá.</p>
                <div class="btns"><button type="button" class="btn btn-verde" id="cf-salvar-pag">Salvar</button></div>
            </div>

            <p class="titulo-secao">Dados da arena</p>
            <div class="card">
                <div class="campo" style="margin-top:0;"><label for="cf-nome">Nome</label><input id="cf-nome" maxlength="60" value="${esc(a.nome)}"></div>
                <div class="linha-2">
                    <div class="campo"><label for="cf-cidade">Cidade/UF</label><input id="cf-cidade" maxlength="60" value="${esc(a.cidade || '')}"></div>
                    <div class="campo"><label for="cf-whats">WhatsApp</label><input id="cf-whats" inputmode="tel" maxlength="20" value="${esc(a.whats || '')}"></div>
                </div>
                <div class="campo"><label for="cf-end">Endereço</label><input id="cf-end" maxlength="120" value="${esc(a.endereco || '')}" placeholder="Rua, número, bairro"></div>
                <p class="titulo-secao" style="margin-top:14px;">Outras unidades <span class="acao"><button type="button" class="link-btn" id="cf-loc-add">${ic('plus', 'i-sm')} Adicionar</button></span></p>
                <div id="cf-locais"></div>
                <p class="dica">Tem mais de um endereço na cidade? Adicione aqui: o cliente escolhe a unidade ao tocar em "Como chegar".</p>
                <div class="linha-2">
                    <div class="campo"><label for="cf-pixtipo">Tipo da chave Pix</label><select id="cf-pixtipo">${[['', 'Sem Pix'], ['telefone', 'Celular'], ['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['email', 'E-mail'], ['aleatoria', 'Aleatória']].map(([v, t]) => `<option value="${v}" ${((a.pix || {}).tipo || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
                    <div class="campo"><label for="cf-pix">Chave Pix</label><input id="cf-pix" maxlength="80" value="${esc((a.pix || {}).chave || '')}"></div>
                </div>
                <div class="campo"><label for="cf-pixnome">Nome de quem recebe o Pix</label><input id="cf-pixnome" maxlength="40" value="${esc((a.pix || {}).nome || '')}"></div>
                <p class="dica" style="margin-top:8px;">O nome, a cidade, o endereço e o WhatsApp aparecem na página de reservas. A chave Pix é privada: só você vê e usa nas mensagens de WhatsApp.</p>
                <div class="btns"><button type="button" class="btn btn-verde" id="cf-salvar-dados">Salvar dados</button></div>
            </div>

            <p class="titulo-secao">Conta</p>
            <div class="card">
                <div class="item"><div class="txt"><b>${esc(st.user.email || '')}</b><small>Seu e-mail de acesso não pode ser trocado</small></div></div>
                <p class="titulo-secao" style="margin-top:12px;">Trocar a senha</p>
                <div class="campo" style="margin-top:0;"><label for="cf-senha-atual">Senha de agora</label><input type="password" id="cf-senha-atual" autocomplete="current-password"></div>
                <div class="campo"><label for="cf-senha-nova">Senha nova (mínimo 8, com maiúscula e símbolo)</label><input type="password" id="cf-senha-nova" autocomplete="new-password" data-forca></div>
                <div class="btns btns-2"><button type="button" class="btn btn-cinza" id="cf-senha-ok">Trocar senha</button><button type="button" class="btn btn-perigo" id="cf-sair">${ic('sair')}Sair da conta</button></div>
                <p class="dica" style="text-align:center;margin-top:12px;"><a href="../termos-uso.html">Termos de uso</a> · <a href="../politica-privacidade.html">Privacidade</a></p>
            </div>`;
        // cada título + cartão vira um bloco, para o computador distribuir em duas colunas
        (() => { const raiz = $('conteudo'); raiz.classList.add('cfg'); [...raiz.querySelectorAll(':scope > .titulo-secao')].forEach((t) => { const w = document.createElement('section'); w.className = 'cf-sec'; t.before(w); let n = t; while (n && (n === t || !n.classList.contains('titulo-secao'))) { const prox = n.nextElementSibling; w.appendChild(n); n = prox; } }); })();
        const c = $('conteudo'), salvar = (dados, msg) => fb.mudar('arenas/' + st.arenaId, dados).then(() => toast(msg)).catch((e) => toast(erroTxt(e), 'erro'));
        c.querySelector('#cf-copiar').onclick = () => (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('Link copiado')).catch(() => toast('Segure o link acima para copiar'));
        c.querySelector('#cf-share').onclick = compartilharLink;
        c.querySelector('#cf-pedidos').onchange = (e) => salvar({ aceitaPedidos: e.target.checked }, e.target.checked ? 'Pedidos pelo link ligados' : 'Pedidos pelo link desligados');
        c.querySelector('#cf-vitrine').onchange = (e) => salvar({ naVitrine: e.target.checked }, e.target.checked ? 'Sua arena aparece na vitrine' : 'Sua arena saiu da vitrine (o link continua funcionando)');
        c.querySelector('#cf-antec').onchange = (e) => salvar({ diasAntecedencia: Number(e.target.value) }, 'Salvo');
        c.querySelector('#cf-nova-quadra').onclick = () => editarQuadra(null);
        c.querySelectorAll('[data-quadra-ed]').forEach((b) => b.onclick = () => editarQuadra(b.dataset.quadraEd));
        c.querySelector('#cf-salvar-func').onclick = () => {
            const novo = {};
            for (let d = 0; d < 7; d++) novo[d] = { abre: c.querySelector(`[data-abre="${d}"]`).value || '08:00', fecha: c.querySelector(`[data-fecha="${d}"]`).value || '23:00', fechado: !c.querySelector(`[data-aberto="${d}"]`).checked };
            salvar({ funcionamento: novo, duracao: Number(c.querySelector('#cf-duracao').value) }, 'Funcionamento salvo');
        };
        c.querySelector('#cf-salvar-dados').onclick = () => {
            const nome = c.querySelector('#cf-nome').value.trim(), whatsTxt = c.querySelector('#cf-whats').value.trim(), whats = A.normalizarFone(whatsTxt);
            if (nome.length < 3) return toast('Digite o nome da arena', 'erro');
            if (whatsTxt && !whats) return toast('Confira o WhatsApp', 'erro');
            const tipo = c.querySelector('#cf-pixtipo').value, chaveTxt = c.querySelector('#cf-pix').value.trim();
            const chave = tipo && window.Logica ? Logica.normalizarChavePix(tipo, chaveTxt) : '';
            if (tipo && !chave) return toast('A chave Pix não bate com o tipo escolhido', 'erro');
            const locais = lerLocais(); if (locais === false) return toast('Preencha o endereço de cada unidade', 'erro');
            const pix = tipo ? { tipo, chave, nome: c.querySelector('#cf-pixnome').value.trim() } : null, base = 'arenas/' + st.arenaId + '/';
            fb.mudarVarios({ [base + 'nome']: nome, [base + 'cidade']: c.querySelector('#cf-cidade').value.trim(), [base + 'whats']: whats, [base + 'endereco']: c.querySelector('#cf-end').value.trim(), [base + 'locais']: locais, [base + 'pix']: null, ['arenas_privado/' + st.arenaId + '/pix']: pix })
                .then(() => toast('Dados salvos')).catch((e) => toast(erroTxt(e), 'erro'));
        };
        c.querySelector('#cf-senha-ok').onclick = async () => {
            const at = c.querySelector('#cf-senha-atual').value, nv = c.querySelector('#cf-senha-nova').value;
            if (!at) return toast('Digite a senha de agora', 'erro');
            if (!(window.SenhaForca ? window.SenhaForca.ok(nv) : nv.length >= 8)) return toast('A senha nova precisa de 8 caracteres, uma maiúscula e um símbolo', 'erro');
            if (nv === at) return toast('A senha nova precisa ser diferente', 'erro');
            const b = c.querySelector('#cf-senha-ok'); ocupado(b, true);
            try { await fb.trocarSenha(at, nv); c.querySelector('#cf-senha-atual').value = ''; c.querySelector('#cf-senha-nova').value = ''; toast('Senha trocada'); }
            catch (er) { toast(/invalid-credential|wrong-password/.test(er && er.code || '') ? 'A senha de agora não confere' : erroTxt(er), 'erro'); }
            ocupado(b, false);
        };
        c.querySelector('#cf-sair').onclick = () => { if (confirm('Sair da conta neste aparelho?')) fb.sair(); };
        // foto da arena: reduzida no aparelho (16:9, JPEG) e guardada à parte, para a vitrine carregar só quando precisa
        if (a.temFoto) fb.ler('arenas_fotos/' + st.arenaId).then((f) => { const v = $('cf-foto-ver'); if (v && typeof f === 'string') v.style.backgroundImage = `url("${f}")`; }).catch(() => {});
        c.querySelector('#cf-foto-trocar').onclick = () => c.querySelector('#cf-foto-arq').click();
        c.querySelector('#cf-foto-arq').onchange = async (e) => {
            const arq = e.target.files && e.target.files[0]; e.target.value = '';
            if (!arq) return;
            if (!/^image\//.test(arq.type) || arq.size > 20 * 1024 * 1024) return toast('Escolha uma foto de até 20 MB', 'erro');
            const b = c.querySelector('#cf-foto-trocar'); ocupado(b, true);
            try {
                const foto = await reduzirFoto(arq), mini = await reduzirFoto(arq, 480, 270, 80000);
                await fb.mudarVarios({ ['arenas_fotos/' + st.arenaId]: foto, ['arenas_miniaturas/' + st.arenaId]: mini, ['arenas/' + st.arenaId + '/temFoto']: true });
                toast('Foto salva');
            } catch (er) { toast(er && er.message === 'foto' ? 'Não consegui abrir essa foto. Tente outra.' : erroTxt(er), 'erro'); }
            ocupado(b, false);
        };
        const tirar = c.querySelector('#cf-foto-tirar');
        if (tirar) tirar.onclick = () => { if (confirm('Tirar a foto da arena?')) fb.mudarVarios({ ['arenas_fotos/' + st.arenaId]: null, ['arenas_miniaturas/' + st.arenaId]: null, ['arenas/' + st.arenaId + '/temFoto']: null }).then(() => toast('Foto tirada')).catch((er) => toast(erroTxt(er), 'erro')); };
        // logo: quadrado pequeno (256x256), guardado dentro da própria arena para aparecer na vitrine
        c.querySelector('#cf-logo-trocar').onclick = () => c.querySelector('#cf-logo-arq').click();
        c.querySelector('#cf-logo-arq').onchange = async (e) => {
            const arq = e.target.files && e.target.files[0]; e.target.value = '';
            if (!arq) return;
            if (!/^image\//.test(arq.type) || arq.size > 20 * 1024 * 1024) return toast('Escolha uma imagem de até 20 MB', 'erro');
            const b = c.querySelector('#cf-logo-trocar'); ocupado(b, true);
            try { await fb.mudarVarios({ ['arenas/' + st.arenaId + '/logo']: await reduzirFoto(arq, 256, 256, 30000) }); toast('Logo salvo'); }
            catch (er) { toast(er && er.message === 'foto' ? 'Não consegui abrir essa imagem. Tente outra.' : erroTxt(er), 'erro'); }
            ocupado(b, false);
        };
        const tirarLogo = c.querySelector('#cf-logo-tirar');
        if (tirarLogo) tirarLogo.onclick = () => { if (confirm('Tirar o logo?')) fb.mudarVarios({ ['arenas/' + st.arenaId + '/logo']: null }).then(() => toast('Logo tirado')).catch((er) => toast(erroTxt(er), 'erro')); };
        // fotos extras (1 a 4): cada uma é guardada à parte; o contador nGaleria diz quantas existem
        let galN = 0;
        const galArq = c.querySelector('#cf-gal-arq');
        const nG = Number(a.nGaleria) || 0;
        for (let n = 1; n <= nG; n++) fb.ler('arenas_galeria/' + st.arenaId + '/' + n).then((f) => { const b = c.querySelector(`[data-gal="${n}"]`); if (b && typeof f === 'string') b.style.backgroundImage = `url("${f}")`; }).catch(() => {});
        c.querySelectorAll('[data-gal]').forEach((b) => b.onclick = () => {
            galN = Number(b.dataset.gal);
            if (galN <= nG && confirm('Tirar esta foto? (Toque em Cancelar para trocar por outra)')) return tirarGal(galN);
            galArq.click();
        });
        // as fotos extras ficam sempre coladas: ao tirar uma, as seguintes sobem uma posição
        async function tirarGal(n) {
            try {
                const resto = {};
                for (let i = n; i < nG; i++) resto[i] = await fb.ler('arenas_galeria/' + st.arenaId + '/' + (i + 1));
                const varios = { ['arenas/' + st.arenaId + '/nGaleria']: nG - 1 || null };
                for (let i = n; i < nG; i++) varios['arenas_galeria/' + st.arenaId + '/' + i] = resto[i];
                varios['arenas_galeria/' + st.arenaId + '/' + nG] = null;
                await fb.mudarVarios(varios); toast('Foto tirada');
            } catch (er) { toast(erroTxt(er), 'erro'); }
        }
        galArq.onchange = async (e) => {
            const arq = e.target.files && e.target.files[0]; e.target.value = '';
            if (!arq) return;
            if (!/^image\//.test(arq.type) || arq.size > 20 * 1024 * 1024) return toast('Escolha uma foto de até 20 MB', 'erro');
            try {
                const foto = await reduzirFoto(arq), n = Math.min(galN, nG + 1);
                await fb.mudarVarios({ ['arenas_galeria/' + st.arenaId + '/' + n]: foto, ['arenas/' + st.arenaId + '/nGaleria']: Math.max(nG, n) });
                toast('Foto salva');
            } catch (er) { toast(er && er.message === 'foto' ? 'Não consegui abrir essa foto. Tente outra.' : erroTxt(er), 'erro'); }
        };
        // etiquetas livres (até 12): o dono tira e põe as que quiser
        let tags = Object.values(a.tags || {}).filter(Boolean).slice(0, 12);
        const SUG = ['Vestiário', 'Bar', 'Estacionamento', 'Churrasqueira', 'Bola', 'Coletes', 'Iluminação', 'Wi-Fi'];
        const desenharTags = () => {
            c.querySelector('#cf-tags').innerHTML = tags.length ? tags.map((t, i) => `<button type="button" class="chip on" data-tag-x="${i}" aria-label="Tirar ${esc(t)}">${esc(t)} ${ic('x', 'i-sm')}</button>`).join('') : '<span class="dica">Nenhuma etiqueta ainda.</span>';
            c.querySelector('#cf-tags-sug').innerHTML = SUG.filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase())).map((t) => `<button type="button" class="chip" data-tag-s="${esc(t)}">+ ${esc(t)}</button>`).join('');
            c.querySelectorAll('[data-tag-x]').forEach((b) => b.onclick = () => { tags.splice(Number(b.dataset.tagX), 1); desenharTags(); });
            c.querySelectorAll('[data-tag-s]').forEach((b) => b.onclick = () => addTag(b.dataset.tagS));
        };
        const addTag = (t) => {
            t = String(t || '').trim().replace(/\s+/g, ' ').slice(0, 24);
            if (!t) return;
            if (tags.length >= 12) return toast('No máximo 12 etiquetas', 'erro');
            if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
            desenharTags();
        };
        desenharTags();
        c.querySelector('#cf-tag-add').onclick = () => { const i = c.querySelector('#cf-tag-novo'); addTag(i.value); i.value = ''; };
        c.querySelector('#cf-tag-novo').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); c.querySelector('#cf-tag-add').click(); } };
        c.querySelector('#cf-salvar-sobre').onclick = () => {
            const obj = {}; tags.forEach((t, i) => { obj[i] = t; });
            salvar({ sobre: c.querySelector('#cf-sobre').value.trim().slice(0, 300) || null, tags: tags.length ? obj : null }, 'Salvo');
        };
        c.querySelectorAll('[data-pag]').forEach((b) => b.onclick = () => b.classList.toggle('on'));
        c.querySelector('#cf-salvar-pag').onclick = () => {
            const pg = {}; c.querySelectorAll('[data-pag].on').forEach((b) => { pg[b.dataset.pag] = true; });
            salvar({ pagamento: Object.keys(pg).length ? pg : null }, 'Formas de pagamento salvas');
        };
        // outras unidades (até 4): nome + endereço
        let locais = Object.values(a.locais || {}).slice(0, 4);
        const desenharLocais = () => {
            c.querySelector('#cf-locais').innerHTML = locais.map((l, i) => `<div class="card loc-ed"><div class="linha-2"><div class="campo"><label>Nome da unidade</label><input data-loc-nome="${i}" maxlength="40" value="${esc(l.nome || '')}" placeholder="Ex.: Unidade 2"></div><div class="campo"><label>Endereço</label><input data-loc-end="${i}" maxlength="120" value="${esc(l.endereco || '')}" placeholder="Rua, número, bairro"></div></div><button type="button" class="link-btn" data-loc-x="${i}">Tirar esta unidade</button></div>`).join('');
            c.querySelectorAll('[data-loc-x]').forEach((b) => b.onclick = () => { locais = lerLocais(true); locais.splice(Number(b.dataset.locX), 1); desenharLocais(); });
        };
        function lerLocais(manter) {
            const r = locais.map((l, i) => ({ nome: (c.querySelector(`[data-loc-nome="${i}"]`) || { value: l.nome || '' }).value.trim(), endereco: (c.querySelector(`[data-loc-end="${i}"]`) || { value: l.endereco || '' }).value.trim() }));
            if (manter) return r;
            if (r.some((l) => l.endereco.length < 3)) return false;
            return r.length ? Object.assign({}, r.map((l) => (l.nome ? l : { endereco: l.endereco }))) : null;
        }
        desenharLocais();
        c.querySelector('#cf-loc-add').onclick = () => { if (locais.length >= 4) return toast('No máximo 4 outras unidades', 'erro'); locais = lerLocais(true); locais.push({ nome: '', endereco: '' }); desenharLocais(); };
    }
    // recorta no meio em 16:9 e reduz para no máximo 1280x720 (fica entre 60 e 250 KB)
    function reduzirFoto(arq, W = 1280, H = 720, maximo = 340000) {
        return new Promise((pronto, falhou) => {
            const url = URL.createObjectURL(arq), img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const alvo = W / H, r = img.width / img.height;
                let sw = img.width, sh = img.height, sx = 0, sy = 0;
                if (r > alvo) { sw = img.height * alvo; sx = (img.width - sw) / 2; } else { sh = img.width / alvo; sy = (img.height - sh) / 2; }
                const fator = Math.min(1, W / sw), cv = document.createElement('canvas');
                cv.width = Math.round(sw * fator); cv.height = Math.round(sh * fator);
                cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
                let q = 0.78, out = cv.toDataURL('image/jpeg', q);
                while (out.length > maximo && q > 0.3) { q -= 0.1; out = cv.toDataURL('image/jpeg', q); }
                out.length > maximo ? falhou(new Error('foto')) : pronto(out);
            };
            img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('foto')); };
            img.src = url;
        });
    }
    function editarQuadra(id) {
        const q = id ? (st.arena.quadras || {})[id] : { nome: 'Quadra ' + (Object.keys(st.arena.quadras || {}).length + 1), tipo: 'Society', preco: 0, ativa: true };
        abrirSheet(id ? 'Editar quadra' : 'Nova quadra', `
            <div class="linha-2">
                <div class="campo"><label for="qd-nome">Nome</label><input id="qd-nome" maxlength="40" value="${esc(q.nome)}"></div>
                <div class="campo"><label for="qd-tipo">Tipo</label><select id="qd-tipo">${TIPOS.map((t) => `<option ${q.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
            </div>
            <div class="campo"><label for="qd-preco">Preço da hora (R$)</label><input id="qd-preco" inputmode="decimal" value="${q.preco ? virgula(q.preco) : ''}"></div>
            <div class="linha-2">
                <div class="campo"><label for="qd-noite">Preço à noite (opcional)</label><input id="qd-noite" inputmode="decimal" value="${q.precoNoite ? virgula(q.precoNoite) : ''}"></div>
                <div class="campo"><label for="qd-hnoite">Noite começa às</label><input id="qd-hnoite" type="time" value="${esc(q.horaNoite || '18:00')}"></div>
            </div>
            <div class="campo"><label for="qd-fds">Preço no sábado e domingo (opcional)</label><input id="qd-fds" inputmode="decimal" value="${q.precoFds ? virgula(q.precoFds) : ''}"></div>
            <div class="linha-troca" style="margin-top:8px;"><div class="txt"><b>Quadra ativa</b><small>Desativada some da agenda e do link</small></div><label class="troca"><input type="checkbox" id="qd-ativa" ${q.ativa !== false ? 'checked' : ''}><span></span></label></div>
            <div class="btns"><button type="button" class="btn btn-verde" id="qd-ok">Salvar quadra</button></div>`, (p) => {
            p.querySelector('#qd-ok').onclick = () => {
                const preco = num(p.querySelector('#qd-preco').value);
                if (!(preco > 0)) return toast('Digite o preço da hora', 'erro');
                const dados = { nome: p.querySelector('#qd-nome').value.trim() || 'Quadra', tipo: p.querySelector('#qd-tipo').value, preco,
                    precoNoite: num(p.querySelector('#qd-noite').value) || null, horaNoite: p.querySelector('#qd-hnoite').value || '18:00',
                    precoFds: num(p.querySelector('#qd-fds').value) || null, ativa: p.querySelector('#qd-ativa').checked };
                const qid = id || 'q' + A.idNovo().slice(-6);
                fb.gravar('arenas/' + st.arenaId + '/quadras/' + qid, dados).then(() => { fecharSheet(); toast('Quadra salva'); }).catch((e) => toast(erroTxt(e), 'erro'));
            };
        });
    }

    // =================================================================== início
    function iniciar() {
        fb = window.fb;
        ligarLogin(); ligarCriar();
        fb.aoMudarLogin(async (user) => {
            pararTudo();
            st.user = user; st.arena = null; st.arenaId = null;
            if (!user) return mostrar('tela-login');
            mostrar('carregando');
            try {
                const minhas = await fb.ler('arenas_de/' + user.uid);
                const id = minhas && Object.keys(minhas)[0];
                if (id) abrirArena(id); else mostrar('tela-criar');
            } catch (e) { mostrar('tela-criar'); }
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
