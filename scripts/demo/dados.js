// Dados de exemplo da demonstração. Nomes, telefones e valores são inventados.
import { FOTOS } from './fotos.js';
import '../js/logica.js';
import '../arenas/js/agenda.js';
const L = window.Logica, A = window.Agenda;
const dia = 864e5;
const iso = (d) => { const x = new Date(Date.now() + d * dia); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const semanaDe = (i) => new Date(i + 'T12:00:00Z').getUTCDay();
let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

const NOMES = ['Carlão', 'Zé Pequeno', 'Bruninho', 'Tiago Paredão', 'Neguinho', 'Fabinho', 'Rafa Canhoto', 'Dudu', 'Marcão', 'Juninho', 'Léo Matador', 'Pedrão', 'Gui', 'Vitinho', 'Mateus', 'Biel', 'Wesley', 'Alanzinho', 'Seu Raimundo', 'Netinho'];
const NIVEL = [5, 4, 3.5, 4.5, 3, 4, 5, 2.5, 3.5, 4, 4.5, 3, 3.5, 4, 2.5, 3, 4, 3.5, 2, 3];
const jogadores = NOMES.map((nome, i) => ({ id: 'j' + (i + 1), nome, estrelas: NIVEL[i], isGoleiro: i === 3 || i === 11 || i === 18, presente: i < 15 }));

// estatística no formato do app (Logica.aplicarResultado)
function campeonato(quando, rodadas) {
    const presentes = jogadores.slice(0, 15), times = [0, 1, 2].map((t) => ({ id: t + 1, nome: 'Time ' + (t + 1), jogadores: presentes.filter((_, i) => i % 3 === t).map((j) => ({ ...j })), somaEstrelas: 0 }));
    times.forEach((t) => { t.somaEstrelas = t.jogadores.reduce((a, j) => a + j.estrelas, 0); t.temGoleiro = t.jogadores.some((j) => j.isGoleiro); });
    let partidas = [], cl = {}, art = {};
    if (L && L.gerarPartidas) {
        partidas = L.gerarPartidas(times); cl = L.novaClassificacao(times);
        partidas.slice(0, rodadas).forEach((p) => {
            const a = Math.floor(rnd() * 4), b = Math.floor(rnd() * 3);
            Object.assign(p, { finalizada: true, golsA: a, golsB: b });
            L.aplicarResultado(cl, p.timeA.id, p.timeB.id, a, b);
            for (let i = 0; i < a + b; i++) { const j = presentes[Math.floor(rnd() * rnd() * presentes.length)]; art[j.nome] = (art[j.nome] || 0) + 1; }
        });
    }
    return { id: quando, data: new Date(quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), modo: 'todos-contra-todos', times, classificacao: cl, artilharia: art, partidas: partidas.filter((p) => p.finalizada), _todas: partidas };
}

export function sementes() {
    s = 7;
    const db = {};
    // ---- Sorteios Pro
    const at = campeonato(Date.now(), 2);
    const hist = [7, 14, 21, 28].map((d) => { const c = campeonato(Date.now() - d * dia, 3); delete c._todas; return c; });
    const mes = L ? L.mesISO() : iso(0).slice(0, 7);
    const lanc = {}; const pagos = [0, 1, 2, 5, 6, 8, 9, 10];
    pagos.forEach((i, k) => { lanc['l' + k] = { tipo: 'entrada', categoria: 'mensalidade', valor: 50, desc: jogadores[i].nome, jogadorId: jogadores[i].id, mes, data: Date.now() - (k + 1) * dia }; });
    lanc.q1 = { tipo: 'saida', categoria: 'quadra', valor: 320, desc: 'Aluguel da quadra', mes, data: Date.now() - 3 * dia };
    lanc.b1 = { tipo: 'saida', categoria: 'material', valor: 89.9, desc: 'Bola nova', mes, data: Date.now() - 5 * dia };
    lanc.d1 = { tipo: 'entrada', categoria: 'diaria', valor: 45, desc: '3 diárias', mes, data: Date.now() - 2 * dia };
    const mens = {}; [0, 1, 2, 4, 5, 6, 8, 9, 10, 12].forEach((i) => { mens[jogadores[i].id] = true; });
    db.usuarios = { u1: {
        perfil: { apelido: 'Carlos' }, jogadores, historico: hist, visual: { nome: 'Racha de Quinta', cor: 'verde' },
        campeonatoAtivo: { modoJogoAtual: 'todos-contra-todos', timesSorteados: at.times, partidas: at._todas, partidaAtualIndex: 2, classificacao: at.classificacao, artilharia: at.artilharia, timeEmCampoA: null, timeEmCampoB: null, filaTimes: [], partidasRachaHistorico: [], placarRacha: { a: 0, b: 0 } },
        caixa: { config: { mensalidade: 50, diaria: 15, vencimento: 10 }, mensalistas: mens, lancamentos: lanc },
        presenca: { codigo: 'RACHA234' }, aoVivo: { codigo: 'PLACAR23' }, aceite: { versao: 'VERSAO_TERMOS', em: 1, maior18: true, moraNoBrasil: true },
        rachasLista: [{ id: 'r2', nome: 'Pelada de domingo' }], rachas: { r2: { jogadores: jogadores.slice(4, 14) } }
    } };
    db.planos = { u1: { ativo: true, plano: 'anual', ate: Date.now() + 212 * dia, origem: 'asaas' }, 'Kd83hsPq71Lm': { ativo: true, plano: 'mensal', ate: Date.now() + 4 * dia, origem: 'asaas' }, 'Rt5uWx90AbCd': { ativo: true, plano: 'trimestral', ate: Date.now() + 51 * dia, origem: 'asaas' }, 'Mn2vBz67QeRt': { ativo: true, plano: 'mensal', ate: Date.now() + 22 * dia, origem: 'manual' }, 'Yh4jKl12PoIu': { ativo: true, plano: 'mensal', ate: Date.now() - 6 * dia, origem: 'asaas' } };
    db.testes = {};
    const resp = {}; [0, 1, 2, 3, 5, 6, 8, 9, 10, 11, 12].forEach((i, k) => { resp['j' + (i + 1)] = { status: 'vou', em: Date.now() - (30 - k) * 36e5, uid: 'x' + i, ...(k % 3 ? { paguei: Date.now() - 1e6 } : {}) }; });
    resp.j8 = { status: 'nao', em: Date.now() - 2 * 36e5, uid: 'x7' }; resp.c1 = { status: 'vou', nome: 'Primo do Dudu', convidado: 'Dudu', em: Date.now() - 36e5, uid: 'xc' };
    db.presenca = { RACHA234: { dono: 'u1', titulo: 'Racha de Quinta', quando: 'Quinta, 20h, Arena Cabeção', limite: 18, times: 3, porTime: 5, vagasGoleiro: 3, aberta: true, criadoEm: Date.now() - 2 * dia, jogadores: jogadores.map((j) => ({ id: j.id, nome: j.nome, g: j.isGoleiro })), respostas: resp, visual: { nome: 'Racha de Quinta', cor: 'verde' }, pix: { tipo: 'aleatoria', chave: '123e4567-e89b-12d3-a456-426614174000', nome: 'CARLOS EXEMPLO', cidade: 'MORADA NOVA', valor: 15 } } };
    if (L && L.montarAoVivo) { try { db.ao_vivo = { PLACAR23: { ...L.montarAoVivo({ modo: 'todos-contra-todos', times: at.times, partidas: at._todas, partidaAtualIndex: 2, classificacao: at.classificacao, artilharia: at.artilharia, visual: db.usuarios.u1.visual }, 'u1', Date.now(), false) } }; } catch (e) { db.ao_vivo = {}; } }

    // ---- Arenas
    const func = (abre, fecha) => { const f = {}; for (let d = 0; d < 7; d++) f[d] = { abre, fecha, fechado: false }; return f; };
    const arenas = [
        ['arena-cabecao', 'Arena Cabeção', 'Morada Nova/CE', 'Av. Principal, 1200, Centro', 'dono1', [['Quadra 1', 'Society', 100, 120], ['Quadra 2', 'Society', 100, 120], ['Quadra de areia', 'Areia', 80, 90]], 'society', ['Vestiário', 'Estacionamento', 'Bar', 'Iluminação LED']],
        ['bola-de-ouro', 'Quadra Bola de Ouro', 'Morada Nova/CE', 'Rua das Flores, 45, Planalto', 'dono2', [['Quadra coberta', 'Futsal', 70, 85]], 'futsal', ['Coberta', 'Vestiário']],
        ['pe-na-areia', 'Arena Pé na Areia', 'Russas/CE', 'Rodovia BR-116, km 160', 'dono3', [['Areia 1', 'Areia', 90, 100], ['Areia 2', 'Areia', 90, 100]], 'areia', ['Futevôlei', 'Bar', 'Ducha']],
        ['camp-dos-amigos', 'Campo dos Amigos', 'Limoeiro do Norte/CE', 'Rua Projetada, s/n, Bom Nome', 'dono4', [['Campo society', 'Society', 110, 130]], 'noite', ['Estacionamento', 'Churrasqueira']]
    ];
    db.arenas = {}; db.arenas_vitrine = {}; db.arenas_aprovadas = {}; db.arenas_de = {}; db.arenas_ocupacao = {}; db.arenas_fixas_pub = {}; db.arenas_miniaturas = {}; db.arenas_fotos = {}; db.arenas_acessos = {}; db.arenas_galeria = {};
    arenas.forEach(([id, nome, cidade, endereco, dono, qs, foto, tags], i) => {
        const quadras = {}; qs.forEach(([n, tipo, preco, noite], k) => { quadras['q' + (k + 1)] = { nome: n, tipo, preco, precoNoite: noite, horaNoite: '18:00', ativa: true }; });
        const extra = i === 0 ? { sobre: 'Grama nova, bola boa e gelada na resenha. Aberto todo dia até as 23h.', nGaleria: 3 } : {};
        db.arenas[id] = { dono, nome, cidade, endereco, whats: '5588995550' + (100 + i), duracao: 60, funcionamento: func('08:00', '23:00'), quadras, aceitaPedidos: true, diasAntecedencia: 30, temFoto: true, tags: { ...tags }, pagamento: { pix: true, dinheiro: true, cartao: i < 2, nahora: true, antes: i === 0 }, criadoEm: Date.now() - (i + 3) * 9 * dia, ...extra };
        db.arenas_aprovadas[id] = { em: Date.now() - (i + 2) * 9 * dia };
        (db.arenas_de[dono] = db.arenas_de[dono] || {})[id] = true;
        db.arenas_acessos[id] = { email: 'dono' + (i + 1) + '@exemplo.com', uid: dono, criado: Date.now() - 9 * dia };
        db.arenas_miniaturas[id] = FOTOS[foto]; db.arenas_fotos[id] = FOTOS[foto];
        db.arenas_vitrine[id] = A && A.resumoVitrine ? { ...(A.resumoVitrine(db.arenas[id]) || {}), foto: true } : { nome, cidade, endereco, quadras: qs.length, precoMin: qs[0][2], tipos: [...new Set(qs.map((q) => q[1]))], foto: true };
        // ocupação dos próximos dias
        for (let d = 0; d < 10; d++) { const o = {}; qs.forEach((_, k) => { for (let h = 8; h < 23; h++) if (rnd() < (h >= 18 ? 0.55 : 0.12)) o['q' + (k + 1) + '_' + String(h).padStart(2, '0') + '00'] = 1; }); (db.arenas_ocupacao[id] = db.arenas_ocupacao[id] || {})[iso(d)] = o; }
    });
    db.arenas_galeria['arena-cabecao'] = { 1: FOTOS.areia, 2: FOTOS.noite, 3: FOTOS.futsal };
    const gente = [['Rafael Lima', '5588995550111'], ['Marcos Paulo', '5588995550112'], ['Antônio José', '5588995550113'], ['Seu Chico', '5588995550114'], ['Turma do Banco', '5588995550115'], ['Escolinha Craque', '5588995550116'], ['Diego Souza', '5588995550117'], ['Racha da Firma', '5588995550118']];
    const id = 'arena-cabecao', fixas = {};
    [[3, '20:00', 'q1', 4], [4, '20:00', 'q1', 7], [2, '19:00', 'q2', 5], [5, '21:00', 'q2', 3], [6, '16:00', 'q3', 2]].forEach(([d, hora, quadra, g], i) => { fixas['f' + (i + 1)] = { quadra, dia: d, hora, nome: gente[g][0], fone: gente[g][1], valor: quadra === 'q3' ? 90 : 120, inicio: iso(-60), freq: 'semanal', em: Date.now() - 60 * dia }; });
    db.arenas_fixas = { [id]: fixas };
    db.arenas_fixas_pub = { [id]: Object.fromEntries(Object.entries(fixas).map(([k, f]) => [k, { quadra: f.quadra, dia: f.dia, hora: f.hora, inicio: f.inicio, freq: f.freq }])) };
    const res = {};
    for (let d = -32; d < 10; d++) {
        const dt = iso(d), oc = {}, r = {};
        ['q1', 'q2', 'q3'].forEach((q) => { for (let h = 8; h < 23; h++) {
            const hora = String(h).padStart(2, '0') + ':00', ch = q + '_' + hora.replace(':', '');
            if (Object.values(fixas).some((f) => f.quadra === q && f.hora === hora && f.dia === semanaDe(dt))) continue;
            if (rnd() < (h >= 17 ? 0.5 : 0.1) * (d > 3 ? 0.5 : 1)) { const g = gente[Math.floor(rnd() * gente.length)]; r[ch] = { quadra: q, hora, nome: g[0], fone: g[1], valor: q === 'q3' ? (h >= 18 ? 90 : 80) : h >= 18 ? 120 : 100, status: d < 0 ? (rnd() < 0.92 ? 'paga' : 'confirmada') : rnd() < 0.45 ? 'paga' : 'confirmada', origem: rnd() < 0.6 ? 'link' : 'painel', em: Date.now() + (d - 1) * dia }; oc[ch] = 1; }
        } });
        if (d === 1) { r.q2_0900 = { quadra: 'q2', hora: '09:00', nome: 'Manutenção da grama', status: 'bloqueio', em: Date.now() }; oc.q2_0900 = 1; }
        res[dt] = r; if (d >= 0) db.arenas_ocupacao[id][dt] = oc;
    }
    db.arenas_reservas = { [id]: res };
    const livre = (d, q, h) => !(res[iso(d)] || {})[q + '_' + h.replace(':', '')];
    const peds = {}; [[1, 'q1', '21:00', 0], [1, 'q1', '22:00', 1], [2, 'q2', '18:00', 6], [3, 'q3', '17:00', 2]].forEach(([d, q, h, g], i) => { if (livre(d, q, h)) peds['p' + i] = { data: iso(d), quadra: q, hora: h, nome: gente[g][0], fone: gente[g][1], valor: q === 'q3' ? 80 : 120, em: Date.now() - (i + 1) * 14 * 6e4, uid: 'cx' + i, ...(i === 1 ? { obs: 'É aniversário, dá pra levar som?' } : {}) }; });
    db.arenas_pedidos = { [id]: peds };
    db.arenas_privado = { [id]: { pix: { tipo: 'aleatoria', chave: '123e4567-e89b-12d3-a456-426614174000', nome: 'ARENA EXEMPLO' } } };
    db.arenas_respostas = { [id]: { a: 'sim', c: 'sim' } };
    db.arenas_clientes = { cliente1: { nome: 'Rafael Lima', fone: '5588995550111', pedidos: {
        a: { arena: id, nomeArena: 'Arena Cabeção', data: iso(1), hora: '21:00', quadra: 'Quadra 1', valor: 120, em: Date.now() - 14 * 6e4 },
        b: { arena: 'pe-na-areia', nomeArena: 'Arena Pé na Areia', data: iso(4), hora: '17:00', quadra: 'Areia 1', valor: 90, em: Date.now() - 3 * 36e5 },
        c: { arena: id, nomeArena: 'Arena Cabeção', data: iso(-6), hora: '20:00', quadra: 'Quadra 2', valor: 120, em: Date.now() - 8 * dia },
        d: { arena: 'bola-de-ouro', nomeArena: 'Quadra Bola de Ouro', data: iso(-13), hora: '19:00', quadra: 'Quadra coberta', valor: 85, em: Date.now() - 15 * dia }
    } } };

    // ---- Administração
    db.admin = { uid: 'admin1', email: 'admin@exemplo.com' };
    db.configuracoes = { monetizacao: { ativo: true, preco_mensal: 9.9, preco_trimestral: 26.9, preco_anual: 79.9, dias_teste: 7, checkout_api: 'https://exemplo.workers.dev/checkout', whatsapp_suporte: '5588995550199', limite_jogadores_gratis: 20 }, divulgacao: { url_publica: 'https://carlosandre1514-prog.github.io/cabecao-sorteios-pro/' }, legal: { responsavel: 'Carlos André', email: 'contato.cabecao.sorteios@gmail.com' } };
    db.suporte = {
        s1: { de: 'Marcos Paulo', texto: 'Quero cadastrar minha arena, como faço?', em: Date.now() - 40 * 6e4, uid: 'u9', racha: 'Arena nova em Quixadá', fone: '5588995550120' },
        s2: { de: 'Ana Beatriz', email: 'ana@exemplo.com', texto: 'Paguei o Pro no Pix e queria confirmar se já liberou.', em: Date.now() - 5 * 36e5, uid: 'u8', racha: 'Racha das Meninas' },
        s3: { de: 'João Vitor', email: 'joao@exemplo.com', texto: 'Consigo ter dois rachas na mesma conta?', em: Date.now() - 2 * dia, uid: 'u7', racha: 'Pelada do João', ok: true }
    };
    db.metricas = {}; db.metricas_ativos = {};
    for (let d = 0; d < 14; d++) {
        const k = iso(-d), fds = [0, 4, 6].includes(semanaDe(k)) ? 1.5 : 1, b = Math.round((44 - d * 1.3 + rnd() * 16) * fds * (d ? 1 : 0.7));
        db.metricas[k] = { abertura: b, cadastro: Math.round(b / 11), sorteio: Math.round(b / 2.2), imagem_times: Math.round(b / 3), campeonato_iniciado: Math.round(b / 5), campeonato_finalizado: Math.round(b / 6), presenca_criada: Math.round(b / 9), presenca_visita: b * 2, presenca_resposta: Math.round(b * 1.4), ao_vivo_visita: Math.round(b * 0.9), pro_aberto: Math.round(b / 6), pro_assinar: Math.round(b / 22), teste_iniciado: Math.round(b / 14) };
        db.metricas_ativos[k] = {}; for (let u = 0; u < Math.round(b / 1.6); u++) db.metricas_ativos[k]['x' + Math.floor(rnd() * 90)] = true;
    }
    db.arenas_anuncios_ativo = true; db.arenas_anuncios = {};
    db.anuncios_sorteio_ativo = false; db.anuncios_sorteio = {};
    return db;
}
