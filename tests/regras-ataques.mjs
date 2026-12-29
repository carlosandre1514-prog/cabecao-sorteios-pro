// Ataques do vídeo/imagem de segurança contra database.rules.json, no emulador do Firebase.
// Como rodar (num computador com Node e Java; não entra no npm test):
//   npm i --no-save firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
//   npx firebase emulators:exec --only database --project demo-cabecao "node tests/regras-ataques.mjs"
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { ref, set, get, update, serverTimestamp } from 'firebase/database';
import fs from 'fs';

const env = await initializeTestEnvironment({
    projectId: 'demo-cabecao',
    database: { host: '127.0.0.1', port: 9000, rules: fs.readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8') }
});
const ADM = 'dono@exemplo.com';
let ok = 0, falhou = 0;
async function t(nome, fn) {
    try { await fn(); ok++; console.log('✅', nome); } catch (e) { falhou++; console.log('❌', nome, '\n   ', e.message.split('\n')[0]); }
}
const db = (uid, token) => (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).database();
const semRegras = (fn) => env.withSecurityRulesDisabled((c) => fn(c.database()));

await env.clearDatabase();
await semRegras(async (d) => {
    await set(ref(d, 'admin/email'), ADM);
    await set(ref(d, 'configuracoes/monetizacao/preco_mensal'), 9.9);
    await set(ref(d, 'presenca/ABCDEFGH'), { dono: 'org', aberta: true, respostas: { antigo: { status: 'vou', em: 1 } } });
    await set(ref(d, 'arenas/gol'), { dono: 'donoArena', nome: 'Gol', aceitaPedidos: true, quadras: { q1: { nome: 'Q1' } } });
    await set(ref(d, 'arenas_aprovadas/gol'), { em: 1 });
    await set(ref(d, 'arenas_reservas/gol/2027-01-01/x'), { nome: 'Cliente', fone: '88999999999' });
});

// ---------- /admin, admin no cadastro, Premium sem pagar ----------
await t('estranho não lê admin/ nem métricas nem suporte', async () => {
    await assertFails(get(ref(db('hacker', { email: 'h@x.com' }), 'admin')));
    await assertFails(get(ref(db('hacker'), 'metricas')));
    await assertFails(get(ref(db('hacker'), 'suporte')));
    await assertFails(get(ref(db(null), 'admin/email')));
});
await t('Premium sem pagar: usuário não grava o próprio plano nem renova o teste', async () => {
    await assertFails(set(ref(db('u1'), 'planos/u1'), { ativo: true, ate: 9e12 }));
    await assertSucceeds(set(ref(db('u1'), 'testes/u1'), { inicio: serverTimestamp() }));
    await assertFails(set(ref(db('u1'), 'testes/u1'), { inicio: serverTimestamp() }));
    await assertFails(set(ref(db('u1'), 'testes/u1'), null));
});
await t('mudar o preço: usuário comum não mexe em configuracoes', async () => {
    await assertFails(set(ref(db('u1', { email: 'u1@x.com' }), 'configuracoes/monetizacao/preco_mensal'), 0.01));
});
await t('admin no cadastro: ninguém se coloca como admin', async () => {
    await assertFails(set(ref(db('hacker', { email: 'h@x.com' }), 'admin/uid'), 'hacker'));
    await assertFails(set(ref(db('hacker', { email: 'h@x.com' }), 'admin/email'), 'h@x.com'));
});
await t('admin de verdade: o app prende o admin ao uid dele', async () => {
    const d = db('admReal', { email: ADM });
    await assertFails(update(ref(d), { 'admin/uid': 'outroUid' }));        // só pode prender a si mesmo
    await assertSucceeds(update(ref(d), { 'admin/uid': 'admReal', 'admin/email': ADM, 'configuracoes/admin_email': null }));
    await assertSucceeds(set(ref(d, 'planos/u9'), { ativo: true, ate: 1 }));
});
await t('depois de preso: outra conta com o MESMO e-mail não vira admin', async () => {
    const d = db('impostor', { email: ADM });
    await assertFails(set(ref(d, 'planos/impostor'), { ativo: true, ate: 9e12 }));
    await assertFails(get(ref(d, 'admin')));
    await assertFails(set(ref(d, 'admin/uid'), 'impostor'));
});

// ---------- trocar o ID na URL / banco de dados aberto ----------
await t('trocar o ID: dados de outra pessoa ou de outra arena ficam fechados', async () => {
    await assertFails(get(ref(db('u2'), 'usuarios/u1')));
    await assertFails(set(ref(db('u2'), 'usuarios/u1/x'), 1));
    await assertFails(get(ref(db('u2'), 'arenas_reservas/gol')));
    await assertFails(get(ref(db(null), 'arenas_reservas/gol')));
    await assertFails(get(ref(db('u2'), 'arenas_pedidos/gol')));
    await assertFails(get(ref(db('u2'), 'pagamentos_asaas')));
    await assertFails(get(ref(db(null), 'arenas')));
    await assertFails(get(ref(db(null), '/')));
});
await t('Pix pago: ninguém grava pagamento nem plano (só o robô do servidor)', async () => {
    await assertFails(set(ref(db('u1'), 'pagamentos_asaas/pay_1'), { uid: 'u1' }));
    await assertFails(set(ref(db('u1'), 'presenca/ABCDEFGH/pagos/antigo'), true));
});

// ---------- lista de presença ----------
await t('presença: sem login não responde', async () => {
    await assertFails(set(ref(db(null), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'vou', em: 1 }));
});
await t('presença: cada celular responde a sua; outro não muda', async () => {
    await assertSucceeds(set(ref(db('celA'), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'vou', em: 1, uid: 'celA' }));
    await assertSucceeds(set(ref(db('celA'), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'nao', em: 2, uid: 'celA' }));
    await assertFails(set(ref(db('celB'), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'vou', em: 3, uid: 'celB' }));
    await assertFails(set(ref(db('celB'), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'vou', em: 3, uid: 'celA' }));
    await assertFails(set(ref(db('celB'), 'presenca/ABCDEFGH/respostas/zeca'), null));
    await assertFails(set(ref(db('celB'), 'presenca/ABCDEFGH/respostas/novo'), { status: 'vou', em: 3 }));
    await assertSucceeds(update(ref(db('celA'), 'presenca/ABCDEFGH/respostas/zeca'), { paguei: 5, uid: 'celA' }));
    await assertFails(update(ref(db('celB'), 'presenca/ABCDEFGH/respostas/zeca'), { paguei: 5, uid: 'celB' }));
});
await t('presença: campo estranho (script) é recusado', async () => {
    await assertFails(set(ref(db('celC'), 'presenca/ABCDEFGH/respostas/c1'), { status: 'vou', em: 1, uid: 'celC', x: '<img onerror=alert(1)>' }));
    await assertFails(set(ref(db('celC'), 'presenca/ABCDEFGH/respostas/c1'), { status: '<script>', em: 1, uid: 'celC' }));
});
await t('presença: quem o organizador tirou não se recoloca', async () => {
    await assertSucceeds(update(ref(db('org'), 'presenca/ABCDEFGH/respostas/zeca'), { removido: true }));
    await assertFails(set(ref(db('celA'), 'presenca/ABCDEFGH/respostas/zeca'), { status: 'vou', em: 9, uid: 'celA' }));
    await assertFails(update(ref(db('celA'), 'presenca/ABCDEFGH/respostas/zeca'), { removido: false, uid: 'celA' }));
    await assertSucceeds(update(ref(db('org'), 'presenca/ABCDEFGH/respostas/zeca'), { removido: false }));
});
await t('presença: estranho não muda limite, dono nem pagos da lista', async () => {
    await assertFails(set(ref(db('celA'), 'presenca/ABCDEFGH/limite'), 200));
    await assertFails(set(ref(db('celA'), 'presenca/ABCDEFGH/dono'), 'celA'));
    await assertFails(set(ref(db('celA'), 'presenca/ABCDEFGH'), null));
});

// ---------- arenas ----------
const pedido = (uid, extra) => Object.assign({ data: '2027-01-01', quadra: 'q1', hora: '20:00', nome: 'Zé', fone: '88999999999', em: 1, uid }, extra);
await t('pedido: sem login não envia', async () => {
    await assertFails(set(ref(db(null), 'arenas_pedidos/gol/p0'), pedido('x')));
});
await t('pedido: 1 a cada 20 s por celular (contra spam)', async () => {
    const d = db('anon1');
    await assertSucceeds(update(ref(d), { 'arenas_pedidos/gol/p1': pedido('anon1'), 'arenas_limite/anon1': serverTimestamp() }));
    await assertFails(update(ref(d), { 'arenas_pedidos/gol/p2': pedido('anon1'), 'arenas_limite/anon1': serverTimestamp() }));
    await assertFails(set(ref(d, 'arenas_pedidos/gol/p3'), pedido('anon1')));                       // sem o limite junto
    await assertFails(set(ref(d, 'arenas_limite/anon1'), 1));                                         // forjar o horário
    await assertFails(update(ref(db('anon2')), { 'arenas_pedidos/gol/p4': pedido('anon1'), 'arenas_limite/anon2': serverTimestamp() }));  // uid de outro
});
await t('pedido: não apaga nem altera o pedido dos outros', async () => {
    await assertFails(set(ref(db('anon3'), 'arenas_pedidos/gol/p1'), null));
    await assertFails(update(ref(db('anon3')), { 'arenas_pedidos/gol/p1': pedido('anon3'), 'arenas_limite/anon3': serverTimestamp() }));
});
await t('pedido: quadra inexistente, telefone e campos estranhos recusados', async () => {
    await assertFails(update(ref(db('anon4')), { 'arenas_pedidos/gol/p5': pedido('anon4', { quadra: 'nao-existe' }), 'arenas_limite/anon4': serverTimestamp() }));
    await assertFails(update(ref(db('anon5')), { 'arenas_pedidos/gol/p6': pedido('anon5', { fone: '<b>' }), 'arenas_limite/anon5': serverTimestamp() }));
    await assertFails(update(ref(db('anon6')), { 'arenas_pedidos/gol/p7': pedido('anon6', { script: 'x' }), 'arenas_limite/anon6': serverTimestamp() }));
});
await t('arena: estranho não mexe na arena, aprovação nem vitrine', async () => {
    await assertFails(set(ref(db('hacker'), 'arenas/gol/nome'), 'Hackeada'));
    await assertFails(set(ref(db('hacker'), 'arenas/gol/dono'), 'hacker'));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/dono'), 'outro'));
    await assertFails(set(ref(db('donoArena'), 'arenas_aprovadas/gol'), { em: 1 }));
    await assertFails(set(ref(db('hacker'), 'arenas_vitrine/gol'), { nome: 'x', quadras: 1, precoMin: 1 }));
});
await t('arena: dono não injeta script por quadra, WhatsApp ou logo', async () => {
    const d = db('donoArena');
    await assertFails(set(ref(d, 'arenas/gol/quadras/"><img src=x onerror=alert(1)>'), { nome: 'x' }));
    await assertFails(set(ref(d, 'arenas/gol/whats'), '"><script>'));
    await assertFails(set(ref(d, 'arenas/gol/logo'), 'javascript:alert(1)'));
    await assertSucceeds(set(ref(d, 'arenas/gol/whats'), '88999999999'));
    await assertSucceeds(set(ref(d, 'arenas/gol/whats'), ''));
    await assertSucceeds(set(ref(d, 'arenas/gol/quadras/q9abc'), { nome: 'Q9' }));
    await assertSucceeds(set(ref(d, 'arenas_reservas/gol/2027-01-02/r1'), { nome: 'Cliente' }));
});
await t('suporte: mensagem gigante ou em nome de outro é recusada', async () => {
    await assertFails(set(ref(db('u1'), 'suporte/m1'), { texto: 'x'.repeat(1001), em: 1, uid: 'u1' }));
    await assertFails(set(ref(db('u1'), 'suporte/m2'), { texto: 'oi', em: 1, uid: 'u2' }));
    await assertSucceeds(set(ref(db('u1'), 'suporte/m3'), { texto: 'oi', em: 1, uid: 'u1', de: 'Zé' }));
});
await t('placar ao vivo: só o dono do código muda', async () => {
    await assertSucceeds(set(ref(db('org'), 'ao_vivo/QWERTYUI'), { dono: 'org', placar: 1 }));
    await assertFails(set(ref(db('hacker'), 'ao_vivo/QWERTYUI'), { dono: 'hacker', placar: 9 }));
    await assertFails(set(ref(db(null), 'ao_vivo/QWERTYUI/placar'), 9));
});
await t('métricas: só soma 1 (não dá para zerar nem inflar de vez)', async () => {
    await assertSucceeds(set(ref(db(null), 'metricas/2027-01-01/abertura'), 1));
    await assertFails(set(ref(db(null), 'metricas/2027-01-01/abertura'), 1000));
    await assertFails(set(ref(db(null), 'metricas/2027-01-01/abertura'), null));
});
await t('conta do cliente: só o dono lê e escreve; anônimo não cria conta; nada de campo estranho', async () => {
    const pd = { arena: 'gol', nomeArena: 'Gol', data: '2027-01-01', hora: '19:00', quadra: 'Q1', valor: 120, em: 1 };
    await assertSucceeds(update(ref(db('cli1'), 'arenas_clientes/cli1'), { nome: 'Zé', fone: '88999999999', 'pedidos/p1': pd }));
    await assertSucceeds(get(ref(db('cli1'), 'arenas_clientes/cli1')));
    await assertFails(get(ref(db('hacker'), 'arenas_clientes/cli1')));
    await assertFails(get(ref(db('hacker'), 'arenas_clientes')));
    await assertFails(set(ref(db('hacker'), 'arenas_clientes/cli1/nome'), 'hackeado'));
    await assertFails(set(ref(db('anon1', { firebase: { sign_in_provider: 'anonymous' } }), 'arenas_clientes/anon1'), { nome: 'Zé' }));
    await assertFails(set(ref(db('cli1'), 'arenas_clientes/cli1/admin'), true));
    await assertFails(set(ref(db('cli1'), 'arenas_clientes/cli1/fone'), '"><script>'));
    await assertFails(set(ref(db('cli1'), 'arenas_clientes/cli1/pedidos/p2'), { ...pd, arena: 'nao-existe' }));
    await assertFails(set(ref(db('cli1'), 'arenas_clientes/cli1/pedidos/p3'), { ...pd, extra: 'x' }));
});
await t('pedido de cliente com conta: pedido + "meus pedidos" juntos', async () => {
    const pedido = { data: '2027-01-03', quadra: 'q1', hora: '19:00', nome: 'Zé', fone: '88999999999', em: 1, uid: 'cli2' };
    await assertSucceeds(update(ref(db('cli2')), { 'arenas_pedidos/gol/pz': pedido, 'arenas_limite/cli2': serverTimestamp(), 'arenas_clientes/cli2/pedidos/pz': { arena: 'gol', data: '2027-01-03', hora: '19:00', em: 1 } }));
});
await t('cadastro de arena pela vitrine cai no suporte (login anônimo)', async () => {
    await assertSucceeds(set(ref(db('anon2', { firebase: { sign_in_provider: 'anonymous' } }), 'suporte/cad1'), { de: 'Zé', email: '', racha: 'Cabeção Arenas: X', texto: 'QUERO CADASTRAR', em: 1, ok: false, uid: 'anon2' }));
});
await t('foto da arena: só o dono grava; só imagem; tamanho limitado; todo mundo vê', async () => {
    const jpg = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_fotos/gol'), jpg));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/temFoto'), true));
    await assertSucceeds(get(ref(db(null), 'arenas_fotos/gol')));
    await assertFails(set(ref(db('hacker'), 'arenas_fotos/gol'), jpg));
    await assertFails(set(ref(db('donoArena'), 'arenas_fotos/gol'), 'javascript:alert(1)'));
    await assertFails(set(ref(db('donoArena'), 'arenas_fotos/gol'), 'data:image/svg+xml;base64,PHN2Zz4='));
    await assertFails(set(ref(db('donoArena'), 'arenas_fotos/gol'), 'data:image/jpeg;base64,' + 'A'.repeat(360000)));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/temFoto'), 'sim'));
});

await t('galeria, sobre e comodidades: só o dono grava e só dados válidos', async () => {
    const jpg = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_galeria/gol/1'), jpg));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/nGaleria'), 1));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/sobre'), 'Quadras novas com iluminação.'));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/tags/0'), 'Bar'));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/locais/0'), { nome: 'Unidade 2', endereco: 'Rua B, 20' }));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/pagamento/pix'), true));
    await assertSucceeds(get(ref(db(null), 'arenas_galeria/gol/1')));
    await assertFails(set(ref(db('hacker'), 'arenas_galeria/gol/2'), jpg));
    await assertFails(set(ref(db('donoArena'), 'arenas_galeria/gol/9'), jpg));
    await assertFails(set(ref(db('donoArena'), 'arenas_galeria/gol/2'), 'javascript:alert(1)'));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/nGaleria'), 99));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/sobre'), 'x'.repeat(301)));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/tags/12'), 'Bar'));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/tags/1'), 'x'.repeat(25)));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/locais/9'), { endereco: 'Rua C, 30' }));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/locais/1'), { endereco: 'Rua C, 30', hack: 1 }));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/pagamento/bitcoin'), true));
    await assertFails(set(ref(db('hacker'), 'arenas/gol/tags/2'), 'Invadido'));
    await assertFails(set(ref(db('hacker'), 'arenas/gol/sobre'), 'invadido'));
});

await t('Pix privado, arena só por conta real, valor do pedido limitado, miniaturas', async () => {
    const pix = { tipo: 'telefone', chave: '88999990000', nome: 'Zé' };
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_privado/gol/pix'), pix));
    await assertSucceeds(get(ref(db('donoArena'), 'arenas_privado/gol/pix')));
    await assertFails(get(ref(db('hacker'), 'arenas_privado/gol/pix')));
    await assertFails(get(ref(db(null), 'arenas_privado/gol')));
    await assertFails(set(ref(db('hacker'), 'arenas_privado/gol/pix'), pix));
    await assertFails(set(ref(db('donoArena'), 'arenas_privado/gol/pix'), { tipo: 'cripto', chave: 'x' }));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/pix'), pix));
    await assertFails(set(ref(db('anonX', { firebase: { sign_in_provider: 'anonymous' } }), 'arenas/spam-arena'), { dono: 'anonX', nome: 'Spam' }));
    await assertFails(set(ref(db('cli9'), 'arenas_pedidos/gol/pv'), { data: '2027-01-03', quadra: 'q1', hora: '19:00', nome: 'Zé', fone: '88999999999', em: 1, uid: 'cli9', valor: 99999999 }));
    const mini = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_miniaturas/gol'), mini));
    await assertSucceeds(get(ref(db(null), 'arenas_miniaturas/gol')));
    await assertFails(set(ref(db('hacker'), 'arenas_miniaturas/gol'), mini));
    await assertFails(set(ref(db('donoArena'), 'arenas_miniaturas/gol'), 'data:image/jpeg;base64,' + 'A'.repeat(95000)));
});

await t('anúncios: público só lê; só o admin liga/publica; link e campos extras barrados', async () => {
    const adm = db('admReal', { email: ADM }), img = 'data:image/jpeg;base64,' + 'A'.repeat(500);
    await assertSucceeds(set(ref(adm, 'arenas_anuncios_ativo'), true));
    await assertSucceeds(set(ref(adm, 'arenas_anuncios/a1'), { img, nome: 'Loja', link: 'https://exemplo.com', criado: 1 }));
    await assertSucceeds(get(ref(db(null), 'arenas_anuncios')));
    await assertSucceeds(get(ref(db(null), 'arenas_anuncios_ativo')));
    await assertFails(set(ref(db('hacker', { email: 'h@x.com' }), 'arenas_anuncios_ativo'), true));
    await assertFails(set(ref(db('donoArena'), 'arenas_anuncios/a2'), { img }));
    await assertFails(set(ref(db(null), 'arenas_anuncios/a3'), { img }));
    await assertFails(set(ref(adm, 'arenas_anuncios/a4'), { img, link: 'javascript:alert(1)' }));
    await assertFails(set(ref(adm, 'arenas_anuncios/a5'), { img: 'javascript:alert(1)' }));
    await assertFails(set(ref(adm, 'arenas_anuncios/a6'), { img, extra: 'x' }));
});

await t('contas de arena: só o admin cria arena e acesso; dono comum não cria nem se vincula', async () => {
    const adm = db('admReal', { email: ADM }), arena = { dono: 'novoDono', nome: 'Arena Nova', quadras: { q1: { nome: 'Q1' } } };
    await assertFails(set(ref(db('novoDono', { email: 'n@x.com' }), 'arenas/arena-nova'), arena));      // cadastro por conta própria barrado
    await assertFails(set(ref(db('hacker', { email: 'h@x.com' }), 'arenas/arena-hack'), { ...arena, dono: 'hacker' }));
    await assertFails(set(ref(db('novoDono', { email: 'n@x.com' }), 'arenas_de/novoDono/arena-nova'), true));
    await assertSucceeds(set(ref(adm, 'arenas/arena-nova'), arena));                                    // admin cria com o dono certo
    await assertSucceeds(set(ref(adm, 'arenas_de/novoDono/arena-nova'), true));
    await assertSucceeds(set(ref(adm, 'arenas_acessos/arena-nova'), { email: 'n@x.com', uid: 'novoDono', criado: 1 }));
    await assertFails(get(ref(db('novoDono', { email: 'n@x.com' }), 'arenas_acessos')));              // e-mails dos donos: só o admin lê
    await assertFails(get(ref(db(null), 'arenas_acessos')));
    await assertSucceeds(get(ref(db('novoDono', { email: 'n@x.com' }), 'arenas_de/novoDono')));
    await assertSucceeds(set(ref(db('novoDono', { email: 'n@x.com' }), 'arenas/arena-nova/cidade'), 'Russas/CE'));   // o dono edita a própria arena
    await assertFails(set(ref(db('novoDono', { email: 'n@x.com' }), 'arenas/arena-nova/dono'), 'hacker'));
    await assertFails(set(ref(db('hacker', { email: 'h@x.com' }), 'arenas/arena-nova/cidade'), 'X'));
});

await t('resposta do pedido: só o dono da arena responde, só "sim" ou "nao", e quem pediu pode cancelar', async () => {
    await semRegras((d) => set(ref(d, 'arenas_pedidos/gol/ped1'), { data: '2027-01-03', quadra: 'q1', hora: '19:00', nome: 'Zé', fone: '88999999999', em: 1, uid: 'cliA' }));
    await assertFails(set(ref(db('hacker'), 'arenas_respostas/gol/ped1'), 'sim'));
    await assertFails(set(ref(db('cliA'), 'arenas_respostas/gol/ped1'), 'sim'));                  // cliente não confirma a própria reserva
    await assertFails(set(ref(db('donoArena'), 'arenas_respostas/gol/ped1'), '<b>sim</b>'));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_respostas/gol/ped1'), 'sim'));
    await assertSucceeds(get(ref(db('cliA'), 'arenas_respostas/gol/ped1')));
    await assertFails(get(ref(db('cliA'), 'arenas_respostas/gol')));                               // não dá para listar as respostas da arena
    await assertFails(set(ref(db('hacker'), 'arenas_pedidos/gol/ped1'), null));
    await assertFails(set(ref(db('cliA'), 'arenas_pedidos/gol/ped1/hora'), '20:00'));              // não muda depois de mandar
    await assertSucceeds(set(ref(db('cliA'), 'arenas_pedidos/gol/ped1'), null));
});

await t('assinantes: só o admin lista; cada pessoa só lê o próprio plano', async () => {
    await assertSucceeds(get(ref(db('admReal', { email: ADM }), 'planos')));
    await assertFails(get(ref(db('u1'), 'planos')));
    await assertFails(get(ref(db(null), 'planos')));
    await assertSucceeds(get(ref(db('u9'), 'planos/u9')));
    await assertFails(get(ref(db('u1'), 'planos/u9')));
});

await t('entulho: contador inventado, data absurda, suporte gigante e link com código estranho são recusados', async () => {
    await assertSucceeds(set(ref(db(null), 'metricas/2027-01-03/sorteio'), 1));
    await assertFails(set(ref(db(null), 'metricas/2027-01-03/lixo_do_robo'), 1));
    await assertFails(set(ref(db(null), 'metricas/9999-99-99/sorteio'), 1));
    await assertFails(set(ref(db(null), 'metricas/2027-01-03/sorteio'), 500));
    await assertFails(set(ref(db('u1'), 'metricas_ativos/texto-livre/u1'), true));
    const msg = { de: 'Zé', email: 'ze@x.com', racha: 'Quinta', texto: 'Oi', em: 1, ok: false, uid: 'u1' };
    await assertSucceeds(set(ref(db('u1'), 'suporte/m1'), msg));
    await assertFails(set(ref(db('u1'), 'suporte/m2'), { ...msg, de: 'x'.repeat(5000) }));
    await assertFails(set(ref(db('u1'), 'suporte/m3'), { ...msg, anexo: { a: 'x' } }));
    await assertSucceeds(set(ref(db('admReal', { email: ADM }), 'suporte/m1/ok'), true));
    const vivo = { dono: 'u1', atualizadoEm: 1, encerrado: false, modo: 'racha-livre', times: [{ nome: 'Time 1', jogadores: ['Zé'] }], jogos: [], visual: { nome: 'Quinta', cor: 'verde', escudo: '' } };
    await assertSucceeds(set(ref(db('u1'), 'ao_vivo/PLACAR23'), vivo));
    await assertFails(set(ref(db('u1'), 'ao_vivo/' + 'x'.repeat(60)), vivo));
    await assertFails(set(ref(db('u1'), 'ao_vivo/PLACAR24'), { ...vivo, visual: { escudo: 'javascript:alert(1)' } }));
    const lista = { dono: 'u1', titulo: 'Racha de Quinta', aberta: true, criadoEm: 1, limite: 18, jogadores: [{ id: 'j1', nome: 'Zé' }], visual: { nome: 'Quinta', cor: 'verde' }, quando: 'Quinta, 20h', pagamento: 'R$ 10', prazo: 0, pix: { tipo: 'telefone', chave: '+5588999990000', nome: 'Zé' } };
    await assertSucceeds(set(ref(db('u1'), 'presenca/LISTA234'), lista));
    await assertSucceeds(set(ref(db('u1'), 'presenca/LISTA234/quando'), 'Sexta, 20h'));
    await assertSucceeds(set(ref(db('anonY', { firebase: { sign_in_provider: 'anonymous' } }), 'presenca/LISTA234/respostas/j1'), { status: 'vou', em: 1, uid: 'anonY', aceite: 1 }));
    await assertFails(set(ref(db('anonY', { firebase: { sign_in_provider: 'anonymous' } }), 'presenca/LISTA234/respostas/j1'), { status: 'vou', em: 1, uid: 'anonY', aceite: '<b>' }));
    await assertFails(set(ref(db('u2'), 'presenca/LISTA234/quando'), 'invadido'));
    await assertFails(set(ref(db('u1'), 'presenca/LISTA235'), { ...lista, dono: 'outro' }));
    await assertFails(set(ref(db('u1'), 'presenca/LISTA236'), { ...lista, titulo: 'x'.repeat(9000) }));
    await assertSucceeds(set(ref(db('u1'), 'presenca/LISTA234'), null));
});

await t('quadra e vitrine: preço é número, etiqueta não vira página', async () => {
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/quadras/q2'), { nome: 'Quadra 2', tipo: 'Society', preco: 100, precoNoite: 120, horaNoite: '18:00', ativa: true }));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/quadras/q3'), { nome: 'Q3', preco: '<img src=x onerror=alert(1)>' }));
    await assertFails(set(ref(db('donoArena'), 'arenas/gol/quadras/q3'), { nome: 'x'.repeat(5000), preco: 10 }));
    await assertSucceeds(set(ref(db('donoArena'), 'arenas/gol/pagamento'), { antes: true, nahora: true, pix: true }));
    const v = { nome: 'Gol', cidade: 'Russas/CE', endereco: 'Rua A', tipos: ['Society'], quadras: 2, precoMin: 100, foto: true, atualizado: 1 };
    await assertSucceeds(set(ref(db('donoArena'), 'arenas_vitrine/gol'), v));
    await assertFails(set(ref(db('donoArena'), 'arenas_vitrine/gol'), { ...v, extra: { a: 1 } }));
    await assertFails(set(ref(db('hacker'), 'arenas_vitrine/gol'), v));
});

await t('quem vende: CPF e endereço só para quem tem conta, e só o administrador muda', async () => {
    await semRegras((d) => set(ref(d, 'admin/uid'), 'admReal'));
    const adm = db('admReal', { email: ADM }), cliente = db('u1', { email: 'u1@x.com' }), anonimo = db('anonZ', { firebase: { sign_in_provider: 'anonymous' } });
    await assertSucceeds(set(ref(adm, 'vendedor/cpf'), '123.456.789-09'));
    await assertSucceeds(set(ref(adm, 'vendedor/endereco'), 'Rua A, 10, Cidade/CE'));
    await assertSucceeds(get(ref(cliente, 'vendedor')));
    await assertFails(get(ref(db(null), 'vendedor')));
    await assertFails(get(ref(anonimo, 'vendedor/cpf')));
    await assertFails(set(ref(cliente, 'vendedor/cpf'), '111.444.777-35'));
    await assertFails(set(ref(adm, 'vendedor/cpf'), '<img src=x>'));
    await assertFails(set(ref(adm, 'vendedor/outro'), 'x'));
    await assertFails(set(ref(adm, 'configuracoes/legal/documento'), '123.456.789-09'));   // CPF nunca na parte pública
    await assertSucceeds(set(ref(adm, 'configuracoes/legal/documento'), '11.222.333/0001-81'));
    await assertSucceeds(set(ref(adm, 'configuracoes/legal/documento'), null));
});

await t('registros de acesso (IP): ninguém lê, grava ou apaga pelo app, nem o administrador nem o dono da conta', async () => {
    await semRegras((d) => set(ref(d, 'registros_acesso/2026-12-23/x'), { uid: 'u1', ip: '200.1.2.3', em: '2026-12-23T00:00:00Z' }));
    for (const d of [db('admReal', { email: ADM }), db('u1', { email: 'u1@x.com' }), db(null)]) {
        await assertFails(get(ref(d, 'registros_acesso')));
        await assertFails(get(ref(d, 'registros_acesso/2026-12-23/x')));
        await assertFails(set(ref(d, 'registros_acesso/2026-12-23/y'), { uid: 'u1' }));
        await assertFails(set(ref(d, 'registros_acesso/2026-12-23'), null));
    }
});

console.log(`\n${ok} passaram, ${falhou} falharam`);
await env.cleanup();
process.exit(falhou ? 1 : 0);
