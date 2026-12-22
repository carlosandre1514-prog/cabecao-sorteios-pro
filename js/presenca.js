// presenca.js — lista de presença por link (presenca.html?c=CODIGO). Quem tem o link responde sem criar conta.
import { db, ref, onValue, set, update, $, esc, codigo, entrarAnonimo, contar, ligarConvite, aplicarVisual, avisar, vazio } from './publica.js?v=35609555ff';

const chaveEu = 'cabecao_presenca_eu_' + codigo;
const lerEu = () => { try { return localStorage.getItem(chaveEu); } catch (e) { return null; } };
const gravarEu = v => { try { v ? localStorage.setItem(chaveEu, v) : localStorage.removeItem(chaveEu); } catch (e) { /* ignora */ } };
const ic = (n, c) => UI.icone(n, c);
const plural = (n, um, muitos) => n + ' ' + (n === 1 ? um : muitos);

let dados = null;      // presenca/<codigo>
let eu = lerEu();      // id do jogador escolhido neste aparelho
let trocando = false;  // escolhendo outro nome
let passo = 'nomes';   // nomes (escolher no elenco) | confirmar (é este mesmo?) | novo (não está no elenco)
let escolhido = null, busca = '', enviando = false;
let pessoas = [];
let pixAtual = '';

ligarConvite('presenca_cta');

// ---------- respostas ----------
async function responder(id, status, extra) {
    if (!dados || !dados.aberta) return false;
    const atual = (dados.respostas || {})[id];
    // mantém o horário original enquanto continuar "vou" (não perde a vaga ao tocar de novo)
    const em = (atual && atual.status === 'vou' && status === 'vou') ? atual.em : Date.now();
    // convidado mudando a resposta: mantém o nome (senão ele some da lista)
    const manter = (atual && atual.convidado) ? { nome: atual.nome, convidado: true, goleiro: !!atual.goleiro } : {};
    if (atual && atual.paguei && status === 'vou') manter.paguei = atual.paguei;
    // quando a pessoa autorizou o uso do nome (a primeira vez vale)
    manter.aceite = (atual && atual.aceite) || Date.now();
    const u = await entrarAnonimo();
    if (!u) { avisar('Não consegui conectar. Confira a internet e tente de novo.', 'erro'); return false; }
    if (atual && atual.removido) { avisar('O organizador tirou você desta lista. Fale com ele se for engano.', 'erro'); return false; }
    if (atual && atual.uid && atual.uid !== u.uid) { avisar('Esse nome já respondeu por outro celular. Use o mesmo celular ou peça ao organizador para mudar.', 'erro'); return false; }
    try {
        const onde = ref(db, 'presenca/' + codigo + '/respostas/' + id), resposta = Object.assign({ status, em }, manter, extra || {}, { uid: u.uid });
        // banco ainda com as regras antigas não conhece "aceite": confirma do mesmo jeito, sem ele
        await set(onde, resposta).catch(() => { const { aceite, ...resto } = resposta; return set(onde, resto); });
        dados.respostas = Object.assign({}, dados.respostas, { [id]: resposta });   // já vale na tela, antes de o banco responder
        contar('presenca_resposta', { status });
        avisar(status === 'vou' ? 'Presença confirmada!' : 'Resposta salva: você não vai.');
        return true;
    } catch (e) {
        avisar('Não foi possível salvar. A lista pode ter sido fechada pelo organizador.', 'erro');
        return false;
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
        <button type="button" class="btn-texto" data-trocar>Não é você? Escolher outro nome</button></section>`;
}
const PRIVACIDADE = '<a href="politica-privacidade.html">Privacidade</a>';
// quem já respondeu por outro celular não pode ser escolhido de novo
const ocupado = (p) => { const a = (dados.respostas || {})[p.id]; return !!(a && a.uid && p.id !== eu); };
const doElenco = () => pessoas.filter(p => !p.convidado).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
function htmlNomes() {
    const alvo = Logica.normalizarNome(busca), l = doElenco().filter(p => !alvo || Logica.normalizarNome(p.nome).includes(alvo));
    return l.length ? l.map(p => {
        const a = (dados.respostas || {})[p.id], sit = !a || !a.status ? '' : a.status === 'vou' ? 'Já confirmou' : 'Não vai';
        return `<li><button type="button" class="nome-op" data-nome="${esc(p.id)}" ${ocupado(p) ? 'disabled' : ''}>${UI.camisa(UI.iniciais(p.nome), { goleiro: p.goleiro })}<span><b>${esc(p.nome)}</b>${sit ? `<small>${sit}</small>` : ''}</span></button></li>`;
    }).join('') : '<li class="sem-nome">Não achei esse nome no elenco.</li>';
}
function htmlEntrar(podeCancelar) {
    const cancelar = podeCancelar ? '<button type="button" class="btn-texto" data-cancelar>Cancelar</button>' : '', total = doElenco().length;
    const botoes = `<div class="dois-botoes"><button type="button" class="btn btn-primary" data-confirmar="vou">${ic('check')}Vou</button><button type="button" class="btn btn-secondary" data-confirmar="nao">${ic('x')}Não vou</button></div>`;
    const p = passo === 'confirmar' && pessoas.find(x => x.id === escolhido);
    if (p) return `<section class="card entrar"><div class="eu-topo">${UI.camisa(UI.iniciais(p.nome), { goleiro: p.goleiro })}<div><h2>${esc(p.nome)}</h2><p>Você vai?</p></div></div>
        ${botoes}
        <p class="dica">Ao confirmar, você autoriza que seu nome apareça nesta lista, no sorteio dos times e no placar deste racha, para quem tem o link. ${PRIVACIDADE}</p>
        <button type="button" class="btn-texto" data-passo="nomes">Não sou eu, voltar aos nomes</button></section>`;
    if (passo === 'novo' || !total) return `<section class="card entrar"><h2>${total ? 'Novo no racha' : 'Você vai?'}</h2>
        <div class="campo"><label for="meu-nome">Seu nome ou apelido</label>
            <input id="meu-nome" maxlength="40" autocomplete="off" enterkeyhint="done" aria-describedby="dica-nome">
            <p id="dica-nome" class="dica" role="status"></p></div>
        <label class="goleiro-op"><input type="checkbox" id="meu-goleiro"><span>Sou goleiro</span></label>
        <label class="goleiro-op autoriza"><input type="checkbox" id="meu-aceite"><span>Autorizo usar meu nome nesta lista, no sorteio dos times e no placar deste racha.</span></label>
        <p class="dica erro-aceite hidden" id="erro-aceite" role="alert">Marque a autorização para entrar na lista.</p>
        ${botoes}
        <p class="dica">Quem tem o link vê o seu nome. Não coloque telefone nem documento. Para tirar, fale com o organizador. ${PRIVACIDADE}</p>
        ${total ? '<button type="button" class="btn-texto" data-passo="nomes">Voltar aos nomes</button>' : cancelar}</section>`;
    return `<section class="card entrar"><h2>Qual é o seu nome?</h2><p class="subtext">Toque no seu nome para confirmar a presença.</p>
        ${total > 10 ? `<div class="busca-nome">${ic('search')}<input type="search" id="busca-nome" value="${esc(busca)}" placeholder="Buscar meu nome" aria-label="Buscar meu nome" autocomplete="off" maxlength="40"></div>` : ''}
        <ul class="nomes-grade" id="nomes-grade">${htmlNomes()}</ul>
        <button type="button" class="btn btn-secondary novo-racha" data-passo="novo">${ic('plus')}Sou novo no racha</button>${cancelar}</section>`;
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
    if (eu && !meu && !enviando) { eu = null; gravarEu(null); }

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
    const tag = p => p.pago === undefined || !temPag ? (p.convidado ? '<span class="selo">novo</span>' : '')
        : p.pago ? '<span class="selo bom">pago</span>' : p.aConfirmar ? '<span class="selo aviso">a confirmar</span>' : '<span class="selo">a pagar</span>';
    const linha = (p, i) => `<li class="${p.id === eu ? 'sou-eu' : ''}"><span class="pos">${i + 1}</span>${UI.camisa(UI.iniciais(p.nome), { goleiro: p.goleiro })}<b>${esc(p.nome)}</b>${tag(p)}</li>`;
    const bloco = (titulo, l, extra) => (l.length ? `<h2 class="grupo">${titulo} <span>${l.length}</span></h2>${extra || ''}<ol class="card pessoas">${l.map(linha).join('')}</ol>` : '');
    h += bloco('Goleiros', doGol) + bloco('Linha', doLinha) + bloco('Suplentes', r.espera, '<p class="subtext">Se alguém desistir ou não pagar, o primeiro entra.</p>');
    if (!r.confirmados.length) h += vazio('users', 'Ninguém confirmou ainda', 'Seja a primeira pessoa da lista.');
    const nomes = (titulo, l) => (l.length ? `<h2 class="grupo">${titulo} <span>${l.length}</span></h2><p class="nomes">${l.map(p => esc(p.nome) + (p.removido ? ' (retirado)' : '')).join(', ')}</p>` : '');
    h += nomes('Não vão', r.naoVao) + nomes('Sem resposta', r.semResposta);

    // chegou resposta de outra pessoa no meio: não perde o que estava sendo digitado
    const campo = $('meu-nome'), focoBusca = document.activeElement && document.activeElement.id === 'busca-nome';
    const antes = campo ? { nome: campo.value, gol: $('meu-goleiro').checked, sim: $('meu-aceite').checked, foco: document.activeElement === campo } : null;
    $('conteudo').innerHTML = h;
    if (antes && $('meu-nome')) {
        $('meu-nome').value = antes.nome; $('meu-goleiro').checked = antes.gol; $('meu-aceite').checked = antes.sim;
        if (antes.foco) $('meu-nome').focus();
    }
    if (focoBusca && $('busca-nome')) { const b = $('busca-nome'); b.focus(); try { b.setSelectionRange(b.value.length, b.value.length); } catch (e) { /* ok */ } }
    atualizarDica();
}

// nome novo igual a um que já existe: do elenco, oferece escolher; de outra pessoa nova, pede para diferenciar
function atualizarDica() {
    const campo = $('meu-nome'), dica = $('dica-nome');
    if (!campo || !dica) return;
    const achou = Logica.acharPorNome(pessoas, campo.value.trim());
    dica.innerHTML = !achou ? '' : achou.convidado || ocupado(achou) ? 'Esse nome já está na lista. Coloque o sobrenome ou um apelido.' : `Esse nome já está no elenco. <button type="button" class="btn-texto" data-nome="${esc(achou.id)}">Sou eu</button>`;
}
function irPara(p) {
    passo = p; if (p === 'nomes') busca = '';
    desenhar();
    const topo = $('conteudo').querySelector('.entrar'); if (topo) window.scrollTo({ top: Math.max(0, topo.getBoundingClientRect().top + scrollY - 16), behavior: 'smooth' });
    if (p === 'novo') $('meu-nome').focus({ preventScroll: true });
}
async function confirmar(status, botao) {
    let id = escolhido, extra = null;
    if ($('meu-nome')) {
        const nome = $('meu-nome').value.trim().replace(/\s+/g, ' ').slice(0, 40);
        if (!nome) { $('meu-nome').focus(); $('dica-nome').textContent = 'Escreva seu nome primeiro.'; return; }
        if (Logica.acharPorNome(pessoas, nome)) { atualizarDica(); $('meu-nome').focus(); return; }
        $('erro-aceite').classList.toggle('hidden', $('meu-aceite').checked);
        if (!$('meu-aceite').checked) { $('meu-aceite').focus(); return; }
        id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        extra = { nome, convidado: true, goleiro: !!$('meu-goleiro').checked };
    }
    if (!id) return;
    botao.disabled = true; enviando = true;
    const ok = await responder(id, status, extra);
    enviando = false;
    if (!ok) { botao.disabled = false; return; }
    eu = id; gravarEu(eu); trocando = false; passo = 'nomes'; escolhido = null; busca = '';
    desenhar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('conteudo').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !dados) return;
    if (b.dataset.confirmar) return confirmar(b.dataset.confirmar, b);
    if (b.dataset.nome) { escolhido = b.dataset.nome; return irPara('confirmar'); }
    if (b.dataset.passo) return irPara(b.dataset.passo);
    if (b.hasAttribute('data-copiar-pix')) return copiarPix(b);
    if (b.dataset.paguei && eu) { b.disabled = true; await marcarPaguei(eu, b.dataset.paguei === 'sim'); return desenhar(); }
    if (b.dataset.resp && eu) { b.disabled = true; await responder(eu, b.dataset.resp); return desenhar(); }
    if (b.hasAttribute('data-trocar')) { trocando = true; return irPara('nomes'); }
    if (b.hasAttribute('data-cancelar')) { trocando = false; desenhar(); }
});
$('conteudo').addEventListener('input', (e) => {
    if (e.target.id === 'meu-nome') atualizarDica();
    if (e.target.id === 'meu-aceite') $('erro-aceite').classList.add('hidden');
    if (e.target.id === 'busca-nome') { busca = e.target.value; $('nomes-grade').innerHTML = htmlNomes(); }
});
$('conteudo').addEventListener('keydown', (e) => {
    if (e.target.id === 'meu-nome' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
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
