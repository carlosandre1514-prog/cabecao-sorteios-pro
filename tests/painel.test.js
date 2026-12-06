// Testa js/painel.js (Painel Admin, função ingest) num ambiente falso: tradução dos eventos, usuário anônimo -> uid,
// filtro de dados pessoais, rede caindo e chave recusada. Nada é enviado de verdade.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let falhas = 0, total = 0;
function ok(cond, msg) { total++; if (cond) console.log('✅ ' + msg); else { falhas++; console.log('❌ ' + msg); } }

function ambiente({ chave = 'pk_teste', respostas = [], ua = 'Mozilla/5.0 (Linux; Android 14)', guardado = {} } = {}) {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'js', 'painel.js'), 'utf8')
        .replace(/const CHAVE = '[^']*';/, `const CHAVE = '${chave}';`);
    const pedidos = [], ouvintes = {}, timers = [];
    const ls = { ...guardado };
    const doc = { hidden: false, addEventListener: (t, f) => { (ouvintes['doc:' + t] = ouvintes['doc:' + t] || []).push(f); } };
    const win = { addEventListener: (t, f) => { (ouvintes[t] = ouvintes[t] || []).push(f); } };
    const ctx = {
        window: win, document: doc, location: { pathname: '/cabecao-sorteios-pro/presenca.html' },
        navigator: { userAgent: ua, onLine: true, platform: 'Linux' },
        localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
        setTimeout: (f, ms) => { timers.push({ f, ms, rep: false }); }, setInterval: (f, ms) => { timers.push({ f, ms, rep: true }); },
        fetch: async (url, op) => {
            pedidos.push({ url, op, corpo: JSON.parse(op.body) });
            const r = respostas.length ? respostas.shift() : 200;
            if (r === 'rede') throw new Error('sem rede');
            if (r === 'chave') return { status: 400, ok: false, text: async () => '{"message":"chave invalida"}' };
            return { status: r, ok: r < 300, text: async () => '' };
        },
        Date, Math, JSON, String, Number, Object, Array, Error, RegExp, Promise,
    };
    vm.createContext(ctx);
    vm.runInContext(fonte, ctx);
    const P = win.Painel;
    const disparar = (t, e = {}) => (ouvintes[t] || []).forEach(f => f(e));
    const esperar = () => new Promise(r => setImmediate(r));
    const enviar = async () => { await P.enviar(); await esperar(); };
    return { P, pedidos, ls, doc, disparar, enviar, timers };
}

(async () => {
    const tipos = a => a.pedidos.flatMap(p => p.corpo.lote).map(e => e.type);

    // 1) primeira vez no aparelho: só "instalar" vira log; "abrir" não existe no painel novo
    let a = ambiente();
    await a.enviar();
    let c = a.pedidos[0] && a.pedidos[0].corpo;
    ok(a.pedidos.length === 1 && a.pedidos[0].url.endsWith('/rpc/ingest'), 'manda para a função ingest');
    ok(a.pedidos[0].op.headers.apikey && a.pedidos[0].op.headers['Content-Type'] === 'application/json', 'cabeçalhos apikey e Content-Type');
    ok(c.chave === 'pk_teste' && Array.isArray(c.lote), 'corpo: chave pk_ e lote');
    ok(c.lote.length === 1 && c.lote[0].type === 'log' && c.lote[0].data.nivel === 'info' && /Android/.test(c.lote[0].data.mensagem), 'primeira vez: log "Novo aparelho (Android)"');
    ok(a.timers.some(t => t.rep && t.ms === 2000), 'lote a cada 2 s');

    // 2) segunda vez: sem instalar -> nada a enviar; login com conta vira usuário (sem dados pessoais)
    a = ambiente({ guardado: { painel_instalado: '1', painel_aparelho: 'anon_x' } });
    await a.enviar();
    ok(a.pedidos.length === 0, 'segunda vez: abrir/ping não são enviados (nada a mandar)');
    a.P.usuario('uid123456'); a.P.nome('Carlos');
    a.P.ev('login', { metodo: 'google', email: 'a@b.com', senha: 'x', chave_pix: '123' });
    await a.enviar();
    c = a.pedidos[0].corpo;
    const us = c.lote.find(e => e.type === 'usuario');
    ok(us && us.ref === 'uid123456' && us.data.nome === 'Carlos' && us.data.ativo === true, 'login: usuário com ref = uid e nome de exibição');
    ok(!JSON.stringify(c).match(/a@b\.com|senha|chave_pix|"x"/), 'nenhum e-mail, senha ou Pix no envio');

    // 3) antes do login (id anônimo): cadastro não vira usuário
    a = ambiente({ guardado: { painel_instalado: '1' } });
    a.P.ev('cadastro', { metodo: 'email' });
    await a.enviar();
    ok(a.pedidos.length === 0, 'id anônimo não vira usuário no painel');

    // 4) assinatura liberada pelo admin: receita + assinatura com o uid de quem recebeu
    a = ambiente({ guardado: { painel_instalado: '1' } });
    a.P.usuario('adm'); a.P.nome('Admin'); await a.enviar();   // o perfil do admin sai primeiro
    a.P.ev('assinatura', { plano: 'anual', valor: 59.9, status: 'ativa', origem: 'manual', expira_em: '2027-12-06T10:00:00.000Z' }, { usuario: 'outroUid1' });
    await a.enviar();
    const [tr, as] = a.pedidos[1].corpo.lote;
    ok(tr.type === 'transacao' && tr.data.tipo === 'receita' && tr.data.valor === 59.9 && tr.data.plano === 'anual' && tr.data.canal === 'manual', 'assinatura gera a receita (valor em número)');
    ok(as.type === 'assinatura' && as.ref === 'outroUid1' && as.data.status === 'ativa' && as.data.proxima_cobranca === '2027-12-06', 'e a assinatura com ref = uid de quem recebeu e data AAAA-MM-DD');
    ok(!/Admin/.test(JSON.stringify(a.pedidos[1].corpo)), 'o nome do admin não vai junto');

    // 5) minimizou: "saiu" não existe no painel novo; voltou: ping interno não é enviado
    a = ambiente({ guardado: { painel_instalado: '1' } });
    a.doc.hidden = true; a.disparar('doc:visibilitychange'); await new Promise(r => setImmediate(r));
    ok(a.pedidos.length === 0, 'minimizar não gera envio (painel novo ignora saiu/ping)');

    // 6) erro não tratado vira log de erro
    a = ambiente({ guardado: { painel_instalado: '1' } });
    a.disparar('error', { message: 'x is not defined', filename: 'https://site/js/app.js?v=1', lineno: 10 });
    await a.enviar();
    const er = a.pedidos[0].corpo.lote[0];
    ok(er.type === 'log' && er.data.nivel === 'erro' && er.data.mensagem === 'x is not defined (app.js:10)', 'erro não tratado vira log de erro com arquivo e linha');

    // 7) conta excluída: usuário inativo + log de aviso
    a = ambiente({ guardado: { painel_instalado: '1' } });
    a.P.usuario('uidDel99'); a.P.ev('conta_excluida'); await a.enviar();
    const l7 = a.pedidos[0].corpo.lote;
    ok(l7[0].type === 'usuario' && l7[0].data.ativo === false && l7[1].type === 'log' && l7[1].data.nivel === 'aviso', 'conta excluída: usuário inativo + log de aviso');

    // 8) rede caiu: volta para a fila; 5xx idem; chave inválida desliga
    a = ambiente({ respostas: ['rede', 200] });
    await a.enviar();
    ok(a.P._fila.length === 1, 'sem rede: o evento volta para a fila');
    await a.enviar();
    ok(a.P._fila.length === 0 && a.pedidos.length === 2, 'na próxima tentativa sai');
    a = ambiente({ respostas: ['chave'] });
    await a.enviar();
    a.P.ev('erro', { mensagem: 'm' }); await a.enviar();
    ok(a.pedidos.length === 1 && a.P._fila.length === 0, '"chave invalida": para de enviar e não acumula');
    a = ambiente({ respostas: [403] });
    await a.enviar();
    a.P.ev('erro', { mensagem: 'm' }); await a.enviar();
    ok(a.pedidos.length === 1, '403: para de enviar');

    // 9) lote nunca passa de 100 eventos (limite do painel), mesmo com assinaturas (2 por evento)
    a = ambiente({ guardado: { painel_instalado: '1' } });
    for (let i = 0; i < 120; i++) a.P.ev('assinatura', { plano: 'mensal', valor: 9.9 }, { usuario: 'u' + i });
    await a.enviar();
    ok(a.pedidos[0].corpo.lote.length <= 100 && a.pedidos[0].corpo.lote.length > 0, 'no máximo 100 eventos por envio');

    // 10) sem chave ou com a chave de exemplo: desligado
    a = ambiente({ chave: '' });
    a.P.ev('erro', { mensagem: 'm' }); await a.enviar();
    ok(a.pedidos.length === 0, 'sem chave: não envia nada');
    a = ambiente({ chave: 'pk_COLE_AQUI_A_CHAVE_DO_CABECAO' });
    a.P.ev('erro', { mensagem: 'm' }); await a.enviar();
    ok(a.pedidos.length === 0, 'chave de exemplo não preenchida: não envia nada');

    // 11) "Desligar estatísticas" do usuário
    a = ambiente({ guardado: { cabecao_sem_estatisticas: '1' } });
    a.P.ev('erro', { mensagem: 'm' }); await a.enviar();
    ok(a.pedidos.length === 0, 'estatísticas desligadas pelo usuário: nada é enviado');

    console.log(`\n${total - falhas}/${total} testes do painel passaram.`);
    if (falhas) process.exit(1);
})();
