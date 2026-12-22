    // --- 5. ABA CAMPEONATO & SELETOR DE MODOS ---
    const btnIniciarCamp = document.getElementById('btn-iniciar-campeonato');
    if (btnIniciarCamp) {
        btnIniciarCamp.addEventListener('click', async () => {
            if (sorteioAtual.length < 2) {
                await mostrarAlerta('Realize o sorteio dos times primeiro!', '🏆 CAMPEONATO');
                return;
            }

            // sortear de novo NÃO mexe no campeonato em andamento; só "Iniciar" substitui
            const emAndamento = timesSorteados.length > 0 && (partidas.some(p => p.finalizada) || partidasRachaHistorico.length > 0);
            if (emAndamento) {
                const ok = await mostrarConfirmacao('Já existe um campeonato em andamento. Iniciar um novo substitui o atual (sem salvar no histórico). Continuar?', '⚠️ SUBSTITUIR CAMPEONATO');
                if (!ok) return;
            }
            timesSorteados = sorteioAtual.map(Logica.normalizarTime);
            partidasRachaHistorico = [];
            placarRacha = { a: 0, b: 0 };
            tipoDesempateRacha = null;
            
            // novo campeonato: o contador de sorteios recomeça
            contadorSorteios = 0;

            inicializarClassificacao();
            if (modoJogoAtual === 'todos-contra-todos') {
                gerarTabelaTodosContraTodos();
            } else {
                iniciarModoRachaLivre(true);
            }
            
            artilharia = {};
            partidaAtualIndex = 0;

            // grava o campeonato já no início (se o app fechar, ele volta daqui)
            salvarCampeonatoAtivo();
            if (window.Metricas) Metricas.evento('campeonato_iniciado');

            if (window.UI) UI.fecharSheet('resultado-sorteio');
            irParaAba('tab-campeonato');
        });
    }

    function gerarTabelaTodosContraTodos() {
        partidas = Logica.gerarPartidas(timesSorteados);
    }

    function iniciarModoRachaLivre(resetar = false) {
        if (resetar) {
            partidasRachaHistorico = [];
            placarRacha = { a: 0, b: 0 };
            if (timesSorteados.length >= 2) {
                timeEmCampoA = timesSorteados[0];
                timeEmCampoB = timesSorteados[1];
                filaTimes = timesSorteados.slice(2);
            }
        }
    }

    function inicializarClassificacao() {
        classificacao = Logica.novaClassificacao(timesSorteados);
    }

    // garante uma linha na tabela para cada time (dados antigos/incompletos)
    function garantirClassificacao() {
        const base = Logica.novaClassificacao(timesSorteados);
        Object.keys(base).forEach(k => { if (!classificacao[k]) classificacao[k] = base[k]; });
    }

    function renderizarCampeonato() {
        const temJogo = timesSorteados.length >= 2;
        const vazio = document.getElementById('jogo-vazio'), conteudo = document.getElementById('jogo-conteudo');
        if (vazio) vazio.classList.toggle('hidden', temJogo);
        if (conteudo) conteudo.classList.toggle('hidden', !temJogo);
        renderizarSeletorModoDisputa();
        renderizarTabela();

        if (modoJogoAtual === 'todos-contra-todos') {
            renderizarPartidaAtualTodosContraTodos();
            renderizarConfrontosEncerrados();
        } else {
            renderizarPartidaAtualRachaLivre();
            renderizarConfrontosEncerradosRacha();
        }
        renderizarArtilharia();
    }

    let seletorModoLigado = false;
    function renderizarSeletorModoDisputa() {
        const sel = document.getElementById('select-modo-disputa');
        const selo = document.getElementById('selo-modo');
        if (selo) selo.textContent = modoJogoAtual === 'racha-livre' ? 'Racha livre' : 'Tabela';
        if (!sel) return;
        sel.value = modoJogoAtual;
        if (seletorModoLigado) return;
        seletorModoLigado = true;
        sel.addEventListener('change', async (e) => {
            const novoModo = e.target.value;
            if (novoModo === modoJogoAtual) return;
            const temResultados = partidas.some(p => p.finalizada) || partidasRachaHistorico.length > 0 || Object.keys(artilharia).length > 0;
            if (temResultados) {
                const ok = await mostrarConfirmacao('Os resultados e a artilharia deste campeonato serão apagados.', 'Trocar o modo de disputa?', { ok: 'Trocar', perigo: true });
                if (!ok) { e.target.value = modoJogoAtual; return; }
            }
            modoJogoAtual = novoModo;
            partidas = [];
            partidaAtualIndex = 0;
            artilharia = {};
            partidasRachaHistorico = [];
            placarRacha = { a: 0, b: 0 };
            tipoDesempateRacha = null;
            inicializarClassificacao();
            if (modoJogoAtual === 'racha-livre') iniciarModoRachaLivre(true);
            else if (timesSorteados.length >= 2) gerarTabelaTodosContraTodos();
            salvarCampeonatoAtivo();
            renderizarCampeonato();
            if (window.UI) UI.fecharSheet('sheet-jogo-opcoes');
            toast(modoJogoAtual === 'racha-livre' ? 'Modo racha livre' : 'Modo tabela');
        });
    }

    function renderizarTabela() {
        const body = document.getElementById('body-classificacao');
        if (!body) return;
        body.innerHTML = '';

        const listaClass = Logica.ordenarClassificacao(Object.values(classificacao));

        listaClass.forEach(c => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span class="td-time">${camisaTime(c)}${escapeHtml(c.nome)}</span></td>
                <td class="pts">${c.p}</td>
                <td>${c.j}</td>
                <td>${c.v}</td>
                <td>${c.e}</td>
                <td>${c.d}</td>
                <td>${c.gp}</td>
                <td>${c.sg}</td>
            `;
            body.appendChild(tr);
        });
    }

    // ---------- GOLS: um toque em "Gol", um toque em quem fez ----------
    // Os autores ficam na própria partida ({ lado: 'a'|'b', nome }), aparecem embaixo do time no
    // placar e somam na artilharia. Tirar um gol desfaz também o gol do último autor daquele lado.
    function mudarArtilharia(nome, d) {
        const chave = Logica.chaveSegura(nome), v = (artilharia[chave] || 0) + d;
        if (v > 0) artilharia[chave] = v; else delete artilharia[chave];
    }
    // partida = { golsA, golsB, autores } (tabela) ou o placar do racha livre
    function ligarGols(partida, times, inputs, aoMudar) {
        partida.autores = comoLista(partida.autores);
        const box = document.getElementById('painel-partida-atual');
        const desenharAutores = () => ['a', 'b'].forEach(l => {
            const el = document.getElementById('autores-' + l);
            if (!el) return;
            const conta = {};
            partida.autores.filter(x => x.lado === l && x.nome).forEach(x => { conta[x.nome] = (conta[x.nome] || 0) + 1; });
            el.textContent = Object.entries(conta).map(([n, q]) => n + (q > 1 ? ' ' + q : '')).join(', ');
        });
        const mudar = (lado, d, autor) => {
            const el = inputs[lado], antes = parseInt(el.value, 10) || 0, novo = Math.max(0, antes + d);
            if (novo === antes) return;
            el.value = novo;
            if (d > 0) { partida.autores.push({ lado, nome: autor || '' }); if (autor) mudarArtilharia(autor, 1); }
            else {
                const i = partida.autores.map(x => x.lado).lastIndexOf(lado);
                if (i >= 0) { const [x] = partida.autores.splice(i, 1); if (x.nome) mudarArtilharia(x.nome, -1); }
            }
            el.classList.remove('bateu'); void el.offsetWidth; el.classList.add('bateu');
            el.dispatchEvent(new Event('input', { bubbles: true }));
            desenharAutores();
            aoMudar();
            renderizarArtilharia();
        };
        box.querySelectorAll('[data-gol]').forEach(b => b.addEventListener('click', () => escolherArtilheiro(times()[b.dataset.gol], (nome) => { mudar(b.dataset.gol, 1, nome); toast(nome ? `Gol de ${nome}` : 'Gol!'); })));
        box.querySelectorAll('[data-tirar-gol]').forEach(b => b.addEventListener('click', () => mudar(b.dataset.tirarGol, -1)));
        desenharAutores();
    }
    function escolherArtilheiro(time, aoEscolher) {
        const cor = corDoTime(time);
        const m = abrirModalHtml(`<h2>Quem fez o gol?</h2>
            <p class="dica-painel">${escapeHtml(time.nome)}</p>
            <div class="figurinhas marcadores">${time.jogadores.map((j, i) => `<button type="button" class="figurinha" data-autor="${i}">${UI.camisa(UI.iniciais(j.nome), j.isGoleiro ? { goleiro: true } : { cor })}<b>${escapeHtml(j.nome)}</b></button>`).join('')}</div>
            <button type="button" class="btn btn-secondary" data-autor="-1" style="width:100%;margin-top:14px">Gol contra ou não sei quem foi</button>`);
        m.addEventListener('click', (e) => {
            const b = e.target.closest('[data-autor]');
            if (!b) return;
            const j = time.jogadores[Number(b.dataset.autor)];
            m.remove();
            aoEscolher(j ? j.nome : '');
        });
    }
    // os dois times e os números grandes no meio; serve para os dois modos de disputa
    function htmlPlacar(ta, tb, ga, gb, ids, trocar) {
        const lado = (l, t) => `<div class="time-placar">${camisaTime(t, 'cm-' + l)}${trocar ? trocar(l) : `<p class="time-nome">${escapeHtml(t.nome)}</p>`}<p class="autores" id="autores-${l}"></p></div>`;
        const botoes = (l, t) => `<div class="gol-botoes"><button type="button" class="gol-menos" data-tirar-gol="${l}" aria-label="Tirar um gol de ${escapeHtml(t.nome)}">${UI.icone('minus')}</button><button type="button" class="gol-mais" data-gol="${l}" aria-label="Gol de ${escapeHtml(t.nome)}">${UI.icone('ball')}Gol</button></div>`;
        return `<div class="placar-box">${lado('a', ta)}
                <div class="placar-num"><input type="number" id="${ids[0]}" value="${ga || 0}" min="0" readonly tabindex="-1" aria-label="Gols do time da esquerda"><span class="placar-x">×</span><input type="number" id="${ids[1]}" value="${gb || 0}" min="0" readonly tabindex="-1" aria-label="Gols do time da direita"></div>
                ${lado('b', tb)}</div>
            <div class="gol-linha">${botoes('a', ta)}${botoes('b', tb)}</div>`;
    }

    // --- MODO 1: TODOS CONTRA TODOS ---
    function renderizarPartidaAtualTodosContraTodos() {
        const container = document.getElementById('painel-partida-atual');
        if (!container) return;

        if (timesSorteados.length < 2) {
            container.innerHTML = '';
            return;
        }

        if (partidas.length === 0) {
            container.innerHTML = `
                <p class="dica-painel">Ainda não há jogos neste campeonato.</p>
                <button type="button" id="btn-gerar-tabela-direto" class="btn btn-primary">Gerar os confrontos</button>
            `;
            document.getElementById('btn-gerar-tabela-direto')?.addEventListener('click', () => {
                gerarTabelaTodosContraTodos();
                inicializarClassificacao();
                partidaAtualIndex = 0;
                salvarCampeonatoAtivo();
                renderizarCampeonato();
            });
            return;
        }

        // acabou o turno: os confrontos continuam (novo turno) até você finalizar o campeonato
        // aponta sempre para um jogo que ainda não foi jogado
        if (!partidas[partidaAtualIndex] || partidas[partidaAtualIndex].finalizada) {
            const pendente = partidas.findIndex(x => !x.finalizada);
            partidaAtualIndex = pendente === -1 ? partidas.length : pendente;
        }
        if (partidaAtualIndex >= partidas.length) {
            const novos = Logica.proximoTurno(timesSorteados, partidas);
            if (!novos.length) return;
            partidas = partidas.concat(novos);
            partidaAtualIndex = partidas.findIndex(x => !x.finalizada);
            salvarCampeonatoAtivo();
            toast(`Começou o ${novos[0].turno}º turno`);
            renderizarCampeonato();
            return;
        }

        const p = partidas[partidaAtualIndex];

        const opcoes = (sel) => timesSorteados.map(t => `<option value="${t.id}" ${t.id === sel.id ? 'selected' : ''}>${escapeHtml(t.nome)}</option>`).join('');

        container.innerHTML = `
            <p class="partida-info">Rodada ${p.rodada}${p.turno > 1 ? ` · ${p.turno}º turno` : ''}</p>
            ${htmlPlacar(p.timeA, p.timeB, p.golsA, p.golsB, ['gols-a', 'gols-b'], l => `<select id="select-mudar-time-${l}" aria-label="Time da ${l === 'a' ? 'esquerda' : 'direita'}">${opcoes(l === 'a' ? p.timeA : p.timeB)}</select>`)}
            <div id="box-penaltis" class="penaltis-box hidden">
                <p>Empate: quem ganhou nos pênaltis?</p>
                <div class="penaltis-linha">
                    <label id="lbl-pen-a" for="pen-a">${escapeHtml(p.timeA.nome)}</label>
                    <input type="number" id="pen-a" value="0" min="0" inputmode="numeric">
                    <span class="placar-x">×</span>
                    <input type="number" id="pen-b" value="0" min="0" inputmode="numeric">
                    <label id="lbl-pen-b" for="pen-b">${escapeHtml(p.timeB.nome)}</label>
                </div>
            </div>
            <button type="button" id="btn-finalizar-partida" class="btn btn-cal">Encerrar partida</button>
        `;

        // trocar os times do confronto: redesenha com as camisas e os nomes certos
        ['a', 'b'].forEach(l => document.getElementById('select-mudar-time-' + l)?.addEventListener('change', (e) => {
            const novo = timesSorteados.find(t => t.id === parseInt(e.target.value, 10));
            if (!novo) return;
            if (l === 'a') p.timeA = novo; else p.timeB = novo;
            salvarCampeonatoAtivo();
            renderizarPartidaAtualTodosContraTodos();
        }));

        const inputA = document.getElementById('gols-a');
        const inputB = document.getElementById('gols-b');
        const boxPenaltis = document.getElementById('box-penaltis');
        const checarEmpate = () => boxPenaltis.classList.toggle('hidden', !(parseInt(inputA.value, 10) === parseInt(inputB.value, 10) && (parseInt(inputA.value, 10) > 0 || pediuEncerrar)));
        let pediuEncerrar = false;   // 0 × 0 só pede pênaltis quando toca em encerrar
        inputA.addEventListener('input', checarEmpate);
        inputB.addEventListener('input', checarEmpate);
        // cada gol já vai para o estado, é salvo e aparece no link ao vivo
        ligarGols(p, () => ({ a: p.timeA, b: p.timeB }), { a: inputA, b: inputB }, () => {
            p.golsA = parseInt(inputA.value, 10) || 0;
            p.golsB = parseInt(inputB.value, 10) || 0;
            salvarCampeonatoAtivo();
        });
        checarEmpate();

        const btnFinPartida = document.getElementById('btn-finalizar-partida');
        if (btnFinPartida) {
            btnFinPartida.addEventListener('click', async () => {
                if (p.timeA.id === p.timeB.id) {
                    toast('Escolha dois times diferentes.', 'erro');
                    return;
                }

                const gA = parseInt(inputA.value) || 0;
                const gB = parseInt(inputB.value) || 0;

                let pA = 0, pB = 0;
                if (gA === gB) {
                    const elPenA = document.getElementById('pen-a');
                    const elPenB = document.getElementById('pen-b');
                    pA = elPenA ? (parseInt(elPenA.value) || 0) : 0;
                    pB = elPenB ? (parseInt(elPenB.value) || 0) : 0;
                    if (pA === pB) {
                        pediuEncerrar = true; checarEmpate();
                        toast('Empate: marque o placar dos pênaltis.', 'erro');
                        return;
                    }
                }

                p.golsA = gA;
                p.golsB = gB;
                p.penaltisA = pA;
                p.penaltisB = pB;

                garantirClassificacao();
                Logica.aplicarResultado(classificacao, p.timeA.id, p.timeB.id, gA, gB, pA, pB);

                p.finalizada = true;
                partidaAtualIndex++;
                salvarCampeonatoAtivo();
                renderizarCampeonato();
            });
        }
    }

    // --- MODO 2: RACHA LIVRE ---
    function renderizarPartidaAtualRachaLivre() {
        const container = document.getElementById('painel-partida-atual');
        if (!container) return;

        if (!timeEmCampoA || !timeEmCampoB) {
            container.innerHTML = '<p class="subtext">Defina os times sorteados para começar o Racha Livre.</p>';
            return;
        }

        container.innerHTML = `
            ${htmlPlacar(timeEmCampoA, timeEmCampoB, placarRacha.a, placarRacha.b, ['racha-gols-a', 'racha-gols-b'])}
            <div id="box-desempate-racha" class="penaltis-box hidden">
                <p>Empate: quem continua em campo?</p>
                <div class="dois-botoes">
                    <button type="button" id="btn-empate-sai-a" class="btn btn-cal">${escapeHtml(timeEmCampoA.nome)}</button>
                    <button type="button" id="btn-empate-sai-b" class="btn btn-cal">${escapeHtml(timeEmCampoB.nome)}</button>
                </div>
            </div>
            <button type="button" id="btn-finalizar-racha" class="btn btn-cal">Encerrar e chamar o próximo</button>
            <div class="fila"><p>${filaTimes.length ? 'Próximos' : 'Ninguém esperando'}</p>
                <ol>${filaTimes.map(t => `<li>${camisaTime(t)}${escapeHtml(t.nome)}</li>`).join('')}</ol></div>
        `;

        const inputA = document.getElementById('racha-gols-a');
        const inputB = document.getElementById('racha-gols-b');
        const boxDesempate = document.getElementById('box-desempate-racha');
        let pediuEncerrar = false;
        const checarEmpateRacha = () => {
            const a = parseInt(inputA.value, 10) || 0, b = parseInt(inputB.value, 10) || 0;
            boxDesempate.classList.toggle('hidden', !(a === b && (a > 0 || pediuEncerrar)));
            if (a !== b) tipoDesempateRacha = null;
        };
        inputA.addEventListener('input', checarEmpateRacha);
        inputB.addEventListener('input', checarEmpateRacha);
        ligarGols(placarRacha, () => ({ a: timeEmCampoA, b: timeEmCampoB }), { a: inputA, b: inputB }, () => {
            placarRacha.a = parseInt(inputA.value, 10) || 0;
            placarRacha.b = parseInt(inputB.value, 10) || 0;
            salvarCampeonatoAtivo();
        });
        checarEmpateRacha();

        document.getElementById('btn-empate-sai-a')?.addEventListener('click', () => {
            tipoDesempateRacha = 'A';
            document.getElementById('btn-empate-sai-a')?.classList.add('escolhido');
            document.getElementById('btn-empate-sai-b')?.classList.remove('escolhido');
        });

        document.getElementById('btn-empate-sai-b')?.addEventListener('click', () => {
            tipoDesempateRacha = 'B';
            document.getElementById('btn-empate-sai-b')?.classList.add('escolhido');
            document.getElementById('btn-empate-sai-a')?.classList.remove('escolhido');
        });

        const btnFinRacha = document.getElementById('btn-finalizar-racha');
        if (btnFinRacha) {
            btnFinRacha.addEventListener('click', async () => {
                const gA = parseInt(inputA.value) || 0;
                const gB = parseInt(inputB.value) || 0;

                let vencedor = null;
                let perdedor = null;

                if (gA > gB) {
                    vencedor = timeEmCampoA;
                    perdedor = timeEmCampoB;
                } else if (gB > gA) {
                    vencedor = timeEmCampoB;
                    perdedor = timeEmCampoA;
                } else {
                    if (!tipoDesempateRacha) {
                        pediuEncerrar = true; checarEmpateRacha();
                        toast('Empate: escolha quem continua em campo.', 'erro');
                        return;
                    }
                    if (tipoDesempateRacha === 'A') {
                        vencedor = timeEmCampoA;
                        perdedor = timeEmCampoB;
                    } else {
                        vencedor = timeEmCampoB;
                        perdedor = timeEmCampoA;
                    }
                }

                // Atualiza classificação (no racha, empate vale 1 ponto; quem avança é o desempate)
                garantirClassificacao();
                Logica.aplicarResultado(classificacao, timeEmCampoA.id, timeEmCampoB.id, gA, gB, 0, 0);

                partidasRachaHistorico.push({
                    idPartida: partidasRachaHistorico.length + 1,
                    timeA: timeEmCampoA,
                    timeB: timeEmCampoB,
                    golsA: gA,
                    golsB: gB,
                    vencedor: vencedor.nome,
                    autores: comoLista(placarRacha.autores)
                });

                // Atualiza a fila
                if (filaTimes.length > 0) {
                    filaTimes.push(perdedor);
                    timeEmCampoA = vencedor;
                    timeEmCampoB = filaTimes.shift();
                } else {
                    // Sem fila, apenas mantem
                }

                tipoDesempateRacha = null;
                placarRacha = { a: 0, b: 0 };
                salvarCampeonatoAtivo();
                renderizarCampeonato();
            });
        }
    }

    function renderizarConfrontosEncerrados() {
        const container = document.getElementById('lista-confrontos-encerrados');
        if (!container) return;

        const partidasFinalizadas = partidas.filter(p => p.finalizada);
        if (partidasFinalizadas.length === 0) {
            container.innerHTML = '<p class="dica-painel">Nenhum jogo encerrado ainda.</p>';
            return;
        }

        container.onclick = (e) => {
            const b = e.target.closest('[data-corrigir]');
            if (b) abrirCorrigirPlacar(Number(b.dataset.corrigir));
        };
        container.innerHTML = partidasFinalizadas.slice().reverse().map(p => {
            const pen = p.golsA === p.golsB ? `<span class="jogo-pen">pên. ${p.penaltisA}–${p.penaltisB}</span>` : '';
            return `<div class="jogo-linha">
                    <span class="jogo-rod">R${p.rodada}</span>
                    <span class="jogo-a ${p.golsA > p.golsB || (p.golsA === p.golsB && p.penaltisA > p.penaltisB) ? 'venceu' : ''}">${escapeHtml(p.timeA.nome)}</span>
                    <span class="jogo-meio"><span class="jogo-placar">${p.golsA}<i>×</i>${p.golsB}</span>${pen}</span>
                    <span class="jogo-b ${p.golsB > p.golsA || (p.golsA === p.golsB && p.penaltisB > p.penaltisA) ? 'venceu' : ''}">${escapeHtml(p.timeB.nome)}</span>
                    <button type="button" class="btn-corrigir" data-corrigir="${p.idPartida}" aria-label="Corrigir placar">${window.UI ? UI.icone('edit', 'i-sm') : 'Editar'}</button>${htmlAutores(p)}
                </div>`;
        }).join('');
    }

    function renderizarConfrontosEncerradosRacha() {
        const container = document.getElementById('lista-confrontos-encerrados');
        if (!container) return;
        container.onclick = null;

        if (partidasRachaHistorico.length === 0) {
            container.innerHTML = '<p class="dica-painel">Nenhum jogo encerrado ainda.</p>';
            return;
        }

        container.innerHTML = partidasRachaHistorico.slice().reverse().map(p => `<div class="jogo-linha">
                <span class="jogo-rod">J${p.idPartida}</span>
                <span class="jogo-a ${p.vencedor === p.timeA.nome ? 'venceu' : ''}">${escapeHtml(p.timeA.nome)}</span>
                <span class="jogo-placar">${p.golsA}<i>×</i>${p.golsB}</span>
                <span class="jogo-b ${p.vencedor === p.timeB.nome ? 'venceu' : ''}">${escapeHtml(p.timeB.nome)}</span>${htmlAutores(p)}
            </div>`).join('');
    }

    function renderizarArtilharia() {
        const container = document.getElementById('lista-artilharia');
        if (!container) return;

        const lista = Object.entries(artilharia).sort((a, b) => b[1] - a[1]);
        if (lista.length === 0) {
            container.innerHTML = '<p class="dica-painel">Nenhum gol marcado ainda.</p>';
            return;
        }

        const timeDe = n => timesSorteados.find(t => t.jogadores.some(j => j.nome === n));
        container.innerHTML = lista.map(([nome, gols], i) => {
            const n = String(nome).replace(/\u2024/g, '.'), t = timeDe(n);
            return `<div class="art-linha"><span class="art-pos">${i + 1}</span>${avatarHtml(n, t ? { cor: corDoTime(t) } : null)}<span class="art-nome">${escapeHtml(n)}</span><strong class="art-gols">${gols}</strong></div>`;
        }).join('');
    }

    // --- 6. FINALIZAR CAMPEONATO E SALVAR HISTÓRICO ---
    const btnFinalizarCamp = document.getElementById('btn-finalizar-campeonato');
    if (btnFinalizarCamp) {
        btnFinalizarCamp.addEventListener('click', async () => {
            if (timesSorteados.length === 0) {
                toast('Não há campeonato em andamento.');
                return;
            }

            const confirmou = await mostrarConfirmacao('O campeonato vai para o histórico, com a tabela, os jogos e a artilharia.', 'Encerrar campeonato?', { ok: 'Encerrar' });
            if (!confirmou) return;
            if (window.UI) UI.fecharSheet('sheet-jogo-opcoes');
            // até salvar, o campeonato continua "em andamento" no banco: fechar o app durante o anúncio não perde nada
            btnFinalizarCamp.disabled = true;
            let saida = '';
            try { saida = await Anuncio.mostrar('campeonato'); } catch (e) { /* segue sem anúncio */ }
            btnFinalizarCamp.disabled = false;
            if (timesSorteados.length === 0) return;   // encerrado em outro aparelho enquanto o vídeo passava

            const dataAtual = new Date().toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
            });

            const edicaoHistorico = {
                id: Date.now(),
                data: dataAtual,
                modo: modoJogoAtual,
                times: timesSorteados,
                classificacao: { ...classificacao },
                artilharia: { ...artilharia },
                partidas: modoJogoAtual === 'todos-contra-todos' ? partidas.filter(p => p.finalizada) : partidasRachaHistorico
            };

            historico.unshift(edicaoHistorico);
            salvarHistoricoFirebase();
            if (window.Metricas) {
                const jogos = edicaoHistorico.partidas || [];
                Metricas.evento('campeonato_finalizado', false, {
                    modo: modoJogoAtual, times: (timesSorteados || []).length, partidas: jogos.length,
                    gols: jogos.reduce((s, p) => s + (Number(p.golsA) || 0) + (Number(p.golsB) || 0), 0)
                });
            }
            if (window.Futebol3D && saida !== 'pro') {
                try {
                    const r = Logica.resumoCampeonato(edicaoHistorico);
                    const c = r && r.classificacao && r.classificacao[0];
                    if (r && r.campeao) window.Futebol3D.campeao(r.campeao, c ? `${c.p} pontos · ${c.v} vitória${c.v === 1 ? '' : 's'}` : '').catch(() => {});
                } catch (e) { /* sem comemoração */ }
            }

            // o campeonato terminou: sai do "em andamento" no Firebase
            limparCampeonatoAtivo();

            // Reseta variáveis locais
            sorteioAtual = [];
            timesSorteados = [];
            partidas = [];
            partidasRachaHistorico = [];
            placarRacha = { a: 0, b: 0 };
            classificacao = {};
            artilharia = {};
            partidaAtualIndex = 0;
            timeEmCampoA = null;
            timeEmCampoB = null;
            filaTimes = [];

            renderizarCampeonato();
            renderizarHistorico();

            // abre o resultado completo, já com os botões para mandar no grupo
            irParaAba('tab-historico');
            abrirDetalheHistorico(edicaoHistorico.id);

            toast('Campeonato salvo no histórico');
            if (saida === 'pro') Monetizacao.abrirModal('No Pro você joga e salva sem anúncio.');
        });
    }

