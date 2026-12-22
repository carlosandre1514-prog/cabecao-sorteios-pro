// =====================================================================
// agenda.js — regras do Cabeção Arenas (sem tela, sem Firebase): horários, preços, mensalistas,
// montagem do dia, financeiro e mensagens de WhatsApp. Testes: node tests/arenas.test.js
//
// Formatos (Firebase):
//   arenas/<id>              { dono, nome, cidade, endereco, whats, pix:{chave,nome}, duracao (min),
//                              funcionamento: { 0..6: { abre:'08:00', fecha:'23:00', fechado } },
//                              quadras: { <qid>: { nome, tipo, preco, precoNoite, horaNoite, precoFds, ativa } },
//                              aceitaPedidos, diasAntecedencia }
//   arenas_reservas/<id>/<AAAA-MM-DD>/<qid_HHMM>  { quadra, hora, nome, fone, valor, status, origem, fixa? }
//        status: 'confirmada' | 'paga' | 'bloqueio'
//   arenas_fixas/<id>/<fid>  mensalista: { quadra, dia (0=dom..6=sáb), hora, nome, fone, valor, inicio, fim?, excecoes:{data:true},
//                             freq? (semanal|quinzenal|mensal|mensal-dia), semana? (1..4 | -1), diaMes? (1..31) }
//   arenas_ocupacao/<id>/<data>/<chave> = 1   (público: só "ocupado", sem nomes)
//   arenas_fixas_pub/<id>/<fid> { quadra, dia, hora, inicio, fim?, excecoes, freq?, semana?, diaMes? }   (público, sem nomes)
//   arenas_pedidos/<id>/<pid> { data, quadra, hora, nome, fone, obs?, em }      (o cliente pede pelo link)
// =====================================================================
(function (raiz, fabrica) {
    if (typeof module === 'object' && module.exports) module.exports = fabrica();
    else raiz.Agenda = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
    const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    const STATUS = { confirmada: 'Confirmada', paga: 'Paga', bloqueio: 'Bloqueado' };

    // ---------- horas e datas ----------
    function minutos(h) {
        const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || ''));
        return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
    }
    function hhmm(min) {
        min = ((Math.round(min) % 1440) + 1440) % 1440;
        return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
    }
    // dia da semana de uma data AAAA-MM-DD (0 = domingo), sem depender do fuso do aparelho
    function diaSemana(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); }
    function somarDias(iso, n) {
        const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    }
    // data de hoje e minuto do dia no horário do aparelho (o dono e o cliente estão no Brasil)
    function agoraLocal(agora) {
        const d = new Date(agora == null ? Date.now() : agora);
        const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        return { data: iso, minuto: d.getHours() * 60 + d.getMinutes() };
    }
    function dataBR(iso, longo) {
        const [a, m, d] = String(iso).split('-');
        return (longo ? DIAS_LONGOS : DIAS)[diaSemana(iso)] + ', ' + d + '/' + m + (longo ? '/' + a : '');
    }

    // ---------- funcionamento ----------
    const FUNCIONAMENTO_PADRAO = () => {
        const f = {};
        for (let d = 0; d < 7; d++) f[d] = { abre: d === 0 ? '08:00' : '08:00', fecha: '23:00', fechado: false };
        return f;
    };
    // horários de início no dia (fecha à meia-noite = '00:00'; passou da meia-noite também vale, ex.: 18:00–02:00)
    function horariosDoDia(func, duracao) {
        duracao = Number(duracao) || 60;
        if (!func || func.fechado) return [];
        const ini = minutos(func.abre), fimBase = minutos(func.fecha);
        if (isNaN(ini) || isNaN(fimBase)) return [];
        const fim = fimBase <= ini ? fimBase + 1440 : fimBase;
        const lista = [];
        for (let t = ini; t + duracao <= fim; t += duracao) lista.push(hhmm(t));
        return lista;
    }
    // minuto do horário dentro do "dia da arena": o que vem depois da meia-noite (ex.: 01:00 numa arena
    // que abre 18:00) conta como 24h+, para não aparecer como "já passou" durante o dia
    function minutoNoDia(hora, func) {
        const m = minutos(hora), ini = minutos(func && func.abre);
        return !isNaN(ini) && m < ini ? m + 1440 : m;
    }
    function chaveSlot(quadraId, hora) { return String(quadraId) + '_' + String(hora).replace(':', ''); }

    // ---------- preço ----------
    // fim de semana (sáb/dom) com preço próprio > noite (a partir de horaNoite) > preço normal
    function precoHorario(quadra, hora, dia) {
        quadra = quadra || {};
        const base = Number(quadra.preco) || 0;
        if ((dia === 0 || dia === 6) && Number(quadra.precoFds) > 0) return Number(quadra.precoFds);
        const noite = minutos(quadra.horaNoite || '18:00');
        if (Number(quadra.precoNoite) > 0 && minutos(hora) >= noite) return Number(quadra.precoNoite);
        return base;
    }

    // ---------- mensalistas ----------
    // Como o horário fixo se repete (freq):
    //   semanal     toda semana no dia "dia" (padrão, como sempre foi)
    //   quinzenal   "dia" sim, "dia" não, contando a partir do início
    //   mensal      uma vez por mês: a "semana"ª (1 a 4, ou -1 = última) "dia" do mês. Ex.: 1ª sexta
    //   mensal-dia  todo mês no dia "diaMes" (se o mês for mais curto, cai no último dia)
    const FREQS = { semanal: 'Toda semana', quinzenal: 'A cada 15 dias', mensal: 'Uma vez por mês (ex.: 1ª sexta)', 'mensal-dia': 'Todo mês no mesmo dia (ex.: dia 15)' };
    const ORDINAIS = { 1: '1ª', 2: '2ª', 3: '3ª', 4: '4ª', '-1': 'última' };
    const diasNoMes = (iso) => { const [a, m] = iso.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
    const semanaDoMes = (iso) => Math.ceil(Number(iso.slice(8)) / 7);
    const ehUltimaDoMes = (iso) => Number(iso.slice(8)) + 7 > diasNoMes(iso);
    const entreDias = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 864e5);
    function bateRepeticao(f, iso) {
        const freq = f.freq || 'semanal';
        if (freq === 'mensal-dia') {
            const alvo = Math.min(Number(f.diaMes) || 1, diasNoMes(iso));
            return Number(iso.slice(8)) === alvo;
        }
        if (Number(f.dia) !== diaSemana(iso)) return false;
        if (freq === 'quinzenal') {
            let base = f.inicio || iso;
            while (diaSemana(base) !== Number(f.dia)) base = somarDias(base, 1);
            const d = entreDias(base, iso);
            return d >= 0 && (d / 7) % 2 === 0;
        }
        if (freq === 'mensal') return Number(f.semana) === -1 ? ehUltimaDoMes(iso) : semanaDoMes(iso) === Number(f.semana);
        return true;
    }
    function fixaValeNoDia(fixa, iso) {
        if (!fixa) return false;
        if (fixa.inicio && iso < fixa.inicio) return false;
        if (fixa.fim && iso > fixa.fim) return false;
        if (!bateRepeticao(fixa, iso)) return false;
        return !(fixa.excecoes && fixa.excecoes[iso]);
    }
    // "Toda quarta", "Quarta sim, quarta não", "Toda 1ª sexta do mês", "Todo dia 15"
    function descreverFixa(f) {
        const freq = (f && f.freq) || 'semanal', d = DIAS_LONGOS[Number(f && f.dia)] || '';
        if (freq === 'mensal-dia') return 'Todo dia ' + (Number(f.diaMes) || 1) + ' do mês';
        if (freq === 'quinzenal') return d.charAt(0).toUpperCase() + d.slice(1) + ' sim, ' + d + ' não';
        if (freq === 'mensal') return (Number(f.semana) === -1 ? 'Toda última ' : 'Toda ' + (ORDINAIS[f.semana] || '1ª') + ' ') + d + ' do mês';
        return (Number(f && f.dia) === 0 || Number(f && f.dia) === 6 ? 'Todo ' : 'Toda ') + d;
    }
    // quantas vezes por mês, em média (para a estimativa do caixa)
    const vezesPorMes = (f) => ({ quinzenal: 2.17, mensal: 1, 'mensal-dia': 1 }[(f && f.freq)] || 4.33);
    // próximas datas em que o horário fixo cai, a partir de "de"
    function proximasDatas(f, de, n = 4, limite = 400) {
        const lista = [];
        for (let i = 0, d = de; i < limite && lista.length < n; i++, d = somarDias(d, 1)) if (fixaValeNoDia(f, d)) lista.push(d);
        return lista;
    }
    // dois horários fixos se chocam? (mesma quadra e hora, e algum dia em comum nos próximos meses)
    function fixasConflitam(a, b, de) {
        if (!a || !b || a.quadra !== b.quadra || a.hora !== b.hora) return false;
        const ini = [de, a.inicio, b.inicio].filter(Boolean).sort().pop();
        return proximasDatas(a, ini, 60, 800).some((d) => fixaValeNoDia(b, d));
    }

    function quadrasAtivas(arena) {
        return Object.entries((arena && arena.quadras) || {})
            .filter(([, q]) => q && q.ativa !== false)
            .map(([id, q]) => ({ id, ...q }))
            .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { numeric: true }));
    }

    // ---------- o dia na visão do dono ----------
    // estado: livre | reservada | fixa | bloqueio | passado (livre que já passou)
    function montarDia({ arena, data, reservas, fixas, agora }) {
        const dia = diaSemana(data);
        const func = ((arena && arena.funcionamento) || {})[dia];
        const horas = horariosDoDia(func, arena && arena.duracao);
        const hoje = agoraLocal(agora);
        reservas = reservas || {};
        const fixasDoDia = Object.entries(fixas || {}).filter(([, f]) => fixaValeNoDia(f, data));
        return quadrasAtivas(arena).map(q => ({
            quadraId: q.id, quadraNome: q.nome, tipo: q.tipo || '',
            slots: horas.map(hora => {
                const chave = chaveSlot(q.id, hora);
                const preco = precoHorario(q, hora, dia);
                const passou = data < hoje.data || (data === hoje.data && minutoNoDia(hora, func) <= hoje.minuto);
                const r = reservas[chave];
                if (r) return { hora, chave, preco, passou, estado: r.status === 'bloqueio' ? 'bloqueio' : 'reservada', reserva: r, fixaId: r.fixa || null };
                const fx = fixasDoDia.find(([, f]) => f.quadra === q.id && f.hora === hora);
                if (fx) return { hora, chave, preco, passou, estado: 'fixa', fixaId: fx[0], fixa: fx[1] };
                return { hora, chave, preco, passou, estado: passou ? 'passado' : 'livre' };
            })
        }));
    }

    // ---------- o dia na página pública (sem nomes: só ocupado ou livre) ----------
    function livresPublico({ arena, data, ocupacao, fixasPub, agora }) {
        return montarDia({ arena, data, reservas: Object.fromEntries(Object.keys(ocupacao || {}).map(k => [k, { status: 'confirmada' }])), fixas: fixasPub, agora })
            .map(q => ({ ...q, slots: q.slots.map(s => ({ hora: s.hora, chave: s.chave, preco: s.preco, livre: s.estado === 'livre', passou: !!s.passou })) }));
    }

    // ---------- financeiro ----------
    // soma reservas (avulsas e de mensalistas) entre duas datas; bloqueio não conta
    function resumoFinanceiro({ arena, reservasPorData, fixas, de, ate }) {
        const r = { previsto: 0, recebido: 0, aReceber: 0, reservas: 0, porQuadra: {} };
        const somar = (qid, valor, paga) => {
            valor = Number(valor) || 0;
            r.previsto += valor; r.reservas++;
            if (paga) r.recebido += valor; else r.aReceber += valor;
            const pq = r.porQuadra[qid] = r.porQuadra[qid] || { previsto: 0, recebido: 0, reservas: 0 };
            pq.previsto += valor; pq.reservas++; if (paga) pq.recebido += valor;
        };
        for (let d = de; d <= ate; d = somarDias(d, 1)) {
            const doDia = (reservasPorData && reservasPorData[d]) || {};
            Object.values(doDia).forEach(res => { if (res && res.status !== 'bloqueio') somar(res.quadra, res.valor, res.status === 'paga'); });
            Object.entries(fixas || {}).forEach(([fid, f]) => {
                if (!fixaValeNoDia(f, d)) return;
                const ch = chaveSlot(f.quadra, f.hora);
                if (doDia[ch]) return;   // já virou reserva do dia (paga, por exemplo)
                somar(f.quadra, f.valor, false);
            });
        }
        ['previsto', 'recebido', 'aReceber'].forEach(k => { r[k] = Math.round(r[k] * 100) / 100; });
        void arena;
        return r;
    }

    // quem ainda não pagou no período (avulsas confirmadas e mensalistas do dia), mais antigos primeiro
    function pendentesPagamento({ reservasPorData, fixas, de, ate }) {
        const lista = [];
        for (let d = de; d <= ate; d = somarDias(d, 1)) {
            const doDia = (reservasPorData && reservasPorData[d]) || {};
            Object.entries(doDia).forEach(([chave, r]) => {
                if (r && r.status === 'confirmada') lista.push({ data: d, chave, quadra: r.quadra, hora: r.hora, nome: r.nome, fone: r.fone, valor: Number(r.valor) || 0, fixaId: r.fixa || null });
            });
            Object.entries(fixas || {}).forEach(([fid, f]) => {
                if (!fixaValeNoDia(f, d) || doDia[chaveSlot(f.quadra, f.hora)]) return;
                lista.push({ data: d, chave: chaveSlot(f.quadra, f.hora), quadra: f.quadra, hora: f.hora, nome: f.nome, fone: f.fone, valor: Number(f.valor) || 0, fixaId: fid });
            });
        }
        return lista.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    }

    // ---------- pedidos pelo link ----------
    function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }
    // WhatsApp brasileiro: 10 ou 11 dígitos (com DDD); aceita com 55 na frente
    function normalizarFone(s) {
        let d = soDigitos(s);
        if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
        return d.length === 10 || d.length === 11 ? d : '';
    }
    // 88991234567 -> (88) 99123-4567 (para mostrar; guardar continua só com números)
    function formatarFone(s) {
        const d = normalizarFone(s);
        if (!d) return String(s || '');
        return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    }
    function validarPedido(p, arena, agora) {
        p = p || {};
        const nome = String(p.nome || '').trim();
        if (nome.length < 2 || nome.length > 60) return 'Digite seu nome.';
        if (!normalizarFone(p.fone)) return 'Digite seu WhatsApp com DDD.';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.data || ''))) return 'Escolha o dia.';
        const hoje = agoraLocal(agora).data;
        const maxDias = Number(arena && arena.diasAntecedencia) || 30;
        if (p.data < hoje || p.data > somarDias(hoje, maxDias)) return 'Esse dia não está aberto para reservas.';
        const q = (arena && arena.quadras || {})[p.quadra];
        if (!q || q.ativa === false) return 'Escolha a quadra.';
        const horas = horariosDoDia(((arena && arena.funcionamento) || {})[diaSemana(p.data)], arena && arena.duracao);
        if (!horas.includes(p.hora)) return 'Escolha um horário.';
        const func = ((arena && arena.funcionamento) || {})[diaSemana(p.data)];
        if (p.data === hoje && minutoNoDia(p.hora, func) <= agoraLocal(agora).minuto) return 'Esse horário já passou.';
        return null;
    }

    // ---------- textos ----------
    function reais(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
    function linkWhats(fone, texto) {
        const f = normalizarFone(fone);
        return 'https://wa.me/' + (f ? '55' + f : '') + '?text=' + encodeURIComponent(texto || '');
    }
    function nomeQuadra(arena, qid) { const q = (arena && arena.quadras || {})[qid]; return q ? q.nome : 'quadra'; }
    // o cliente avisa a arena depois de pedir pelo link
    function textoPedidoCliente(arena, p) {
        return `Olá! Pedi uma reserva pelo link do ${arena.nome}:\n` +
            `Data: ${dataBR(p.data, true)} às ${p.hora}\nQuadra: ${nomeQuadra(arena, p.quadra)}\nNome: ${p.nome}` +
            (p.valor ? `\nValor: ${reais(p.valor)}` : '') + `\nPode confirmar?`;
    }
    // Pagamento: sempre direto entre a arena e o cliente (o Cabeção não cobra, não recebe e não guarda dinheiro).
    // pagamento.nahora = paga na arena; pagamento.antes = a arena manda a chave Pix DELA no WhatsApp ao confirmar.
    function comoPaga(arena) {
        const p = (arena && arena.pagamento) || {};
        if (p.antes && p.nahora) return 'Você paga na hora ou pelo Pix que a arena manda no WhatsApp.';
        if (p.antes) return 'A arena confirma e manda o Pix dela pelo WhatsApp.';
        if (p.nahora) return 'Você paga na hora, direto na arena.';
        return 'O pagamento é combinado direto com a arena.';
    }
    function textoPagamento(arena) {
        const p = arena.pagamento || {}, x = arena.pix || {}, chave = x.chave ? `${x.chave}${x.nome ? ' (' + x.nome + ')' : ''}` : '';
        if (p.antes && !p.nahora && chave) return `\nPara garantir o horário, mande o Pix para a arena: ${chave}\nDepois envie o comprovante por aqui.`;
        if (p.nahora && !p.antes) return '\nPagamento: na hora, direto na arena.';
        if (p.nahora && chave) return `\nPagamento: na hora ou por Pix: ${chave}`;
        return chave ? `\nPix: ${chave}` : '';
    }
    // a arena confirma para o cliente
    function textoConfirmacao(arena, r, data) {
        let t = `Olá, ${String(r.nome || '').split(' ')[0]}! Sua reserva no ${arena.nome} está *confirmada*.\n` +
            `Data: ${dataBR(data, true)} às ${r.hora}\nQuadra: ${nomeQuadra(arena, r.quadra)}`;
        if (r.valor) t += `\nValor: ${reais(r.valor)}${r.status === 'paga' ? ' (pago, obrigado!)' : ''}`;
        if (r.status !== 'paga') t += textoPagamento(arena);
        if (arena.endereco) t += `\nLocal: ${arena.endereco}`;
        return t + '\nBom jogo!';
    }
    function textoLembrete(arena, r, data) {
        return `Fala, ${String(r.nome || '').split(' ')[0]}! Lembrete da sua reserva no ${arena.nome}: ${dataBR(data, true)} às ${r.hora} (${nomeQuadra(arena, r.quadra)}). Até lá!`;
    }
    function textoRecusa(arena, p) {
        return `Olá, ${String(p.nome || '').split(' ')[0]}! Infelizmente o horário de ${dataBR(p.data, true)} às ${p.hora} no ${arena.nome} não está disponível. Quer tentar outro horário?`;
    }

    // ---------- vitrine (lista pública de arenas) ----------
    // o que aparece na lista: só dados públicos; null = a arena não aparece
    function resumoVitrine(arena) {
        if (!arena || arena.naVitrine === false || arena.aceitaPedidos === false) return null;
        const qs = quadrasAtivas(arena);
        if (!qs.length) return null;
        const precos = [];
        qs.forEach((q) => [q.preco, q.precoNoite, q.precoFds].forEach((v) => { if (Number(v) > 0) precos.push(Number(v)); }));
        const v = {
            nome: String(arena.nome || '').slice(0, 60), cidade: String(arena.cidade || '').slice(0, 60),
            endereco: String(arena.endereco || '').slice(0, 120),
            tipos: [...new Set(qs.map((q) => q.tipo).filter(Boolean))].sort(),
            quadras: qs.length, precoMin: precos.length ? Math.min(...precos) : 0
        };
        if (arena.logo) v.logo = arena.logo;
        if (arena.temFoto === true) v.foto = true;
        return v;
    }
    // busca da vitrine: nome, cidade ou endereço, sem acento e sem diferença de maiúsculas
    function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
    // "Morada Nova/CE" -> "Morada Nova" (a cidade sem a UF, para o filtro)
    function cidadeBase(c) { return String(c || '').split(/[\/,-]/)[0].replace(/\s+/g, ' ').trim(); }
    function filtrarVitrine(lista, busca, tipo, cidade) {
        const b = semAcento(busca).trim(), cid = semAcento(cidade).trim();
        return lista.filter((a) => (!b || semAcento([a.nome, a.cidade, a.endereco].join(' ')).includes(b)) && (!tipo || (a.tipos || []).includes(tipo))
                && (!cid || semAcento(cidadeBase(a.cidade)) === cid))
            .sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt-BR'));
    }
    // cidades que têm arena, com quantas arenas cada (sem repetir por acento ou maiúscula)
    function cidadesVitrine(lista) {
        const m = new Map();
        (lista || []).forEach((a) => {
            const nome = cidadeBase(a.cidade); if (!nome) return;
            const k = semAcento(nome);
            if (!m.has(k)) m.set(k, { nome, qtd: 0 });
            m.get(k).qtd++;
        });
        return [...m.values()].sort((x, y) => y.qtd - x.qtd || x.nome.localeCompare(y.nome, 'pt-BR'));
    }
    // horários de hoje que ainda não passaram: quantos estão livres e quantos existem
    function livresHoje({ arena, ocupacao, fixasPub, agora }) {
        const data = agoraLocal(agora).data;
        const reservas = Object.fromEntries(Object.keys(ocupacao || {}).map((k) => [k, { status: 'confirmada' }]));
        let livres = 0, total = 0;
        montarDia({ arena, data, reservas, fixas: fixasPub, agora }).forEach((q) => q.slots.forEach((s) => {
            if (s.passou) return;
            total++; if (s.estado === 'livre') livres++;
        }));
        return { livres, total };
    }

    // horas livres de um dia, juntando todas as quadras: [{ hora, quadra, preco }] (uma por hora, a mais barata)
    function horasLivres({ arena, data, ocupacao, fixasPub, agora }) {
        const porHora = new Map();
        livresPublico({ arena, data, ocupacao, fixasPub, agora }).forEach(q => q.slots.forEach(s => {
            if (!s.livre || s.passou) return;
            const antes = porHora.get(s.hora);
            if (!antes || s.preco < antes.preco) porHora.set(s.hora, { hora: s.hora, quadra: q.quadraId, preco: s.preco });
        }));
        const func = ((arena || {}).funcionamento || {})[diaSemana(data)];
        return [...porHora.values()].sort((a, b) => minutoNoDia(a.hora, func) - minutoNoDia(b.hora, func));
    }

    function idNovo() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

    return {
        DIAS, DIAS_LONGOS, STATUS, minutos, hhmm, diaSemana, somarDias, agoraLocal, dataBR,
        FUNCIONAMENTO_PADRAO, horariosDoDia, minutoNoDia, chaveSlot, precoHorario, fixaValeNoDia, quadrasAtivas,
        FREQS, ORDINAIS, descreverFixa, vezesPorMes, proximasDatas, fixasConflitam, semanaDoMes, ehUltimaDoMes,
        montarDia, livresPublico, resumoFinanceiro, pendentesPagamento, normalizarFone, validarPedido, comoPaga,
        formatarFone, resumoVitrine, filtrarVitrine, cidadeBase, cidadesVitrine, livresHoje, horasLivres, reais, linkWhats, textoPedidoCliente, textoConfirmacao, textoLembrete, textoRecusa, idNovo
    };
});
