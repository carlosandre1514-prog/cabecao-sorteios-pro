// ao-vivo.js — placar ao vivo por link (ao-vivo.html?c=CODIGO). Só leitura, sem login.
import { db, ref, onValue, $, esc, lista, codigo, contar, ligarConvite, aplicarVisual, vazio } from './publica.js?v=698d0a4a10';

contar('ao_vivo_visita');
ligarConvite('ao_vivo_cta');

// ---------- cronômetro + apito ----------
// O app manda {estado, total, restante, fimEm}. A contagem é refeita aqui pelo relógio do Firebase.
let cron = null, encerrado = false, offset = 0, somAtivo = false, audioCtx = null, tocouPara = null;
const agora = () => Date.now() + offset;
onValue(ref(db, '.info/serverTimeOffset'), s => { offset = Number(s.val()) || 0; });
const restante = c => c.estado === 'rodando' ? Math.max(0, Math.ceil((c.fimEm - agora()) / 1000)) : c.estado === 'fim' ? 0 : (c.restante != null ? c.restante : c.total || 0);

function tratarFim(c) {
    if (tocouPara === c.fimEm) return;
    tocouPara = c.fimEm;
    if (agora() - c.fimEm > 10000) return;   // abriu a página depois do fim: não apita
    if (somAtivo && window.Apito) { window.Apito.tocar(audioCtx); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
}
function pintarCron() {
    const caixa = $('cron');
    if (!cron || encerrado) { caixa.classList.add('hidden'); return; }
    caixa.classList.remove('hidden');
    const falta = restante(cron), acabou = cron.estado === 'fim' || (cron.estado === 'rodando' && falta <= 0);
    $('cron-tempo').textContent = String(Math.floor(falta / 60)).padStart(2, '0') + ':' + String(falta % 60).padStart(2, '0');
    caixa.className = 'cron ' + (acabou ? 'fim' : cron.estado === 'rodando' ? (falta <= 60 ? 'rodando ultimo' : 'rodando') : '');
    $('cron-estado').textContent = acabou ? 'Fim de jogo' : cron.estado === 'rodando' ? 'Bola rolando' : cron.estado === 'pausado' ? 'Tempo parado' : 'Aguardando o início';
    if (acabou) tratarFim(cron);
}
setInterval(pintarCron, 250);
$('btn-som').addEventListener('click', () => {
    const b = $('btn-som');
    try {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) { b.textContent = 'Este navegador não toca o apito'; return; }
        if (!audioCtx) audioCtx = new A();
        window.Apito.desbloquear(audioCtx);
        window.Apito.testar(audioCtx);
        somAtivo = true;
        b.innerHTML = UI.icone('whistle') + 'Apito ligado';
        b.setAttribute('aria-pressed', 'true');
    } catch (e) { b.textContent = 'Não consegui ligar o som'; }
});

// ---------- placar, tabela, resultados, artilharia e times ----------
let anterior = '';
function desenhar(d) {
    aplicarVisual(d.visual);
    encerrado = !!d.encerrado;
    cron = d.cron || null;
    pintarCron();
    const nome = d.visual && d.visual.nome;
    $('titulo').textContent = nome || 'Placar ao vivo';
    document.title = (nome ? nome + ' · ' : '') + 'Placar ao vivo';
    $('status').textContent = encerrado ? 'Encerrado' : 'Ao vivo';
    $('status').classList.toggle('no-ar', !encerrado);
    $('atualizado').textContent = d.atualizadoEm ? 'Atualizado às ' + new Date(d.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';

    const cl = lista(d.classificacao), jogos = lista(d.jogos), arts = lista(d.artilharia), times = lista(d.times), fila = lista(d.fila);
    const racha = d.modo === 'racha-livre', p = d.proxima;
    const cor = n => UI.CORES_TIMES[Math.max(0, times.findIndex(t => t.nome === n)) % UI.CORES_TIMES.length];
    const camisa = (n, c) => UI.camisa('', { cor: cor(n), classe: c });

    const campo = $('campo');
    if (p && !encerrado) {
        const placar = (p.ga || 0) + 'x' + (p.gb || 0) + p.a + p.b;
        campo.innerHTML = `<p class="partida-info">${racha ? 'Em campo agora' : p.r ? 'Rodada ' + esc(p.r) : 'Partida atual'}</p>
            <div class="placar-box"><div class="time-placar">${camisa(p.a)}<p class="time-nome">${esc(p.a)}</p><p class="autores">${esc(p.aa || '')}</p></div>
            <div class="placar-num ${anterior && anterior !== placar ? 'bateu' : ''}" aria-label="${esc(p.ga || 0)} a ${esc(p.gb || 0)}"><b>${esc(p.ga || 0)}</b><span class="placar-x">×</span><b>${esc(p.gb || 0)}</b></div>
            <div class="time-placar">${camisa(p.b)}<p class="time-nome">${esc(p.b)}</p><p class="autores">${esc(p.ab || '')}</p></div></div>
            ${racha && fila.length ? `<p class="partida-info">Próximos: ${fila.map(esc).join(', ')}</p>` : ''}`;
        anterior = placar;
    } else if (cl.length && encerrado) campo.innerHTML = `<div class="campeao-vivo">${camisa(cl[0].nome)}<p>Campeão</p><h2>${esc(cl[0].nome)}</h2></div>`;
    else campo.innerHTML = '<p class="partida-info">Esperando a próxima partida.</p>';

    let h = `<section><h2 class="grupo">Classificação</h2><div class="card rolavel"><table class="tabela-classificacao"><thead><tr><th>Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead><tbody>
        ${cl.length ? cl.map(c => `<tr><td><span class="td-time">${camisa(c.nome)}${esc(c.nome)}</span></td><td class="pts">${esc(c.p)}</td><td>${esc(c.j)}</td><td>${esc(c.v)}</td><td>${esc(c.e)}</td><td>${esc(c.d)}</td><td>${esc(c.sg)}</td></tr>`).join('') : '<tr><td colspan="7">Ainda sem jogos.</td></tr>'}
        </tbody></table></div></section>`;
    h += `<section><h2 class="grupo">Resultados <span>${jogos.length || ''}</span></h2><div class="card">${jogos.length ? jogos.slice().reverse().map((j, i) => {
        const pen = j.ga === j.gb && (j.pa || j.pb), va = j.ga > j.gb || (pen && j.pa > j.pb), vb = j.gb > j.ga || (pen && j.pb > j.pa);
        return `<div class="jogo-linha"><span class="jogo-rod">${racha ? 'J' + (jogos.length - i) : 'R' + esc(j.r)}</span><span class="jogo-a ${va ? 'venceu' : ''}">${esc(j.a)}</span>
            <span class="jogo-meio"><span class="jogo-placar">${esc(j.ga)}<i>×</i>${esc(j.gb)}</span>${pen ? `<small class="jogo-pen">pên. ${esc(j.pa)} × ${esc(j.pb)}</small>` : ''}</span><span class="jogo-b ${vb ? 'venceu' : ''}">${esc(j.b)}</span></div>`;
    }).join('') : '<p class="subtext">Nenhum jogo terminou ainda.</p>'}</div></section>`;
    if (arts.length) {
        const max = Number(arts[0].gols) || 1;
        h += `<section><h2 class="grupo">Artilharia</h2><div class="card">${arts.slice(0, 10).map((a, i) => {
            const t = times.find(x => lista(x.jogadores).includes(a.nome));
            return `<div class="art-linha"><span class="art-pos">${i + 1}</span>${UI.camisa(UI.iniciais(a.nome), t ? { cor: cor(t.nome) } : null)}<span class="art-nome">${esc(a.nome)}<span class="barra-rank"><span style="width:${Math.max(6, Math.min(100, Math.round((Number(a.gols) || 0) / max * 100)))}%"></span></span></span><span class="art-gols">${esc(a.gols)}</span></div>`;
        }).join('')}</div></section>`;
    }
    if (times.length) h += `<section class="largo"><h2 class="grupo">Times</h2><div class="times-vivo">${times.map(t => `<article class="card"><h3>${camisa(t.nome)}${esc(t.nome)}</h3><p>${lista(t.jogadores).map(esc).join(', ')}</p></article>`).join('')}</div></section>`;
    $('conteudo').innerHTML = h;
}

const parar = (titulo, texto) => { $('status').textContent = 'Fora do ar'; $('titulo').textContent = titulo; $('conteudo').innerHTML = vazio('live', titulo, texto); };
if (codigo.length !== 8) parar('Link incompleto', 'Peça o link de novo para quem organiza o campeonato.');
else onValue(ref(db, 'ao_vivo/' + codigo), (snap) => {
    if (!snap.exists()) { parar('Sem transmissão', 'Este campeonato não está sendo compartilhado agora, ou o organizador encerrou o link.'); return; }
    desenhar(snap.val());
}, () => parar('Sem conexão', 'Confira sua internet. A página tenta de novo sozinha.'));
