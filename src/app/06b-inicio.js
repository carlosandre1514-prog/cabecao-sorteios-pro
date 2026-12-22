    // --- INÍCIO: "o que eu faço agora?" ---
    // O destaque muda conforme o momento do racha (elenco vazio, lista aberta, times sorteados,
    // jogo rolando) e o roteiro embaixo mostra em que passo a galera está.
    const ROTEIRO = [
        ['lista', 'link', 'Chamar'], ['presenca', 'users', 'Quem veio'], ['sortear', 'shuffle', 'Sortear'],
        ['jogo', 'pitch', 'Jogar'], ['caixa', 'wallet', 'Acertar']
    ];
    // gols somados de todos os campeonatos deste racha: [['Caio', 12], ...]
    function artilhariaGeral() {
        const soma = {};
        historico.forEach(h => Object.entries(h.artilharia || {}).forEach(([n, g]) => {
            const nome = String(n).replace(/\u2024/g, '.');
            soma[nome] = (soma[nome] || 0) + (Number(g) || 0);
        }));
        return Object.entries(soma).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    }
    // jogo que está em campo agora: { a, b, ga, gb } ou null
    function jogoEmCampo() {
        if (timesSorteados.length < 2) return null;
        if (modoJogoAtual === 'racha-livre') return timeEmCampoA && timeEmCampoB ? { a: timeEmCampoA, b: timeEmCampoB, ga: placarRacha.a || 0, gb: placarRacha.b || 0 } : null;
        const p = partidas[partidaAtualIndex] && !partidas[partidaAtualIndex].finalizada ? partidas[partidaAtualIndex] : partidas.find(x => !x.finalizada);
        return p ? { a: p.timeA, b: p.timeB, ga: p.golsA || 0, gb: p.golsB || 0 } : null;
    }
    // cor do colete de um time sorteado (a mesma no sorteio, no placar e na tabela)
    function corDoTime(t) {
        if (!window.UI) return null;
        const i = Math.max(0, timesSorteados.findIndex(x => t && (x.id === t.id || x.nome === t.nome)));
        return UI.CORES_TIMES[i % UI.CORES_TIMES.length];
    }
    function camisaTime(t, classe) { return window.UI ? UI.camisa('', { cor: corDoTime(t), classe }) : ''; }

    function destaqueInicio() {
        const ic = (n, c) => (window.UI ? UI.icone(n, c) : '');
        const nJog = jogadores.length, pres = jogadores.filter(j => j.presente);
        const jogo = jogoEmCampo();
        if (jogo) {
            const feitos = modoJogoAtual === 'racha-livre' ? partidasRachaHistorico.length : partidas.filter(p => p.finalizada).length;
            return { passo: 3, html: `<p class="ini-sub">${feitos ? `${feitos} jogo${feitos > 1 ? 's' : ''} encerrado${feitos > 1 ? 's' : ''}` : 'Bola rolando'}</p>
                <button type="button" class="ini-placar" data-ini="jogo" aria-label="Abrir o jogo">
                    <span>${camisaTime(jogo.a)}<b>${escapeHtml(jogo.a.nome)}</b></span>
                    <strong class="placar-num">${jogo.ga}<i>×</i>${jogo.gb}</strong>
                    <span>${camisaTime(jogo.b)}<b>${escapeHtml(jogo.b.nome)}</b></span>
                </button>
                <button type="button" class="btn btn-ouro" data-ini="jogo">${ic('pitch', 'i-sm')}Voltar para o jogo</button>` };
        }
        if (!nJog) return { passo: 0, html: `<h2 class="ini-titulo">Monte o seu elenco</h2>
            <p class="ini-sub">Cadastre quem joga no racha. Dá para colar a lista do grupo de uma vez.</p>
            <div class="ini-botoes"><button type="button" class="btn btn-ouro" data-ini="colar">${ic('list', 'i-sm')}Colar a lista do grupo</button>
            <button type="button" class="btn btn-cal" data-ini="novo">Um por um</button></div>` };
        if (sorteioAtual.length) return { passo: 3, html: `<h2 class="ini-titulo">Times na mão</h2>
            <div class="ini-times">${sorteioAtual.map((t, i) => `<span>${window.UI ? UI.camisa('', { cor: UI.CORES_TIMES[i % 8] }) : ''}<b>${escapeHtml(t.nome)}</b></span>`).join('')}</div>
            <div class="ini-botoes"><button type="button" class="btn btn-ouro" data-ini="ver-times">${ic('whistle', 'i-sm')}Ver times e começar</button></div>` };
        if (presencaCodigo && presencaDados) {
            const d = presencaDados, r = resumoPresencaAtual(), lim = r.limite || 0;
            const falta = Math.max(0, lim - r.linhaConfirmados), cheia = lim ? falta === 0 : r.confirmados.length >= 4;
            const caras = r.confirmados.slice(0, 7);
            return { passo: cheia ? 2 : 1, html: `<h2 class="ini-titulo">${escapeHtml(d.quando || 'Próximo racha')}</h2>
                <div class="ini-conta"><strong>${r.linhaConfirmados}</strong><span>${lim ? `de ${lim} na linha` : `confirmado${r.linhaConfirmados === 1 ? '' : 's'}`}${r.vagasGoleiro ? `<br>${r.goleirosConfirmados} de ${r.vagasGoleiro} goleiros` : ''}</span></div>
                ${lim ? `<div class="ini-barra" role="img" aria-label="${r.linhaConfirmados} de ${lim} vagas"><i style="width:${Math.min(100, Math.round(r.linhaConfirmados / lim * 100))}%"></i></div>` : ''}
                ${caras.length ? `<div class="ini-caras">${caras.map(c => avatarHtml(c.nome, { goleiro: c.goleiro, classe: 'clara' })).join('')}${r.confirmados.length > 7 ? `<em>+${r.confirmados.length - 7}</em>` : ''}</div>` : ''}
                <div class="ini-botoes">${cheia ? `<button type="button" class="btn btn-ouro" data-ini="sortear">${ic('shuffle', 'i-sm')}Sortear os times</button>` : `<button type="button" class="btn btn-ouro" data-ini="cobrar">${ic('share', 'i-sm')}Chamar no grupo</button>`}
                <button type="button" class="btn btn-cal" data-ini="lista">Ver a lista</button></div>` };
        }
        return { passo: 0, html: `<h2 class="ini-titulo">Vai ter racha?</h2>
            <p class="ini-sub">Mande o link no grupo e cada um confirma pelo celular. ${nJog} jogador${nJog > 1 ? 'es' : ''} no elenco.</p>
            <div class="ini-botoes"><button type="button" class="btn btn-ouro" data-ini="lista">${ic('link', 'i-sm')}Chamar a galera</button>
            <button type="button" class="btn btn-cal" data-ini="presenca">${pres.length ? `Marcar quem veio (${pres.length})` : 'Marcar na mão'}</button></div>` };
    }
    function blocoPlano(ic) {
        const st = window.Monetizacao ? Monetizacao.status() : null;
        if (!st) return '';
        const faixa = (titulo, texto, botao, classe) => `<button type="button" class="ini-plano ${classe || ''}" data-ini="plano">${ic('crown')}<span class="li-txt"><b>${titulo}</b><span>${texto}</span></span><em>${botao}</em></button>`;
        if (st.origem === 'plano' && st.ate) {
            const d = Logica.diasPara(st.ate);
            if (d <= 7) return faixa(d <= 0 ? 'Seu Pro vence hoje' : d === 1 ? 'Falta 1 dia de Pro' : `Faltam ${d} dias de Pro`, 'Renove e os dias que sobraram são somados.', 'Renovar', 'urgente');
            return '';
        }
        if (st.origem === 'teste') return faixa(st.diasTeste === 1 ? 'Falta 1 dia de teste' : `Faltam ${st.diasTeste} dias de teste`, 'Assine para continuar com o caixa e o Pix na lista.', 'Assinar');
        if (st.venceu) return faixa('Seu Pro venceu', `Acabou em ${new Date(st.venceu).toLocaleDateString('pt-BR')}. Seus dados continuam guardados.`, 'Voltar', 'urgente');
        return '';
    }
    function renderizarInicio() {
        const box = document.getElementById('conteudo-inicio');
        if (!box) return;
        const ic = (n, c) => (window.UI ? UI.icone(n, c) : '');
        box.onclick = cliqueInicio;
        const hora = new Date().getHours();
        const ola = hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
        const nome = perfil && perfil.apelido ? ', ' + escapeHtml(perfil.apelido) : '';
        const d = destaqueInicio();
        const roteiro = ROTEIRO.map(([a, i, t], n) => `<li class="${n < d.passo ? 'feito' : n === d.passo ? 'agora' : ''}"><button type="button" data-ini="${a}"${n === d.passo ? ' aria-current="step"' : ''}><span>${ic(n < d.passo ? 'check' : i)}</span>${t}</button></li>`).join('');

        const ult = historico[0], blocos = [blocoPlano(ic)];
        if (ult) {
            const c = Logica.ordenarClassificacao(Object.values(ult.classificacao || {}))[0];
            const jogos = comoLista(ult.partidas), gols = jogos.reduce((a, p) => a + (Number(p.golsA) || 0) + (Number(p.golsB) || 0), 0);
            blocos.push(`<button type="button" class="card ini-campeao" data-ini="campeao" data-id="${escapeHtml(String(ult.id))}">
                ${window.UI ? UI.camisa('', { cor: { cor: 'var(--ouro)', letra: 'var(--sobre-ouro)' } }) : ''}
                <span class="li-txt"><span>Último campeão</span><b>${escapeHtml(c ? c.nome : 'Sem campeão')}</b><span>${escapeHtml(String(ult.data || '').slice(0, 5))} · ${jogos.length} jogo${jogos.length === 1 ? '' : 's'} · ${gols} gol${gols === 1 ? '' : 's'}</span></span>${ic('chevron', 'i-sm li-seta')}</button>`);
        }
        const art = artilhariaGeral().slice(0, 3);
        if (art.length) {
            const ordem = art.length === 3 ? [1, 0, 2] : art.map((x, i) => i);
            blocos.push(`<div class="card ini-podio"><div class="ini-cab"><h3>Artilheiros do racha</h3><button type="button" class="btn-texto" data-ini="ranking">Ver todos</button></div>
                <div class="podio">${ordem.map(i => `<div class="p${i + 1}">${avatarHtml(art[i][0])}<b>${escapeHtml(art[i][0].split(' ')[0])}</b><span>${art[i][1]}</span></div>`).join('')}</div></div>`);
        }
        const pro = !window.Monetizacao || window.Monetizacao.isPro();
        const temCaixa = pro && caixa && (Object.keys(caixa.lancamentos || {}).length || (caixa.config && caixa.config.mensalidade));
        if (temCaixa) {
            const r = Logica.resumoCaixa(caixa, jogadores, Logica.mesISO()), pct = r.mensalistas.length ? Math.round(r.pagaram / r.mensalistas.length * 100) : 0;
            blocos.push(`<button type="button" class="card ini-caixa" data-ini="caixa"><span class="li-txt"><span>Saldo do caixa</span><b class="${r.saldo < 0 ? 'neg' : ''}">${Logica.reais(r.saldo)}</b></span>
                ${r.mensalistas.length ? `<span class="ini-mens"><span>${r.pagaram} de ${r.mensalistas.length} mensalistas pagaram</span><i><i style="width:${pct}%"></i></i></span>` : ''}</button>`);
        } else if (jogadores.length) {
            blocos.push(`<button type="button" class="card ini-atalho" data-ini="caixa">${ic('wallet')}<span class="li-txt"><b>Caixa do racha</b><span>Mensalistas, diárias e quem está devendo.</span></span>${ic('chevron', 'i-sm li-seta')}</button>`);
        }
        blocos.push(`<a class="card ini-atalho" href="arenas/index.html">${ic('calendar')}<span class="li-txt"><b>Reservar uma quadra</b><span>Horários livres no Cabeção Arenas.</span></span>${ic('chevron', 'i-sm li-seta')}</a>`);

        box.innerHTML = `<div class="ini-hero gramado"><div class="ini-dentro"><p class="ini-ola">${ola}${nome}</p>${d.html}<ol class="roteiro">${roteiro}</ol></div></div><div class="ini-grade">${blocos.join('')}</div>`;
    }
    function atualizarInicio() { if (abaAtual === 'tab-inicio') renderizarInicio(); }
    function cliqueInicio(e) {
        const b = e.target.closest('[data-ini]');
        if (!b) return;
        const a = b.dataset.ini;
        const ir = { presenca: 'tab-sorteio', jogo: 'tab-campeonato', caixa: 'tab-financeiro', ranking: 'tab-ranking' }[a];
        if (ir) { irParaAba(ir); return; }
        if (a === 'colar') { irParaAba('tab-jogadores'); abrirNovoJogador('lista'); }
        if (a === 'novo') { irParaAba('tab-jogadores'); abrirNovoJogador('um'); }
        if (a === 'lista') { renderizarCardPresenca(); if (window.UI) UI.abrirSheet('sheet-lista-link'); }
        if (a === 'cobrar') compartilharPresenca();
        if (a === 'sortear') irParaAba('tab-sorteio');
        if (a === 'ver-times') { irParaAba('tab-sorteio'); exibirTimesSorteados(); }
        if (a === 'plano' && window.Monetizacao) window.Monetizacao.abrirModal();
        if (a === 'campeao') abrirDetalheHistorico(b.dataset.id);
    }

