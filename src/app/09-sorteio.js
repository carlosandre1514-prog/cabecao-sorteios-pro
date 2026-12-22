    // --- 4. ABA SORTEIO ---
    // --- SORTEIO: quem veio (busca, presentes/fora, nível) ---
    let buscaPresenca = '';
    let filtroPresenca = 'todos';   // todos | presentes | fora
    function renderizarPresenca() {
        const container = document.getElementById('lista-presenca');
        atualizarBarraSorteio();
        if (!container) return;
        const ic = (n, c) => (window.UI ? UI.icone(n, c) : '');
        const presentes = jogadores.filter(j => j.presente);
        const golsPres = presentes.filter(j => j.isGoleiro).length;
        const resumo = document.getElementById('presenca-resumo-tela');
        if (resumo) resumo.textContent = !jogadores.length ? 'Nenhum jogador no elenco'
            : `${presentes.length} de ${jogadores.length} presentes${golsPres ? ` · ${golsPres} goleiro${golsPres > 1 ? 's' : ''}` : ''}`;

        if (jogadores.length === 0) {
            container.innerHTML = `<div class="vazio">${ic('users')}<h3>Cadastre o elenco primeiro</h3>
                <p>O sorteio usa os jogadores do elenco e as estrelas de cada um.</p>
                <button type="button" class="btn btn-primary" data-ir-elenco>Ir para o elenco</button></div>`;
            container.onclick = (e) => { if (e.target.closest('[data-ir-elenco]')) irParaAba('tab-jogadores'); };
            return;
        }
        const termo = Logica.normalizarNome(buscaPresenca);
        const visiveis = listaFiltrada('presenca', jogadores)
            .filter(j => filtroPresenca === 'todos' || (filtroPresenca === 'presentes' ? j.presente : !j.presente))
            .filter(j => !termo || Logica.normalizarNome(j.nome).includes(termo))
            .slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
        const fN = filtrosEstrelas.presenca || {};
        const chipN = document.getElementById('chip-nivel-presenca');
        if (chipN) chipN.classList.toggle('ativo-filtro', String(fN.min || '').trim() !== '' || String(fN.max || '').trim() !== '');

        if (visiveis.length === 0) {
            container.innerHTML = `<div class="vazio">${ic('search')}<h3>Ninguém aqui</h3><p>Nenhum jogador com esses filtros.</p></div>`;
            return;
        }
        // cada pessoa é uma "figurinha": toque para vestir (veio) ou tirar (não veio) a camisa
        container.innerHTML = '<div class="figurinhas">' + visiveis.map(j => {
            const id = escapeHtml(String(j.id)), nivel = Number(j.estrelas || 3.0).toFixed(1).replace('.', ',');
            return `<div class="figurinha">
                <input type="checkbox" class="chk-presenca" id="p-${id}" data-id="${id}" ${j.presente ? 'checked' : ''}>
                <label for="p-${id}">${avatarHtml(j.nome, { goleiro: !!j.isGoleiro })}<b>${escapeHtml(j.nome)}</b><small>${j.isGoleiro ? 'Goleiro ' : ''}${ic('star', 'i-cheio')}${nivel}</small><span class="fig-ok" aria-hidden="true">${ic('check')}</span></label>
            </div>`;
        }).join('') + '</div>';
        container.onchange = (e) => {
            const c = e.target.closest && e.target.closest('.chk-presenca');
            if (!c) return;
            const j = jogadores.find(x => String(x.id) === c.dataset.id);
            if (!j) return;
            j.presente = c.checked;
            salvarJogadores();
            const pres = jogadores.filter(x => x.presente), g = pres.filter(x => x.isGoleiro).length;
            if (resumo) resumo.textContent = `${pres.length} de ${jogadores.length} presentes${g ? ` · ${g} goleiro${g > 1 ? 's' : ''}` : ''}`;
            atualizarBarraSorteio();
        };
    }
    function atualizarBarraSorteio() {
        const t = parseInt(document.getElementById('qtd-times')?.value, 10) || 0;
        const l = parseInt(document.getElementById('qtd-por-time')?.value, 10) || 0;
        const r = document.getElementById('resumo-config-sorteio');
        if (r) r.textContent = `${t} times de ${l}`;
        const p = document.getElementById('bc-presentes');
        const n = jogadores.filter(j => j.presente).length;
        if (p) p.textContent = `${n} presente${n === 1 ? '' : 's'}`;
    }
    (function ligarTelaSorteio() {
        const $ = id => document.getElementById(id);
        const busca = $('busca-presenca');
        if (busca) busca.addEventListener('input', () => { buscaPresenca = busca.value; renderizarPresenca(); });
        $('chips-presenca')?.addEventListener('click', (e) => {
            const c = e.target.closest('.chip');
            if (!c) return;
            if (c.id === 'chip-nivel-presenca') { if (window.UI) UI.abrirSheet('sheet-filtro-presenca'); return; }
            filtroPresenca = c.dataset.pres || 'todos';
            $('chips-presenca').querySelectorAll('[data-pres]').forEach(x => x.classList.toggle('on', x === c));
            renderizarPresenca();
        });
        $('btn-presenca-opcoes')?.addEventListener('click', () => { if (window.UI) UI.abrirSheet('sheet-presenca-opcoes'); });
        const marcarTodos = (v) => {
            jogadores.forEach(j => { j.presente = v; });
            salvarJogadores(); renderizarPresenca();
            if (window.UI) UI.fecharSheet('sheet-presenca-opcoes');
            toast(v ? 'Todos marcados como presentes' : 'Presença zerada');
        };
        $('btn-marcar-todos')?.addEventListener('click', () => marcarTodos(true));
        $('btn-desmarcar-todos')?.addEventListener('click', () => marcarTodos(false));
        $('btn-config-sorteio')?.addEventListener('click', () => { if (window.UI) UI.abrirSheet('sheet-config-sorteio'); });
        $('abrir-lista-link')?.addEventListener('click', () => { renderizarCardPresenca(); if (window.UI) UI.abrirSheet('sheet-lista-link'); });
        // − e + dos seletores de quantidade (data-alvo = id do campo)
        document.querySelectorAll('.stepper[data-alvo]').forEach(st => {
            const campo = $(st.dataset.alvo);
            const min = Number(st.dataset.min) || 0, max = Number(st.dataset.max) || 99;
            const ajustar = v => { if (campo) { campo.value = String(Math.min(max, Math.max(min, v))); atualizarBarraSorteio(); } };
            st.addEventListener('click', (e) => { const b = e.target.closest('[data-passo]'); if (b) ajustar((parseInt(campo.value, 10) || 0) + Number(b.dataset.passo)); });
            if (campo) campo.addEventListener('change', () => ajustar(parseInt(campo.value, 10) || min));
        });
        $('btn-copiar-lista')?.addEventListener('click', copiarListaTimes);
        $('btn-imagem-times')?.addEventListener('click', compartilharImagemTimes);
        $('btn-sortear-de-novo')?.addEventListener('click', () => $('btn-sortear')?.click());
        atualizarBarraSorteio();
    })();


    // Anúncio em vídeo antes do sorteio (vídeos e liga/desliga vêm do painel de administração)
    const AnuncioSorteio = (() => {
        const BANCO = 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com';
        let lista = null, carregando = null;
        // Sem fetch (navegador antigo, WebView estranho ou ambiente de teste) o app não quebra:
        // simplesmente fica sem anúncio. Antes, um ambiente sem fetch matava o script inteiro.
        const carregar = () => carregando || (carregando = Promise.resolve().then(() => {
            if (typeof fetch !== 'function') { lista = []; return; }
            return Promise.all([
                fetch(BANCO + '/anuncios_sorteio_ativo.json').then(r => r.json()),
                fetch(BANCO + '/anuncios_sorteio.json').then(r => r.json())
            ]).then(([ativo, v]) => {
                lista = ativo === true && v ? Object.values(v).filter(x => x && /^https:\/\//.test(x.url || '')).sort((a, b) => (a.criado || 0) - (b.criado || 0)) : [];
            }).catch(() => { lista = []; });
        }));
        carregar();   // já deixa pronto; assim o sorteio não espera a internet
        const proximo = () => {
            let i = 0;
            try { i = parseInt(localStorage.getItem('cab_ad_i') || '0', 10) || 0; } catch (e) { /* ok */ }
            const ad = lista[i % lista.length];
            try { localStorage.setItem('cab_ad_i', String((i + 1) % lista.length)); } catch (e) { /* ok */ }
            return ad;
        };
        const mostrar = () => new Promise((resolve) => {
            if (!lista || !lista.length) return resolve();
            const ad = proximo();
            const box = document.createElement('div');
            box.className = 'anuncio-sorteio';
            box.setAttribute('role', 'dialog');
            box.innerHTML = '<video playsinline autoplay></video><span class="as-tag">Publicidade</span><button type="button" class="as-pular hidden"></button>';
            const v = box.querySelector('video'), b = box.querySelector('.as-pular');
            let fim = false, seg = 5;
            const fechar = () => { if (fim) return; fim = true; clearInterval(t); clearTimeout(tl); try { v.pause(); } catch (e) { /* ok */ } box.remove(); resolve(); };
            const t = setInterval(() => {
                seg--;
                b.classList.remove('hidden');
                if (seg > 0) { b.textContent = 'Pular em ' + seg; b.disabled = true; } else { b.textContent = 'Pular'; b.disabled = false; clearInterval(t); }
            }, 1000);
            b.textContent = ''; b.onclick = fechar;
            v.onended = fechar; v.onerror = fechar;
            const tl = setTimeout(() => { if (!v.currentTime) fechar(); }, 8000);   // não carregou: segue sem anúncio
            v.src = ad.url;
            document.body.appendChild(box);
            v.play().catch(() => { v.muted = true; v.play().catch(fechar); });
        });
        return { mostrar };
    })();

    const btnSortear = document.getElementById('btn-sortear');
    if (btnSortear) {
        btnSortear.addEventListener('click', async () => {
            const presentes = jogadores.filter(j => j.presente);
            const qtdTimes = parseInt(document.getElementById('qtd-times')?.value) || 2;
            const porTime = parseInt(document.getElementById('qtd-por-time')?.value) || 0;

            if (qtdTimes < 2 || qtdTimes > 8) {
                toast('Escolha entre 2 e 8 times.', 'erro');
                return;
            }
            if (presentes.length < qtdTimes) {
                toast(presentes.length ? `Só ${presentes.length} presente${presentes.length > 1 ? 's' : ''} para ${qtdTimes} times. Marque mais gente.` : 'Marque quem veio jogar primeiro.', 'erro');
                return;
            }

            btnSortear.disabled = true;
            const pro = window.Monetizacao && Monetizacao.isPro();   // quem é Pro não vê anúncio
            try { if (!pro) await AnuncioSorteio.mostrar(); } catch (e) { /* segue sem anúncio */ }
            btnSortear.disabled = false;

            contadorSorteios++;
            if (window.Metricas) Metricas.evento('sorteio', false, { times: qtdTimes, por_time: porTime, jogadores: presentes.length });
            const resultado = Logica.sortearTimes(presentes, qtdTimes, porTime);
            sorteioAtual = resultado.times;
            const resSheet = document.getElementById('resultado-sorteio');
            const jaAberto = resSheet && !resSheet.classList.contains('hidden');
            if (window.Futebol3D && !jaAberto) {
                btnSortear.disabled = true;
                try { await window.Futebol3D.sorteio(sorteioAtual.map(t => ({ nome: t.nome, jogadores: t.jogadores.map(j => j.nome) }))); } catch (e) { /* segue sem animação */ }
                btnSortear.disabled = false;
            }
            exibirTimesSorteados();
        });
    }

    // Resultado do sorteio (painel): cada time no seu campinho, com a cor do colete e o nível médio
    // distribui n jogadores de linha em fileiras, da defesa para o ataque
    const FILEIRAS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [3, 2, 2], 8: [3, 3, 2], 9: [3, 3, 3], 10: [4, 3, 3] };
    function fileirasDe(n) {
        if (FILEIRAS[n]) return FILEIRAS[n];
        const r = []; let falta = n; while (falta > 0) { r.push(Math.min(4, falta)); falta -= 4; } return r;
    }
    function campinho(t, cor) {
        const gol = t.jogadores.filter(j => j.isGoleiro), linha = t.jogadores.filter(j => !j.isGoleiro);
        const peca = (j, op) => `<li>${UI.camisa(UI.iniciais(j.nome), op)}<span>${escapeHtml(j.nome)}</span></li>`;
        let i = 0;
        const filas = fileirasDe(linha.length).map(n => linha.slice(i, i += n));
        return `<div class="campinho gramado">${filas.reverse().map(f => `<ul>${f.map(j => peca(j, { cor })).join('')}</ul>`).join('')}
            <ul class="cp-gol">${gol.length ? gol.map(j => peca(j, { goleiro: true })).join('') : '<li class="cp-sem">Sem goleiro fixo</li>'}</ul></div>`;
    }
    function exibirTimesSorteados() {
        const container = document.getElementById('times-sorteados-container');
        if (!container) return;
        container.innerHTML = '';
        const fmt = v => (Number(v) || 0).toFixed(1).replace('.', ',');
        const medias = sorteioAtual.map(t => t.jogadores.length ? t.somaEstrelas / t.jogadores.length : 0);
        const dif = medias.length ? Math.max(...medias) - Math.min(...medias) : 0;
        const sub = document.getElementById('resultado-sub');
        if (sub) sub.textContent = `${dif < 0.05 ? 'Times iguais nas estrelas' : `Só ${fmt(dif)} estrela de diferença`}${contadorSorteios > 1 ? ` · ${contadorSorteios}º sorteio` : ''}`;

        sorteioAtual.forEach((t, i) => {
            const cor = window.UI ? UI.CORES_TIMES[i % UI.CORES_TIMES.length] : { nome: '', cor: '', letra: '' };
            const card = document.createElement('article');
            card.className = 'time-card';
            if (card.style && card.style.setProperty) card.style.setProperty('--ordem', i);
            card.innerHTML = `<header>${window.UI ? UI.camisa('', { cor }) : ''}<div><b>${escapeHtml(t.nome)}</b><small>${cor.nome}</small></div>
                    <div class="tc-nivel"><strong class="nivel">${fmt(medias[i])}</strong><span class="estrelas" style="--n:${medias[i].toFixed(2)}" aria-hidden="true"></span></div></header>
                ${window.UI ? campinho(t, cor) : `<ul>${t.jogadores.map(j => `<li>${escapeHtml(j.nome)}</li>`).join('')}</ul>`}`;
            container.appendChild(card);
        });
        const res = document.getElementById('resultado-sorteio');
        if (window.UI) UI.abrirSheet('resultado-sorteio'); else if (res) res.classList.remove('hidden');
    }
