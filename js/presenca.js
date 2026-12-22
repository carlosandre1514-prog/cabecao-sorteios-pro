// presenca.js — lista de presença por link (presenca.html?c=CODIGO). Quem tem o link responde sem criar conta.
import { db, ref, onValue, set, update, $, esc, codigo, entrarAnonimo, contar, ligarConvite, aplicarVisual, avisar, vazio } from './publica.js?v=76cb62fecc';

const chaveEu = 'cabecao_presenca_eu_' + codigo;
const lerEu = () => { try { return localStorage.getItem(chaveEu); } catch (e) { return null; } };
const gravarEu = v => { try { v ? localStorage.setItem(chaveEu, v) : localStorage.removeItem(chaveEu); } catch (e) { /* ignora */ } };
const ic = (n, c) => UI.icone(n, c);
const plural = (n, um, muitos) => n + ' ' + (n === 1 ? um : muitos);

let dados = null;      // presenca/<codigo>
let eu = lerEu();      // id do jogador escolhido neste aparelho
let trocando = false;  // digitando outro nome
let pessoas = [];
let pixAtual = '';

ligarConvite('presenca_cta');

// ---------- respostas ----------
async function responder(id, status, extra) {
    if (!dados || !dados.aberta) return;
    const atual = (dados.respostas || {})[id];
    // mantém o horário original enquanto continuar "vou" (não perde a vaga ao tocar de novo)
    const em = (atual && atual.status === 'vou' && status === 'vou') ? atual.em : Date.now();
    // convidado mudando a resposta: mantém o nome (senão ele some da lista)
    const manter = (atual && atual.convidado) ? { nome: atual.nome, convidado: true, goleiro: !!atual.goleiro } : {};
    if (atual && atual.paguei && status === 'vou') manter.paguei = atual.paguei;
    const u = await entrarAnonimo();
    if (!u) { avisar('Não consegui conectar. Confira a internet e tente de novo.', 'erro'); return; }
    if (atual && atual.removido) { avisar('O organizador tirou você desta lista. Fale com ele se for engano.', 'erro'); return; }
    if (atual && atual.uid && atual.uid !== u.uid) { avisar('Esse nome já respondeu por outro celular. Use o mesmo celular ou peça ao organizador para mudar.', 'erro'); return; }
    try {
        await set(ref(db, 'presenca/' + codigo + '/respostas/' + id), Object.assign({ status, em }, manter, extra || {}, { uid: u.uid }));
        contar('presenca_resposta', { status });
        avisar(status === 'vou' ? 'Presença confirmada!' : 'Resposta salva: você não vai.');
    } catch (e) {
        avisar('Não foi possível salvar. A lista pode ter sido fechada pelo organizador.', 'erro');
    }
}
// "Já paguei": o jogador avisa; só vira PAGO quando o organizador confirmar no app
async function marcarPaguei(id, sim) {
    if (!dados || !(dados.respostas || {})[id]) return;
    try {
        const u = await entrarAnonimo();
        if (!u) throw new Error('sem conexão');
        await update(ref(db, 'presenca/' + codigo + '/respostas/' + id), { paguei: sim ? Date.now() : null, uid: u.uid });
        if (sim) contar('presenca_paguei');
    } catch (e) { avisar('Não foi possível salvar. A lista pode ter sido fechada pelo organizador.', 'erro'); }
}

// ---------- Pix copia e cola + QR Code (gerados aqui no celular, padrão do Banco Central) ----------
function caixaPix(d, pessoa, nomeRacha) {
    const px = d.pix || {};
    pixAtual = !px.chave ? '' : Logica.montarPix({
        chave: px.chave, nome: px.nome, cidade: px.cidade, valor: px.valor,
        txid: codigo + String(pessoa.nome || '').replace(/[^A-Za-z0-9]/g, ''),   // aparece no extrato do organizador
        mensagem: nomeRacha + ' - ' + pessoa.nome
    });
    if (!pixAtual) return '';
    let qr = '';
    try { const q = qrcode(0, 'M'); q.addData(pixAtual); q.make(); qr = q.createDataURL(5, 2); } catch (e) { /* fica só o copia e cola */ }
    return `<div class="pix">
        ${qr ? `<img src="${qr}" alt="QR Code do Pix" width="132" height="132">` : ''}
        <div><small>Pix para ${esc(String(px.nome || '').toUpperCase())}</small>${px.valor ? `<strong>R$ ${Number(px.valor).toFixed(2).replace('.', ',')}</strong>` : '<strong>Valor combinado</strong>'}
        <p>No app do banco, escolha Pix Copia e Cola.</p></div>
        <button type="button" class="btn btn-primary" data-copiar-pix>${ic('copy')}<span>Copiar código Pix</span></button></div>`;
}
async function copiarPix(botao) {
    if (!pixAtual) return;
    let ok = false;
    try { await navigator.clipboard.writeText(pixAtual); ok = true; } catch (e) {
        const ta = document.createElement('textarea'); ta.value = pixAtual; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (e2) { /* ignora */ }
        ta.remove();
    }
    const txt = botao.querySelector('span'), antes = txt.textContent;
    txt.textContent = ok ? 'Copiado! Cole no app do banco' : 'Use o QR Code';
    setTimeout(() => { txt.textContent = antes; }, 2500);
    if (ok) contar('presenca_pix_copiado');
}

// ---------- desenho ----------
function htmlEu(d, r, meu, nomeRacha, fmtPrazo) {
    const resp = d.respostas || {}, vaga = r.confirmados.find(c => c.id === meu.id), fila = r.espera.findIndex(c => c.id === meu.id);
    const naoVai = resp[meu.id] && resp[meu.id].status === 'nao', tirado = naoVai && resp[meu.id].removido;
    const texto = vaga ? 'Você está confirmado' : fila >= 0 ? `Você é o ${fila + 1}º suplente` : tirado ? 'O organizador tirou você da lista' : naoVai ? 'Você marcou que não vai' : 'Você ainda não respondeu';
    const cobra = vaga && (d.prazo || d.pagamento || Object.keys(d.pagos || {}).length);
    let pag = '';
    if (cobra) pag = vaga.pago ? `<p class="pag ok">${ic('check')}<span><b>Pagamento confirmado</b> pelo organizador.</span></p>`
        : vaga.aConfirmar ? `<p class="pag espera">${ic('clock')}<span><b>Você avisou que pagou.</b> Falta o organizador confirmar.</span>${d.aberta ? '<button type="button" class="btn-texto" data-paguei="nao">Desfazer</button>' : ''}</p>`
        : `<div class="pagar"><p><b>Falta pagar${d.pagamento ? ':' : ''}</b> ${esc(d.pagamento || '')}${d.prazo ? `<small class="${vaga.atrasado ? 'neg' : ''}">Até ${esc(fmtPrazo(d.prazo))}</small>` : ''}</p>
            ${caixaPix(d, meu, nomeRacha)}
            ${d.aberta ? `<button type="button" class="btn btn-secondary" data-paguei="sim">${ic('check')}Já paguei</button>` : ''}</div>`;
    return `<section class="card eu ${vaga ? 'vou' : fila >= 0 ? 'espera' : naoVai ? 'nao' : ''}">
        <div class="eu-topo">${UI.camisa(UI.iniciais(meu.nome), { goleiro: meu.goleiro })}<div><h2>${esc(meu.nome)}</h2><p>${texto}</p></div></div>
        ${pag}
        ${d.aberta ? `<div class="dois-botoes"><button type="button" class="btn ${vaga || fila >= 0 ? 'btn-secondary' : 'btn-primary'}" data-resp="vou" ${vaga || fila >= 0 ? 'disabled' : ''}>${ic('check')}Vou</button>
            <button type="button" class="btn btn-secondary" data-resp="nao" ${naoVai ? 'disabled' : ''}>${ic('x')}Não vou</button></div>` : '<p class="subtext">A lista foi fechada. Fale com o organizador para mudar.</p>'}
        <button type="button" class="btn-texto" data-trocar>Não é você? Digitar outro nome</button></section>`;
}
function htmlEntrar(podeCancelar) {
    return `<section class="card entrar"><h2>Você vai?</h2>
        <div class="campo"><label for="meu-nome">Seu nome ou apelido</label>
            <input id="meu-nome" list="nomes-elenco" maxlength="40" autocomplete="off" enterkeyhint="done" aria-describedby="dica-nome">
            <datalist id="nomes-elenco">${pessoas.map(p => `<option value="${esc(p.nome)}">`).join('')}</datalist>
            <p id="dica-nome" class="dica" role="status"></p></div>
        <label id="linha-goleiro" class="hidden goleiro-op"><input type="checkbox" id="meu-goleiro" class="switch"><span>Sou goleiro</span></label>
        <div class="dois-botoes"><button type="button" class="btn btn-primary" data-digitado="vou">${ic('check')}Vou</button>
            <button type="button" class="btn btn-secondary" data-digitado="nao">${ic('x')}Não vou</button></div>
        <p class="dica">Seu nome aparece nesta lista para quem tem o link. Use só nome ou apelido, sem telefone nem documento. <a href="politica-privacidade.html">Privacidade</a></p>
        ${podeCancelar ? '<button type="button" class="btn-texto" data-cancelar>Cancelar</button>' : ''}</section>`;
}

function desenhar() {
    const d = dados;
    aplicarVisual(d.visual);
    const nomeRacha = (d.visual && d.visual.nome) || d.titulo || 'Lista do racha';
    document.title = nomeRacha + ' · Lista';
    $('titulo').textContent = nomeRacha;
    $('quando').textContent = [d.quando, d.times ? `${d.times} times de ${d.porTime} e goleiro` : ''].filter(Boolean).join(' · ');
    const r = Logica.resumirPresenca(d.jogadores, d.respostas, d.limite, { vagasGoleiro: d.vagasGoleiro, pagos: d.pagos, prazo: d.prazo, promovidos: d.promovidos });
    const fmtPrazo = ms => new Date(ms).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    pessoas = Object.values(d.jogadores || {}).filter(Boolean).map(j => ({ id: String(j.id), nome: String(j.nome), goleiro: !!j.g }))
        .concat(r.convidados.map(c => ({ id: c.id, nome: c.nome, goleiro: c.goleiro, convidado: true })));
    // convidado que o organizador colocou no elenco: passa a ser o jogador novo
    if (eu && !pessoas.some(p => p.id === eu) && d.migrados && d.migrados[eu]) { eu = String(d.migrados[eu]); gravarEu(eu); }
    const meu = pessoas.find(p => p.id === eu);
    if (eu && !meu) { eu = null; gravarEu(null); }

    // vagas em campo: cada camisa cheia é uma pessoa, cada contorno é uma vaga
    const lim = r.limite, vg = r.vagasGoleiro, doLinha = r.confirmados.filter(c => !c.goleiro), doGol = r.confirmados.filter(c => c.goleiro);
    const faltam = lim ? Math.max(0, lim - r.linhaConfirmados) : 0;
    const vaga = (p, gol) => `<li class="${p ? (p.id === eu ? 'sou-eu' : '') : 'livre'}">${UI.camisa(p ? UI.iniciais(p.nome) : '', { goleiro: gol, classe: gol || !p ? '' : 'clara' })}</li>`;
    const vagas = (l, total, gol) => l.map(p => vaga(p, gol)).join('') + Array.from({ length: Math.max(0, Math.min(total - l.length, 40)) }, () => vaga(null, gol)).join('');
    $('vagas').innerHTML = `<div class="contagem"><p><strong>${r.linhaConfirmados}</strong>${lim ? `<span>de ${lim}<br>na linha</span>` : '<span>na<br>linha</span>'}</p><p><strong>${r.goleirosConfirmados}</strong><span>${vg ? `de ${vg}<br>` : ''}goleiros</span></p></div>
        <ul class="vagas" aria-hidden="true">${vagas(doGol, vg || 0, true)}${vagas(doLinha, lim || 0, false)}</ul>
        <p class="faltam">${!d.aberta ? `${ic('lock')}Lista fechada` : !lim ? 'Sem limite de vagas' : faltam ? `${faltam === 1 ? 'Falta 1 vaga' : `Faltam ${faltam} vagas`} na linha` : 'Linha completa: quem confirmar agora entra como suplente'}</p>`;

    let h = meu && !trocando ? htmlEu(d, r, meu, nomeRacha, fmtPrazo) : d.aberta ? htmlEntrar(trocando && meu) : '';
    if (!meu && (d.pagamento || d.prazo)) h += `<section class="card"><h2>Pagamento</h2>${d.pagamento ? `<p>${esc(d.pagamento)}</p>` : ''}
        ${d.prazo ? `<p class="subtext">Até ${esc(fmtPrazo(d.prazo))}. Quem não pagar pode perder a vaga para o suplente.</p>` : ''}
        ${d.pix && d.pix.chave ? '<p class="subtext">Confirme sua presença para ver o QR Code e o Pix copia e cola.</p>' : ''}</section>`;

    // listas (neutro nos pagamentos: a lista é pública e não expõe quem está atrasado)
    const temPag = !!(d.prazo || d.pagamento || Object.keys(d.pagos || {}).length);
    const tag = p => p.pago === undefined || !temPag ? (p.convidado ? '<span class="selo">convidado</span>' : '')
        : p.pago ? '<span class="selo bom">pago</span>' : p.aConfirmar ? '<span class="selo aviso">a confirmar</span>' : '<span class="selo">a pagar</span>';
    const linha = (p, i) => `<li class="${p.id === eu ? 'sou-eu' : ''}"><span class="pos">${i + 1}</span>${UI.camisa(UI.iniciais(p.nome), { goleiro: p.goleiro })}<b>${esc(p.nome)}</b>${tag(p)}</li>`;
    const bloco = (titulo, l, extra) => (l.length ? `<h2 class="grupo">${titulo} <span>${l.length}</span></h2>${extra || ''}<ol class="card pessoas">${l.map(linha).join('')}</ol>` : '');
    h += bloco('Goleiros', doGol) + bloco('Linha', doLinha) + bloco('Suplentes', r.espera, '<p class="subtext">Se alguém desistir ou não pagar, o primeiro entra.</p>');
    if (!r.confirmados.length) h += vazio('users', 'Ninguém confirmou ainda', 'Seja a primeira pessoa da lista.');
    const nomes = (titulo, l) => (l.length ? `<h2 class="grupo">${titulo} <span>${l.length}</span></h2><p class="nomes">${l.map(p => esc(p.nome) + (p.removido ? ' (retirado)' : '')).join(', ')}</p>` : '');
    h += nomes('Não vão', r.naoVao) + nomes('Sem resposta', r.semResposta);

    const campo = $('meu-nome');
    const antes = campo ? { nome: campo.value, gol: $('meu-goleiro').checked, foco: document.activeElement === campo } : null;
    $('conteudo').innerHTML = h;
    if (antes && $('meu-nome')) {
        $('meu-nome').value = antes.nome; $('meu-goleiro').checked = antes.gol;
        if (antes.foco) $('meu-nome').focus();
    }
    atualizarDica();
}

// mostra se o nome digitado já está na lista (evita nome repetido) ou se entra como convidado
function atualizarDica() {
    const campo = $('meu-nome'), dica = $('dica-nome');
    if (!campo || !dica) return;
    const nome = campo.value.trim(), achou = Logica.acharPorNome(pessoas, nome);
    $('linha-goleiro').classList.toggle('hidden', !nome || !!achou);
    dica.classList.toggle('ok', !!achou);
    dica.textContent = !nome ? '' : achou ? `Você está no elenco: ${achou.nome}` : 'Nome novo: você entra como convidado.';
}
async function enviarDigitado(status, botao) {
    const nome = ($('meu-nome').value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!nome) { $('meu-nome').focus(); $('dica-nome').textContent = 'Digite seu nome primeiro.'; return; }
    botao.disabled = true;
    const achou = Logica.acharPorNome(pessoas, nome), gol = !!$('meu-goleiro').checked;
    eu = achou ? achou.id : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    gravarEu(eu); trocando = false;
    await responder(eu, status, achou ? null : { nome, convidado: true, goleiro: gol });
    botao.disabled = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('conteudo').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !dados) return;
    if (b.dataset.digitado) return enviarDigitado(b.dataset.digitado, b);
    if (b.hasAttribute('data-copiar-pix')) return copiarPix(b);
    if (b.dataset.paguei && eu) { b.disabled = true; await marcarPaguei(eu, b.dataset.paguei === 'sim'); return desenhar(); }
    if (b.dataset.resp && eu) { b.disabled = true; await responder(eu, b.dataset.resp); return desenhar(); }
    if (b.hasAttribute('data-trocar')) { trocando = true; desenhar(); $('meu-nome').focus(); }
    if (b.hasAttribute('data-cancelar')) { trocando = false; desenhar(); }
});
$('conteudo').addEventListener('input', (e) => { if (e.target.id === 'meu-nome') atualizarDica(); });
$('conteudo').addEventListener('keydown', (e) => {
    if (e.target.id === 'meu-nome' && e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('[data-digitado="vou"]'); if (b) b.click(); }
});

const parar = (titulo, texto) => { $('titulo').textContent = titulo; $('quando').textContent = ''; $('vagas').innerHTML = ''; $('conteudo').innerHTML = vazio('link', titulo, texto); };
if (codigo.length !== 8) parar('Link incompleto', 'Peça o link de novo para quem organiza o racha.');
else {
    contar('presenca_visita');
    onValue(ref(db, 'presenca/' + codigo), (snap) => {
        if (!snap.exists()) { parar('Lista encerrada', 'Esta lista não existe mais, ou o organizador encerrou o link.'); return; }
        dados = snap.val();
        desenhar();
    }, () => parar('Sem conexão', 'Confira sua internet. A página tenta de novo sozinha.'));
}
