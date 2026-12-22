// Uso normal TEM que passar nas regras: são os dados que o app grava de verdade
// (jogadores, campeonato, histórico, caixa, escudo em base64, rachas, suporte) e o que
// não pode passar (texto gigante, "escudo" que não é imagem, conta dos outros).
// Como rodar (num computador com Node e Java):
//   npm i --no-save firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
//   npx firebase emulators:exec --only database --project demo-cabecao "node tests/uso-real.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, set } from 'firebase/database';
import fs from 'fs';
import { createRequire } from 'module';
const Logica = createRequire(import.meta.url)('../js/logica.js');

const env = await initializeTestEnvironment({
    projectId: 'demo-cabecao',
    database: { host: '127.0.0.1', port: 9000, rules: fs.readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8') }
});
const UID = 'usuario1';
const db = env.authenticatedContext(UID).database();
const caminho = c => ref(db, `usuarios/${UID}/${c}`);
let ok = 0, falhou = 0;
const t = async (nome, fn) => { try { await fn(); ok++; console.log('✅', nome); } catch (e) { falhou++; console.log('❌', nome, '\n   ', e.message.split('\n')[0]); } };

await env.clearDatabase();

const jogador = { id: 1, nome: 'Zé da Bola', estrelas: 4, isGoleiro: false, presente: true };
const escudo = 'data:image/jpeg;base64,' + 'A'.repeat(90000);

await t('salva jogadores', () => assertSucceeds(set(caminho('jogadores'), [jogador, { id: 2, nome: 'Ana', estrelas: 2.5, isGoleiro: true, presente: false }])));
await t('salva um jogador só, com apelido', () => assertSucceeds(set(caminho('jogadores/0'), { ...jogador, apelido: 'Zezinho' })));
await t('salva perfil com apelido e foto', () => assertSucceeds(set(caminho('perfil'), { apelido: 'Carlos', foto: 'data:image/jpeg;base64,' + 'B'.repeat(80000) })));
await t('salva cara do racha com escudo', () => assertSucceeds(set(caminho('visual'), { nome: 'Pelada de Sexta', cor: 'verde', escudo })));
await t('salva cor e nome sem escudo, do jeito que o app manda', async () => {
    const vazio = { nome: 'Pelada de Sexta', cor: 'azul', escudo: '' };
    await assertSucceeds(set(caminho('visual'), Logica.semImagemVazia(vazio)));
    await assertSucceeds(set(caminho('rachas/r2/visual'), Logica.semImagemVazia(vazio)));
    await assertSucceeds(set(caminho('perfil'), Logica.semImagemVazia({ apelido: 'Zé', foto: '' })));
    await assertFails(set(caminho('visual'), vazio));   // se um dia passar, a limpeza no app deixa de ser necessária
});
await t('salva pix', () => assertSucceeds(set(caminho('pix'), { tipo: 'telefone', chave: '+5511999999999', nome: 'Carlos A.', cidade: 'SAO PAULO', valor: 10 })));
await t('salva campeonato ativo (partidas e tabela)', () => assertSucceeds(set(caminho('campeonatoAtivo'), {
    modoJogoAtual: 'todos-contra-todos', partidaAtualIndex: 0,
    timesSorteados: [{ id: 1, nome: 'Time 1', jogadores: [jogador] }],
    partidas: [{ idPartida: 1, rodada: 1, timeA: { id: 1, nome: 'Time 1' }, timeB: { id: 2, nome: 'Time 2' }, finalizada: false }],
    classificacao: [{ nome: 'Time 1', p: 3, j: 1, v: 1, e: 0, d: 0, gp: 2, sg: 2 }],
    artilharia: { 'Zé da Bola': 2 }
})));
await t('salva histórico com um campeonato inteiro', () => assertSucceeds(set(caminho('historico'), [{
    id: 9, data: '01/01/2026', modo: 'todos-contra-todos',
    classificacao: [{ nome: 'Time 1', p: 6, sg: 3, gp: 5 }],
    artilharia: { Ana: 2 }, partidas: [{ idPartida: 1, timeA: 'Time 1', golsA: 2, golsB: 0 }]
}])));
await t('salva caixa com lançamentos e mensalistas', () => assertSucceeds(set(caminho('caixa'), {
    config: { mensalidade: 60, diaria: 10, vencimento: 10 },
    lancamentos: { l1: { tipo: 'entrada', valor: 60, desc: 'Mensalidade Zé', em: 1700000000000 } },
    mensalistas: { m1: { nome: 'Zé', pago: true } }
})));
await t('salva rachas e o racha ativo', async () => {
    await assertSucceeds(set(caminho('rachasLista'), [{ id: 'r2', nome: 'Pelada de Sexta' }]));
    await assertSucceeds(set(caminho('rachas/r2/jogadores'), [jogador]));
    await assertSucceeds(set(caminho('rachas/r2/visual'), { nome: 'Sexta', cor: 'verde' }));
    await assertSucceeds(set(caminho('rachaAtivo'), 'r2'));
});
await t('salva suporte enviado', () => assertSucceeds(set(caminho('suporteEnviados/s1'), { texto: 'Não consigo salvar', em: 1700000000000, ok: false, uid: UID })));
await t('salva ao vivo e presença (referências)', async () => {
    await assertSucceeds(set(caminho('aoVivo'), { codigo: 'ABCD2345' }));
    await assertSucceeds(set(caminho('presenca'), { codigo: 'ABCD2345' }));
});
await t('apaga o nó inteiro (excluir conta)', () => assertSucceeds(set(ref(db, `usuarios/${UID}`), null)));

// e o que não pode:
await t('BLOQUEIA texto gigante no nome do jogador', () => assertFails(set(caminho('jogadores'), [{ nome: 'x'.repeat(5000) }])));
await t('BLOQUEIA escudo que não é imagem', () => assertFails(set(caminho('visual'), { nome: 'x', escudo: 'lixo'.repeat(1000) })));
await t('BLOQUEIA texto gigante no perfil', () => assertFails(set(caminho('perfil'), { apelido: 'x'.repeat(900) })));
await t('BLOQUEIA ler a conta de outra pessoa', () => assertFails((async () => {
    const outro = env.authenticatedContext('intruso').database();
    const { get } = await import('firebase/database');
    await get(ref(outro, `usuarios/${UID}/perfil`));
})()));

console.log(`\n${ok} passaram, ${falhou} falharam`);
await env.cleanup();
process.exit(falhou ? 1 : 0);
