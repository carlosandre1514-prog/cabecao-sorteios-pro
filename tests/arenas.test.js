// Testes do Cabeção Arenas (arenas/js/agenda.js). Rode com: node tests/arenas.test.js
const assert = require('assert');
const A = require('../arenas/js/agenda.js');

let ok = 0;
const t = (nome, fn) => { fn(); ok++; console.log('✅ ' + nome); };

// relógio fixo: quinta-feira, 17/12/2026, 15:30 (horário do aparelho)
const AGORA = new Date(2026, 11, 17, 15, 30).getTime();

const arena = {
    nome: 'Arena do Zé', whats: '88999990000', endereco: 'Rua A, 10 - Morada Nova/CE', duracao: 60,
    pix: { chave: '88999990000', nome: 'Zé' },
    funcionamento: Object.assign(A.FUNCIONAMENTO_PADRAO(), { 1: { abre: '17:00', fecha: '00:00' }, 0: { fechado: true, abre: '08:00', fecha: '12:00' } }),
    quadras: {
        q1: { nome: 'Quadra 1', tipo: 'society', preco: 100, precoNoite: 140, horaNoite: '18:00', precoFds: 160 },
        q2: { nome: 'Quadra 2', tipo: 'futsal', preco: 80 },
        q3: { nome: 'Quadra velha', preco: 50, ativa: false }
    },
    aceitaPedidos: true, diasAntecedencia: 14
};

t('datas: dia da semana, somar dias e data em português', () => {
    assert.strictEqual(A.diaSemana('2026-12-17'), 4);          // quinta
    assert.strictEqual(A.diaSemana('2026-12-20'), 0);          // domingo
    assert.strictEqual(A.somarDias('2026-12-31', 1), '2027-01-01');
    assert.strictEqual(A.somarDias('2027-03-01', -1), '2027-02-28');
    assert.strictEqual(A.dataBR('2026-12-17'), 'qui, 17/12');
    assert.strictEqual(A.dataBR('2026-12-17', true), 'quinta, 17/12/2026');
    assert.deepStrictEqual(A.agoraLocal(AGORA), { data: '2026-12-17', minuto: 15 * 60 + 30 });
});

t('horários: abre/fecha, até meia-noite, depois da meia-noite e fechado', () => {
    assert.deepStrictEqual(A.horariosDoDia({ abre: '08:00', fecha: '11:00' }, 60), ['08:00', '09:00', '10:00']);
    assert.deepStrictEqual(A.horariosDoDia({ abre: '21:00', fecha: '00:00' }, 60), ['21:00', '22:00', '23:00']);
    assert.deepStrictEqual(A.horariosDoDia({ abre: '22:00', fecha: '02:00' }, 60), ['22:00', '23:00', '00:00', '01:00']);
    assert.deepStrictEqual(A.horariosDoDia({ abre: '18:00', fecha: '21:00' }, 90), ['18:00', '19:30']);
    assert.deepStrictEqual(A.horariosDoDia({ fechado: true, abre: '08:00', fecha: '22:00' }, 60), []);
    assert.deepStrictEqual(A.horariosDoDia(null, 60), []);
});

t('depois da meia-noite: a madrugada da arena não conta como "já passou" à tarde', () => {
    const noturna = { ...arena, funcionamento: { 4: { abre: '18:00', fecha: '02:00' } } };
    const q = Object.fromEntries(A.montarDia({ arena: noturna, data: '2026-12-17', reservas: {}, fixas: {}, agora: AGORA })[0].slots.map(s => [s.hora, s]));
    assert.strictEqual(q['01:00'].estado, 'livre');
    assert.strictEqual(A.minutoNoDia('01:00', { abre: '18:00' }), 25 * 60);
});

t('preço: normal, noite e fim de semana', () => {
    const q = arena.quadras.q1;
    assert.strictEqual(A.precoHorario(q, '17:00', 4), 100);
    assert.strictEqual(A.precoHorario(q, '18:00', 4), 140);
    assert.strictEqual(A.precoHorario(q, '09:00', 6), 160);     // sábado
    assert.strictEqual(A.precoHorario(arena.quadras.q2, '21:00', 6), 80);   // sem preço de noite/fds
});

t('mensalista: só no dia da semana, dentro do período e fora das exceções', () => {
    const f = { quadra: 'q1', dia: 4, hora: '20:00', inicio: '2026-12-01', fim: '2027-01-31', excecoes: { '2026-12-24': true } };
    assert.ok(A.fixaValeNoDia(f, '2026-12-17'));
    assert.ok(!A.fixaValeNoDia(f, '2026-12-18'));               // sexta
    assert.ok(!A.fixaValeNoDia(f, '2026-12-24'));               // exceção (folga de Natal)
    assert.ok(!A.fixaValeNoDia(f, '2026-11-26'));               // antes de começar
    assert.ok(!A.fixaValeNoDia(f, '2027-02-04'));               // depois de acabar
});

t('dia do dono: reservas, mensalistas, bloqueio, passado e quadras inativas', () => {
    const reservas = {
        q1_1900: { quadra: 'q1', hora: '19:00', nome: 'Carlos', fone: '88911112222', valor: 140, status: 'paga' },
        q2_2200: { quadra: 'q2', hora: '22:00', status: 'bloqueio', nome: 'Manutenção' }
    };
    const fixas = { f1: { quadra: 'q1', dia: 4, hora: '20:00', nome: 'Pelada do Zé', valor: 140, inicio: '2026-12-01' } };
    const dia = A.montarDia({ arena, data: '2026-12-17', reservas, fixas, agora: AGORA });
    assert.deepStrictEqual(dia.map(q => q.quadraNome), ['Quadra 1', 'Quadra 2']);   // a inativa não aparece
    const q1 = Object.fromEntries(dia[0].slots.map(s => [s.hora, s]));
    assert.strictEqual(q1['08:00'].estado, 'passado');
    assert.strictEqual(q1['16:00'].estado, 'livre');
    assert.strictEqual(q1['19:00'].estado, 'reservada');
    assert.strictEqual(q1['19:00'].reserva.nome, 'Carlos');
    assert.strictEqual(q1['20:00'].estado, 'fixa');
    assert.strictEqual(q1['20:00'].fixaId, 'f1');
    assert.strictEqual(q1['20:00'].preco, 140);
    const q2 = Object.fromEntries(dia[1].slots.map(s => [s.hora, s]));
    assert.strictEqual(q2['22:00'].estado, 'bloqueio');
    // domingo fechado: nenhum horário
    assert.ok(A.montarDia({ arena, data: '2026-12-20', reservas: {}, fixas: {}, agora: AGORA }).every(q => q.slots.length === 0));
});

t('página pública: só livre/ocupado, sem nomes', () => {
    const ocupacao = { q1_1900: 1 };
    const fixasPub = { f1: { quadra: 'q1', dia: 4, hora: '20:00', inicio: '2026-12-01' } };
    const dia = A.livresPublico({ arena, data: '2026-12-17', ocupacao, fixasPub, agora: AGORA });
    const q1 = Object.fromEntries(dia[0].slots.map(s => [s.hora, s]));
    assert.strictEqual(q1['19:00'].livre, false);
    assert.strictEqual(q1['20:00'].livre, false);
    assert.strictEqual(q1['21:00'].livre, true);
    assert.strictEqual(q1['15:00'].livre, false);               // já passou
    assert.ok(!/Pelada|Carlos|fone/.test(JSON.stringify(dia)), 'sem nomes nem telefones de clientes');
    assert.ok(!('reserva' in q1['19:00']) && !('fixa' in q1['20:00']));
});

t('financeiro: recebido, a receber, mensalistas e bloqueio fora da conta', () => {
    const reservasPorData = {
        '2026-12-17': {
            q1_1900: { quadra: 'q1', valor: 140, status: 'paga' },
            q1_2000: { quadra: 'q1', valor: 140, status: 'paga', fixa: 'f1' },   // mensalista que já pagou o dia
            q2_2200: { quadra: 'q2', status: 'bloqueio' }
        },
        '2026-12-18': { q2_1800: { quadra: 'q2', valor: 80, status: 'confirmada' } }
    };
    const fixas = { f1: { quadra: 'q1', dia: 4, hora: '20:00', valor: 140, inicio: '2026-12-01' } };
    const r = A.resumoFinanceiro({ arena, reservasPorData, fixas, de: '2026-12-14', ate: '2026-12-20' });
    // 17/12: 140 + 140 pagos (o mensalista já virou reserva paga) · 18/12: 80 a receber
    assert.deepStrictEqual([r.previsto, r.recebido, r.aReceber, r.reservas], [360, 280, 80, 3]);
    assert.deepStrictEqual(r.porQuadra.q1, { previsto: 280, recebido: 280, reservas: 2 });
    // semana seguinte: o mensalista ainda não pago entra como a receber
    const r2 = A.resumoFinanceiro({ arena, reservasPorData: {}, fixas, de: '2026-12-21', ate: '2026-12-27' });
    assert.deepStrictEqual([r2.previsto, r2.recebido, r2.aReceber], [140, 0, 140]);
});

t('quem falta pagar: avulsas confirmadas e mensalistas, sem os pagos', () => {
    const reservasPorData = { '2026-12-17': { q1_1900: { quadra: 'q1', hora: '19:00', nome: 'Ana', valor: 140, status: 'confirmada' }, q1_2100: { quadra: 'q1', hora: '21:00', nome: 'Bia', valor: 140, status: 'paga' } } };
    const fixas = { f1: { quadra: 'q1', dia: 4, hora: '20:00', nome: 'Pelada do Zé', fone: '88911112222', valor: 140, inicio: '2026-12-01' } };
    const p = A.pendentesPagamento({ reservasPorData, fixas, de: '2026-12-17', ate: '2026-12-17' });
    assert.deepStrictEqual(p.map(x => x.nome), ['Ana', 'Pelada do Zé']);
    assert.strictEqual(p[1].fixaId, 'f1');
});

t('pedido pelo link: confere nome, WhatsApp, dia, quadra e horário', () => {
    const p = { nome: 'Ana Souza', fone: '(88) 9 9123-4567', data: '2026-12-18', quadra: 'q1', hora: '19:00' };
    assert.strictEqual(A.validarPedido(p, arena, AGORA), null);
    assert.match(A.validarPedido({ ...p, nome: 'A' }, arena, AGORA), /nome/);
    assert.match(A.validarPedido({ ...p, fone: '1234' }, arena, AGORA), /WhatsApp/);
    assert.match(A.validarPedido({ ...p, data: '2026-12-16' }, arena, AGORA), /não está aberto/);
    assert.match(A.validarPedido({ ...p, data: '2027-01-30' }, arena, AGORA), /não está aberto/);   // passou da antecedência
    assert.match(A.validarPedido({ ...p, quadra: 'q3' }, arena, AGORA), /quadra/);                  // inativa
    assert.match(A.validarPedido({ ...p, hora: '19:30' }, arena, AGORA), /horário/);
    assert.match(A.validarPedido({ ...p, data: '2026-12-17', hora: '15:00' }, arena, AGORA), /passou/);
    assert.strictEqual(A.normalizarFone('+55 (88) 99123-4567'), '88991234567');
    assert.strictEqual(A.normalizarFone('123'), '');
});

t('vitrine: dados públicos da arena, preço a partir de e busca sem acento', () => {
    const v = A.resumoVitrine(arena);
    assert.deepStrictEqual(v, { nome: 'Arena do Zé', cidade: '', endereco: 'Rua A, 10 - Morada Nova/CE', tipos: ['futsal', 'society'], quadras: 2, precoMin: 80 });
    assert.ok(!('dono' in v) && !('pix' in v) && !('whats' in v), 'sem dono, Pix ou WhatsApp na lista');
    assert.strictEqual(A.resumoVitrine({ ...arena, naVitrine: false }), null);
    assert.strictEqual(A.resumoVitrine({ ...arena, aceitaPedidos: false }), null);
    assert.strictEqual(A.resumoVitrine({ ...arena, quadras: { q: { nome: 'X', preco: 10, ativa: false } } }), null);
    const lista = [{ nome: 'Arena do Zé', cidade: 'Morada Nova/CE', tipos: ['Society'] }, { nome: 'Areia Beach', cidade: 'Fortaleza/CE', tipos: ['Areia'] }];
    assert.deepStrictEqual(A.filtrarVitrine(lista, 'morada', '').map((a) => a.nome), ['Arena do Zé']);
    assert.deepStrictEqual(A.filtrarVitrine(lista, 'ZE', '').map((a) => a.nome), ['Arena do Zé']);
    assert.deepStrictEqual(A.filtrarVitrine(lista, '', 'Areia').map((a) => a.nome), ['Areia Beach']);
    assert.deepStrictEqual(A.filtrarVitrine(lista, '', '').map((a) => a.nome), ['Areia Beach', 'Arena do Zé']);
});

t('vitrine: filtro por cidade (sem UF, sem acento) e lista de cidades', () => {
    const lista = [{ nome: 'A', cidade: 'Morada Nova/CE' }, { nome: 'B', cidade: 'morada nova - ce' }, { nome: 'C', cidade: 'Limoeiro do Norte/CE' }, { nome: 'D', cidade: '' }];
    assert.strictEqual(A.cidadeBase('Morada Nova/CE'), 'Morada Nova');
    assert.deepStrictEqual(A.cidadesVitrine(lista), [{ nome: 'Morada Nova', qtd: 2 }, { nome: 'Limoeiro do Norte', qtd: 1 }]);
    assert.deepStrictEqual(A.filtrarVitrine(lista, '', '', 'Morada Nova').map((a) => a.nome), ['A', 'B']);
    assert.deepStrictEqual(A.filtrarVitrine(lista, '', '', 'limoeiro do norte').map((a) => a.nome), ['C']);
    assert.deepStrictEqual(A.filtrarVitrine(lista, '', '', '').length, 4);
    assert.strictEqual(A.resumoVitrine({ ...arena, temFoto: true }).foto, true);
});

t('vitrine: horários livres hoje (só os que ainda não passaram)', () => {
    const F = {}; for (let d = 0; d < 7; d++) F[d] = { abre: '18:00', fecha: '22:00' };
    const ar = { funcionamento: F, duracao: 60, quadras: { q1: { nome: 'Q1', preco: 100 }, q2: { nome: 'Q2', preco: 100 } } };
    const agora = new Date(2026, 11, 21, 18, 30).getTime();   // 18:30: o das 18:00 já passou
    assert.deepStrictEqual(A.livresHoje({ arena: ar, ocupacao: {}, fixasPub: {}, agora }), { livres: 6, total: 6 });
    assert.deepStrictEqual(A.livresHoje({ arena: ar, ocupacao: { q1_1900: 1, q2_2000: 1 }, fixasPub: {}, agora }), { livres: 4, total: 6 });
    const tarde = new Date(2026, 11, 21, 23, 0).getTime();
    assert.deepStrictEqual(A.livresHoje({ arena: ar, ocupacao: {}, fixasPub: {}, agora: tarde }), { livres: 0, total: 0 });
    const fechado = { ...ar, funcionamento: { ...F, 1: { abre: '18:00', fecha: '22:00', fechado: true } } };   // 21/12/2026 é segunda
    assert.deepStrictEqual(A.livresHoje({ arena: fechado, ocupacao: {}, fixasPub: {}, agora }), { livres: 0, total: 0 });
});

t('mensagens de WhatsApp saem sem emojis (texto limpo)', () => {
    const r = { quadra: 'q1', hora: '19:00', nome: 'Ana Souza', valor: 140, status: 'confirmada' };
    const emoji = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50]/u;
    [A.textoConfirmacao(arena, r, '2026-12-18'), A.textoLembrete(arena, r, '2026-12-18'), A.textoPedidoCliente(arena, { ...r, data: '2026-12-18' }), A.textoRecusa(arena, { ...r, data: '2026-12-18' })]
        .forEach((txt) => assert.ok(!emoji.test(txt), 'sem emoji: ' + txt.slice(0, 40)));
});

t('página pública: horário que já passou vem marcado (não aparece como ocupado)', () => {
    const agora = new Date(2026, 11, 21, 19, 30).getTime();   // segunda 19:30
    const dia = A.livresPublico({ arena, data: '2026-12-21', ocupacao: {}, fixasPub: {}, agora });
    const slots = dia[0].slots;
    assert.ok(slots.every((s) => typeof s.passou === 'boolean'));
    assert.ok(slots.find((s) => s.hora === '19:00').passou === true && slots.find((s) => s.hora === '19:00').livre === false);
    assert.ok(slots.some((s) => !s.passou && s.livre), 'ainda há horários futuros livres');
});

t('mensagens de WhatsApp: confirmação com Pix, pedido do cliente e link', () => {
    const r = { quadra: 'q1', hora: '19:00', nome: 'Ana Souza', valor: 140, status: 'confirmada' };
    const c = A.textoConfirmacao(arena, r, '2026-12-18');
    assert.ok(c.startsWith('Olá, Ana! Sua reserva no Arena do Zé está *confirmada*'));
    assert.ok(c.includes('sexta, 18/12/2026 às 19:00') && c.includes('Quadra 1') && c.includes('R$ 140,00') && c.includes('Pix: 88999990000 (Zé)'));
    assert.ok(!A.textoConfirmacao(arena, { ...r, status: 'paga' }, '2026-12-18').includes('Pix:'), 'pago: sem cobrar de novo');
    assert.ok(A.textoPedidoCliente(arena, { ...r, data: '2026-12-18' }).includes('Pode confirmar?'));
    assert.strictEqual(A.linkWhats('(88) 99999-0000', 'oi'), 'https://wa.me/5588999990000?text=oi');
    assert.strictEqual(A.reais(1234.5), 'R$ 1.234,50');
});

t('pagamento é sempre direto com a arena: na hora, Pix antes ou os dois', () => {
    const r = { quadra: 'q1', hora: '19:00', nome: 'Ana', valor: 140, status: 'confirmada' };
    const com = (pagamento, pix = arena.pix) => A.textoConfirmacao({ ...arena, pagamento, pix }, r, '2026-12-18');
    assert.ok(com({ nahora: true }).includes('na hora, direto na arena') && !com({ nahora: true }).includes('88999990000'), 'na hora: não manda a chave');
    assert.ok(/mande o Pix para a arena: 88999990000 \(Zé\)/.test(com({ antes: true })) && com({ antes: true }).includes('comprovante'));
    assert.ok(com({ antes: true, nahora: true }).includes('na hora ou por Pix: 88999990000'));
    assert.ok(!com({ antes: true }, null).includes('Pix'), 'sem chave cadastrada: não promete Pix');
    assert.ok(A.comoPaga({ pagamento: { nahora: true } }).includes('na hora'));
    assert.ok(A.comoPaga({}).includes('direto com a arena'));
});

t('horas livres da vitrine: junta as quadras, fica com a mais barata e tira o que passou', () => {
    const base = { arena, fixasPub: {}, agora: AGORA };
    const hoje = A.horasLivres({ ...base, data: '2026-12-17', ocupacao: {} });
    assert.ok(hoje.length && hoje.every((h) => h.hora > '15:30'), 'só o que ainda vem');
    const as19 = hoje.find((h) => h.hora === '19:00');
    assert.deepStrictEqual(as19, { hora: '19:00', quadra: 'q2', preco: 80 }, 'quadra 2 é mais barata');
    const oc = { [A.chaveSlot('q2', '19:00')]: 1 };
    assert.strictEqual(A.horasLivres({ ...base, data: '2026-12-17', ocupacao: oc }).find((h) => h.hora === '19:00').quadra, 'q1', 'ocupou a 2: oferece a 1');
    assert.deepStrictEqual(A.horasLivres({ ...base, data: '2026-12-20', ocupacao: {} }), [], 'domingo fechado');
});

t('horário fixo que se repete: semanal, quinzenal, 1ª/última do mês e dia do mês', () => {
    // dezembro/2026: sextas 4, 11, 18, 25; janeiro/2027: sextas 1, 8, 15, 22, 29
    const quinze = { quadra: 'q1', dia: 5, hora: '20:00', freq: 'quinzenal', inicio: '2026-12-04' };
    assert.deepStrictEqual(A.proximasDatas(quinze, '2026-12-01', 4), ['2026-12-04', '2026-12-18', '2027-01-01', '2027-01-15']);
    const primeira = { quadra: 'q1', dia: 5, hora: '20:00', freq: 'mensal', semana: 1, inicio: '2026-12-01' };
    assert.deepStrictEqual(A.proximasDatas(primeira, '2026-12-01', 3), ['2026-12-04', '2027-01-01', '2027-02-05']);
    const ultima = { quadra: 'q1', dia: 5, hora: '20:00', freq: 'mensal', semana: -1, inicio: '2026-12-01' };
    assert.deepStrictEqual(A.proximasDatas(ultima, '2026-12-01', 3), ['2026-12-25', '2027-01-29', '2027-02-26']);
    const dia31 = { quadra: 'q1', dia: 0, hora: '20:00', freq: 'mensal-dia', diaMes: 31, inicio: '2026-12-01' };
    assert.deepStrictEqual(A.proximasDatas(dia31, '2026-12-01', 3), ['2026-12-31', '2027-01-31', '2027-02-28'], 'fevereiro: último dia');
    const semanal = { quadra: 'q1', dia: 4, hora: '20:00', inicio: '2026-12-01' };   // sem freq = toda semana (como antes)
    assert.deepStrictEqual(A.proximasDatas(semanal, '2026-12-01', 2), ['2026-12-03', '2026-12-10']);
    // textos
    assert.strictEqual(A.descreverFixa(semanal), 'Toda quinta');
    assert.strictEqual(A.descreverFixa({ dia: 6 }), 'Todo sábado');
    assert.strictEqual(A.descreverFixa(quinze), 'Sexta sim, sexta não');
    assert.strictEqual(A.descreverFixa(primeira), 'Toda 1ª sexta do mês');
    assert.strictEqual(A.descreverFixa(ultima), 'Toda última sexta do mês');
    assert.strictEqual(A.descreverFixa(dia31), 'Todo dia 31 do mês');
    assert.strictEqual(A.vezesPorMes(primeira), 1);
    // conflitos: quinzenais em semanas alternadas não se chocam; 1ª sexta choca com a sexta semanal
    const outraQuinze = { ...quinze, inicio: '2026-12-11' };
    assert.ok(!A.fixasConflitam(quinze, outraQuinze, '2026-12-01'));
    assert.ok(A.fixasConflitam(primeira, { quadra: 'q1', dia: 5, hora: '20:00', inicio: '2026-12-01' }, '2026-12-01'));
    assert.ok(!A.fixasConflitam(primeira, ultima, '2026-12-01'));
    assert.ok(!A.fixasConflitam(primeira, { ...primeira, quadra: 'q2' }, '2026-12-01'));
    // aparece na agenda e na página pública só no dia certo
    const naAgenda = (d) => A.montarDia({ arena, data: d, reservas: {}, fixas: { f: primeira }, agora: AGORA })[0].slots.find((s) => s.hora === '20:00').estado;
    assert.strictEqual(naAgenda('2027-01-01'), 'fixa');
    assert.strictEqual(naAgenda('2027-01-08'), 'livre');
});

console.log('\n' + ok + ' testes das arenas passaram.');
