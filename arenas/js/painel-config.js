// =====================================================================
// painel-config.js — a parte "Arena" do painel do dono: página de reservas, quadras, funcionamento,
//   fotos, apresentação, pagamento, contato e conta. No celular é um menu com telas; no computador,
//   menu de um lado e a tela do outro.
//   ConfigArena.ligar(contexto) uma vez; ConfigArena.desenhar() a cada troca de tela ou mudança no banco.
// Se a pessoa está digitando, uma mudança que chega do banco não apaga o que ela escreveu.
// =====================================================================
(function () {
    'use strict';
    const A = window.Agenda, { $, esc, ic, toast, abrirSheet, fecharSheet, confirmar, ocupado, logoSeguro, fotoSegura } = window.Base;
    const TIPOS = ['Society', 'Futsal', 'Campo', 'Areia', 'Vôlei', 'Beach tennis', 'Outro'];
    const SECOES = [
        ['pagina', 'share', 'Página de reservas'], ['quadras', 'pitch', 'Quadras e preços'], ['horario', 'clock', 'Dias e horários'], ['fotos', 'foto', 'Fotos e logo'],
        ['sobre', 'doc', 'Apresentação'], ['pagamento', 'moeda', 'Pagamento'], ['contato', 'pin', 'Contato e endereço'], ['conta', 'user', 'Conta e aparência']
    ];
    const QUANDO = { nahora: 'O cliente vê "Você paga na hora, direto na arena".', antes: 'Você confirma a reserva e manda a sua chave Pix pelo WhatsApp. O cliente devolve o comprovante para você.', os2: 'O cliente escolhe: paga na hora ou no Pix que você manda no WhatsApp.' };
    const PAGAMENTOS = [['dinheiro', 'Dinheiro', 'moeda'], ['pix', 'Pix', 'pix'], ['cartao', 'Cartão', 'wallet']];
    const DURACOES = { 60: '1 hora', 90: '1h30', 120: '2 horas' };
    let x = null, st = null, fb = null, sujo = false, aberta = '';

    const da = (...c) => ['arenas/' + st.arenaId, ...c].join('/');
    const salvar = (dados, msg) => fb.mudar(da(), dados).then(() => { toast(msg); return true; }).catch(x.falhou);
    // salva pelo botão da tela: mostra que está salvando e libera a tela para atualizar
    async function guardar(botao, fazer, msg) {
        ocupado(botao, true);
        try { await fazer(); sujo = false; toast(msg); desenhar(); } catch (e) { ocupado(botao, false); x.falhou(e); }
    }
    const liga = (id, titulo, sub, on) => `<label class="liga"><span><b>${titulo}</b><small>${sub}</small></span><input type="checkbox" class="chk-presenca" id="${id}"${on ? ' checked' : ''}><span class="switch"></span></label>`;
    const salvarBtn = (id, texto = 'Salvar') => `<div class="cf-salvar"><button type="button" class="btn btn-primary" id="${id}">${texto}</button></div>`;

    // ---------- resumo de cada item no menu ----------
    function resumo(k) {
        const a = st.arena, qs = A.quadrasAtivas(a), f = a.funcionamento || {};
        if (k === 'pagina') return a.aceitaPedidos === false ? 'Pedidos desligados' : a.naVitrine === false ? 'Recebendo pedidos, fora da vitrine' : 'Recebendo pedidos';
        if (k === 'quadras') return qs.length ? `${qs.length} ${qs.length === 1 ? 'quadra' : 'quadras'}, a partir de ${x.R(Math.min(...qs.map((q) => Number(q.preco) || 0)))}` : 'Nenhuma quadra ativa';
        if (k === 'horario') { const n = [0, 1, 2, 3, 4, 5, 6].filter((d) => f[d] && !f[d].fechado).length; return n ? `Aberta ${n === 7 ? 'todos os dias' : n + (n === 1 ? ' dia' : ' dias') + ' na semana'}, jogos de ${DURACOES[a.duracao || 60] || (a.duracao + ' min')}` : 'Ainda não preenchido'; }
        if (k === 'fotos') { const n = (a.temFoto ? 1 : 0) + (Number(a.nGaleria) || 0); return n ? `${n} ${n === 1 ? 'foto' : 'fotos'}${a.logo ? ' e logo' : ''}` : 'Sem foto'; }
        if (k === 'sobre') { const n = Object.keys(a.tags || {}).length; return a.sobre || n ? `${a.sobre ? 'Texto pronto' : 'Sem texto'}, ${n} ${n === 1 ? 'etiqueta' : 'etiquetas'}` : 'Conte o que a arena tem'; }
        if (k === 'pagamento') { const l = PAGAMENTOS.filter(([p]) => (a.pagamento || {})[p]).map(([, t]) => t); return l.length ? l.join(', ') : 'Diga como você recebe'; }
        if (k === 'contato') return a.endereco || a.cidade || 'Endereço, WhatsApp e Pix';
        return (st.user && st.user.email) || 'E-mail e senha';
    }
    function desenhar() {
        const pc = x.ehPC(), sec = SECOES.find(([k]) => k === st.secao) ? st.secao : pc ? 'pagina' : '';
        // chegou uma mudança do banco enquanto a pessoa escreve nesta mesma tela: deixa como está
        if (sujo && sec && sec === aberta && $('cf-tela')) return;
        sujo = false; aberta = sec;
        const menu = `<nav class="cf-menu" aria-label="Configurações da arena">
            <div class="cf-cara"><img src="${esc(logoSeguro(st.arena.logo))}" alt=""><div><b>${esc(st.arena.nome || 'Minha arena')}</b><small>${esc(st.arena.cidade || 'Sem cidade')}</small></div></div>
            <div class="lista">${SECOES.map(([k, i, t]) => `<button type="button" class="lista-item ${k === sec ? 'on' : ''}" data-ir="${k}">${ic(i)}<span class="li-txt"><span class="li-titulo">${t}</span><span class="li-sub">${esc(resumo(k))}</span></span>${ic('chevron', 'li-seta')}</button>`).join('')}</div>
            <a class="btn cf-ver" href="${esc(x.linkPublico())}" target="_blank" rel="noopener">${ic('eye')}Ver como o cliente vê</a></nav>`;
        const tela = sec ? `<section class="cf-tela" id="cf-tela"><header>${pc ? '' : `<button type="button" class="icon-btn" data-ir="" aria-label="Voltar">${ic('back')}</button>`}<h2>${SECOES.find(([k]) => k === sec)[2]}</h2></header><div class="cf-corpo" id="cf-corpo"></div></section>` : '';
        $('conteudo').innerHTML = `<div class="miolo cf ${sec ? 'dentro' : ''}">${pc || !sec ? menu : ''}${tela}</div>`;
        $('conteudo').querySelectorAll('[data-ir]').forEach((b) => { b.onclick = async () => {
            if (sujo && !await confirmar({ titulo: 'Sair sem salvar?', texto: 'O que você mudou nesta tela ainda não foi salvo.', ok: 'Sair sem salvar', nao: 'Continuar aqui', perigo: true })) return;
            sujo = false; x.ir('arena', b.dataset.ir);
        }; });
        if (!sec) return;
        const c = $('cf-corpo');
        c.addEventListener('input', () => { sujo = true; });
        TELAS[sec](c, st.arena);
    }

    // ---------- as telas ----------
    const TELAS = {
        pagina(c, a) {
            const link = x.linkPublico();
            c.innerHTML = `<p class="link-ver">${esc(link)}</p>
                <div class="dois-botoes"><button type="button" class="btn" id="cf-copiar">${ic('copy')}Copiar</button><button type="button" class="btn btn-primary" id="cf-share">${ic('share')}Divulgar</button></div>
                <div class="cf-ligas">${liga('cf-pedidos', 'Aceitar pedidos pelo link', 'O cliente escolhe o horário e você confirma', a.aceitaPedidos !== false)}${liga('cf-vitrine', 'Aparecer na vitrine', 'A lista com todas as arenas do Cabeção Arenas', a.naVitrine !== false)}</div>
                <div class="campo"><label for="cf-antec">O cliente pode pedir com até</label><select id="cf-antec">${[7, 14, 30, 60].map((d) => `<option value="${d}"${Number(a.diasAntecedencia || 14) === d ? ' selected' : ''}>${d} dias de antecedência</option>`).join('')}</select></div>`;
            c.querySelector('#cf-copiar').onclick = async () => { const ok = await Base.copiar(link); toast(ok ? 'Link copiado' : 'Segure o link para copiar', ok ? '' : 'erro'); };
            c.querySelector('#cf-share').onclick = x.compartilharLink;
            const na = (id, f) => { c.querySelector(id).onchange = (e) => { sujo = false; f(e.target); }; };
            na('#cf-pedidos', (t) => salvar({ aceitaPedidos: t.checked }, t.checked ? 'Pedidos ligados' : 'Pedidos desligados'));
            na('#cf-vitrine', (t) => salvar({ naVitrine: t.checked }, t.checked ? 'Sua arena aparece na vitrine' : 'Sua arena saiu da vitrine. O link continua funcionando.'));
            na('#cf-antec', (t) => salvar({ diasAntecedencia: Number(t.value) }, 'Salvo'));
        },
        quadras(c, a) {
            const qs = Object.entries(a.quadras || {}).sort(([, p], [, q]) => String(p.nome).localeCompare(String(q.nome), 'pt-BR', { numeric: true }));
            c.innerHTML = `${qs.length ? `<div class="lista">${qs.map(([id, q]) => `<button type="button" class="lista-item" data-q="${esc(id)}">${ic('pitch')}<span class="li-txt"><span class="li-titulo">${esc(q.nome)}</span><span class="li-sub">${esc(q.tipo || '')}${q.precoNoite ? ', noite ' + x.R(q.precoNoite) : ''}${q.precoFds ? ', fim de semana ' + x.R(q.precoFds) : ''}</span></span><span class="li-fim">${q.ativa === false ? '<span class="selo">Desativada</span>' : `<b>${x.R(q.preco)}</b>`}${ic('chevron', 'li-seta')}</span></button>`).join('')}</div>` : ''}
                <button type="button" class="btn btn-primary cf-cheio" id="cf-nova">${ic('plus')}Adicionar quadra</button>`;
            c.querySelector('#cf-nova').onclick = () => editarQuadra(null);
            c.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => editarQuadra(b.dataset.q); });
        },
        horario(c, a) {
            const f = a.funcionamento || {}, val = (d) => f[d] || { abre: '08:00', fecha: '23:00' };
            c.innerHTML = `<div class="cf-dias">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="cf-dia ${val(d).fechado ? 'fechado' : ''}"><label class="liga"><span><b>${x.maiuscula(A.DIAS_LONGOS[d])}</b></span><input type="checkbox" class="chk-presenca" data-aberto="${d}"${val(d).fechado ? '' : ' checked'}><span class="switch"></span></label>
                    <div class="cf-horas"><input type="time" data-abre="${d}" value="${esc(val(d).abre)}" aria-label="Abre às"><span>até</span><input type="time" data-fecha="${d}" value="${esc(val(d).fecha)}" aria-label="Fecha às"></div><small>Fechada</small></div>`).join('')}</div>
                <button type="button" class="btn-texto" id="cf-iguais">${ic('copy', 'i-sm')}Usar o horário de segunda em todos os dias</button>
                <div class="campo"><span class="rotulo">Cada jogo dura</span><div class="seg" id="cf-dur">${Object.entries(DURACOES).map(([m, t]) => `<button type="button" class="${Number(a.duracao || 60) === Number(m) ? 'on' : ''}" data-m="${m}">${t}</button>`).join('')}</div></div>${salvarBtn('cf-ok')}`;
            const q = (s) => c.querySelector(s);
            c.querySelectorAll('[data-aberto]').forEach((i) => { i.onchange = () => i.closest('.cf-dia').classList.toggle('fechado', !i.checked); });
            c.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { sujo = true; c.querySelectorAll('[data-m]').forEach((y) => y.classList.toggle('on', y === b)); }; });
            q('#cf-iguais').onclick = () => { sujo = true; for (let d = 0; d < 7; d++) { q(`[data-abre="${d}"]`).value = q('[data-abre="1"]').value; q(`[data-fecha="${d}"]`).value = q('[data-fecha="1"]').value; } toast('Copiado. Toque em Salvar para valer.'); };
            q('#cf-ok').onclick = (e) => {
                const novo = {};
                for (let d = 0; d < 7; d++) novo[d] = { abre: q(`[data-abre="${d}"]`).value || '08:00', fecha: q(`[data-fecha="${d}"]`).value || '23:00', fechado: !q(`[data-aberto="${d}"]`).checked };
                guardar(e.currentTarget, () => fb.mudar(da(), { funcionamento: novo, duracao: Number(q('#cf-dur .on').dataset.m) }), 'Horários salvos');
            };
        },
        fotos(c, a) {
            const nG = Number(a.nGaleria) || 0;
            c.innerHTML = `<div class="cf-capa ${a.temFoto ? '' : 'vazia'}"><button type="button" class="cf-foto" data-foto="0">${a.temFoto ? '' : ic('foto') + '<span>Colocar a foto principal</span>'}</button><button type="button" class="cf-logo" id="cf-logo" aria-label="${a.logo ? 'Trocar o logo' : 'Colocar o logo'}"><img src="${esc(logoSeguro(a.logo))}" alt=""><span>${ic('edit', 'i-sm')}</span></button></div>
                <p class="dica">A foto principal aparece na vitrine e no topo da sua página. Use uma foto deitada da quadra. O logo é a marca pequena, como a foto de perfil de uma loja.</p>
                <h3 class="lista-rotulo">Mais fotos (${nG} de 4)</h3>
                <div class="cf-gal">${[1, 2, 3, 4].map((n) => `<button type="button" class="cf-foto ${n > nG ? 'vazia' : ''}" data-foto="${n}" aria-label="Foto ${n + 1}"${n > nG + 1 ? ' disabled' : ''}>${n > nG ? ic('plus') : ''}</button>`).join('')}</div>
                <p class="dica">Toque numa foto para trocar ou tirar. O cliente passa de uma para outra com o dedo.</p>
                <input type="file" id="cf-arq" accept="image/*" hidden>`;
            const arq = c.querySelector('#cf-arq'), ler = (cam, n) => fb.ler(cam).then((f) => { const b = c.querySelector(`[data-foto="${n}"]`); if (b && fotoSegura(f)) b.style.backgroundImage = `url("${f}")`; }).catch(() => {});
            if (a.temFoto) ler('arenas_fotos/' + st.arenaId, 0);
            for (let n = 1; n <= nG; n++) ler(`arenas_galeria/${st.arenaId}/${n}`, n);
            let aoEscolher = null;
            const escolher = (f) => { aoEscolher = f; arq.click(); };
            arq.onchange = async () => {
                const f = arq.files && arq.files[0]; arq.value = '';
                sujo = false;
                if (!f || !aoEscolher) return;
                if (!/^image\//.test(f.type) || f.size > 20 * 1024 * 1024) return toast('Escolha uma foto de até 20 MB', 'erro');
                c.classList.add('enviando');
                try { await aoEscolher(f); toast('Foto salva'); } catch (e) { if (e && e.message === 'foto') toast('Não consegui abrir essa foto. Tente outra.', 'erro'); else x.falhou(e); }
                c.classList.remove('enviando');
            };
            const mandar = {
                logo: async (f) => fb.mudarVarios({ [da('logo')]: await reduzirFoto(f, 256, 256, 30000) }),
                0: async (f) => fb.mudarVarios({ ['arenas_fotos/' + st.arenaId]: await reduzirFoto(f), ['arenas_miniaturas/' + st.arenaId]: await reduzirFoto(f, 480, 270, 80000), [da('temFoto')]: true })
            };
            const extra = (n) => async (f) => fb.mudarVarios({ [`arenas_galeria/${st.arenaId}/${n}`]: await reduzirFoto(f), [da('nGaleria')]: Math.max(nG, n) });
            const tirar = {
                logo: () => fb.mudarVarios({ [da('logo')]: null }),
                0: () => fb.mudarVarios({ ['arenas_fotos/' + st.arenaId]: null, ['arenas_miniaturas/' + st.arenaId]: null, [da('temFoto')]: null })
            };
            // as fotos extras ficam sempre coladas: ao tirar uma, as seguintes sobem uma posição
            const tirarExtra = async (n) => {
                const g = `arenas_galeria/${st.arenaId}/`, v = { [da('nGaleria')]: nG - 1 || null };
                for (let i = n; i < nG; i++) v[g + i] = await fb.ler(g + (i + 1));
                v[g + nG] = null;
                await fb.mudarVarios(v);
            };
            const opcoes = (titulo, por, tira) => abrirSheet(titulo, `<div class="lista sheet-menu"><button type="button" class="lista-item" id="ft-trocar">${ic('foto')}<span class="li-txt"><span class="li-titulo">Trocar por outra</span></span></button><button type="button" class="lista-item perigo" id="ft-tirar">${ic('trash')}<span class="li-txt"><span class="li-titulo">Tirar</span></span></button></div>`, (p) => {
                p.querySelector('#ft-trocar').onclick = () => { fecharSheet(); escolher(por); };
                p.querySelector('#ft-tirar').onclick = async () => { fecharSheet(); try { await tira(); toast('Pronto, tirada'); } catch (e) { x.falhou(e); } };
            });
            c.querySelector('#cf-logo').onclick = () => (a.logo ? opcoes('Logo da arena', mandar.logo, tirar.logo) : escolher(mandar.logo));
            c.querySelectorAll('[data-foto]').forEach((b) => { b.onclick = () => {
                const n = Number(b.dataset.foto);
                if (n === 0) return a.temFoto ? opcoes('Foto principal', mandar[0], tirar[0]) : escolher(mandar[0]);
                return n <= nG ? opcoes('Foto ' + (n + 1), extra(n), () => tirarExtra(n)) : escolher(extra(nG + 1));
            }; });
        },
        sobre(c, a) {
            let tags = Object.values(a.tags || {}).filter(Boolean).slice(0, 12);
            const SUG = ['Vestiário', 'Bar', 'Estacionamento', 'Churrasqueira', 'Bola', 'Coletes', 'Iluminação', 'Wi-Fi', 'Ducha', 'Coberta', 'Escolinha', 'Aniversários'];
            c.innerHTML = `<div class="campo"><label for="cf-sobre">Sobre a arena</label><textarea id="cf-sobre" maxlength="300" rows="4" placeholder="Grama sintética nova, vestiário e bar. Aniversários e torneios.">${esc(a.sobre || '')}</textarea><small class="dica" id="cf-conta"></small></div>
                <h3 class="lista-rotulo">O que a arena tem</h3><div class="cf-tags" id="cf-tags"></div>
                <form class="cf-add"><input type="text" id="cf-tag" maxlength="24" placeholder="Outra coisa que a arena tem" aria-label="Nova etiqueta"><button type="submit" class="btn">Pôr</button></form>${salvarBtn('cf-ok')}`;
            const cx = c.querySelector('#cf-tags'), t = c.querySelector('#cf-sobre'), conta = () => { c.querySelector('#cf-conta').textContent = `${t.value.length} de 300 letras`; };
            const igual = (p, q) => p.toLowerCase() === q.toLowerCase();
            t.addEventListener('input', conta); conta();
            // etiqueta marcada = aparece na página; as sugestões ficam junto, desmarcadas
            const pintar = () => {
                cx.innerHTML = [...tags, ...SUG.filter((s) => !tags.some((y) => igual(y, s)))].map((s) => { const on = tags.some((y) => igual(y, s)); return `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-t="${esc(s)}">${ic(on ? 'check' : 'plus')}${esc(s)}</button>`; }).join('');
                cx.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { sujo = true; if (b.classList.contains('on')) { tags = tags.filter((y) => !igual(y, b.dataset.t)); pintar(); } else por(b.dataset.t); }; });
            };
            const por = (s) => { s = String(s || '').trim().replace(/\s+/g, ' ').slice(0, 24); if (!s) return; if (tags.length >= 12) return toast('No máximo 12 etiquetas', 'erro'); if (!tags.some((y) => igual(y, s))) tags.push(s); pintar(); };
            pintar();
            c.querySelector('.cf-add').onsubmit = (e) => { e.preventDefault(); const i = c.querySelector('#cf-tag'); por(i.value); i.value = ''; };
            c.querySelector('#cf-ok').onclick = (e) => guardar(e.currentTarget, () => fb.mudar(da(), { sobre: t.value.trim().slice(0, 300) || null, tags: tags.length ? Object.assign({}, tags) : null }), 'Apresentação salva');
        },
        pagamento(c, a) {
            const pix = a.pix || {}, p0 = a.pagamento || {};
            let quando = p0.antes && p0.nahora ? 'os2' : p0.antes ? 'antes' : 'nahora';
            c.innerHTML = `<p class="subtext">O dinheiro vai direto do cliente para você. O Cabeção Arenas não cobra, não recebe e não guarda nada.</p>
                <h3 class="lista-rotulo">Quando o cliente paga</h3><div class="seg cf-quando">${[['nahora', 'Na hora'], ['antes', 'Antes, por Pix'], ['os2', 'Os dois']].map(([k, t]) => `<button type="button" data-quando="${k}" class="${quando === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="dica" id="cf-quando-txt">${QUANDO[quando]}</p>
                <h3 class="lista-rotulo">O que você aceita</h3>
                <div class="cf-pag">${PAGAMENTOS.map(([k, t, i]) => `<label><input type="checkbox" class="chk-presenca" data-pag="${k}"${(a.pagamento || {})[k] ? ' checked' : ''}><span>${ic(i)}${t}</span></label>`).join('')}</div>
                <h3 class="lista-rotulo">Chave Pix para as mensagens</h3><p class="subtext">Só você vê. Quando você confirma uma reserva, ela vai na mensagem que você manda para o cliente no WhatsApp.</p>
                <div class="linha-2"><div class="campo"><label for="cf-pixtipo">Tipo</label><select id="cf-pixtipo">${[['', 'Sem Pix'], ['telefone', 'Celular'], ['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['email', 'E-mail'], ['aleatoria', 'Aleatória']].map(([v, t]) => `<option value="${v}"${(pix.tipo || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
                <div class="campo"><label for="cf-pix">Chave</label><input type="text" id="cf-pix" maxlength="80" autocomplete="off" value="${esc(pix.chave || '')}"></div></div>
                <div class="campo"><label for="cf-pixnome">Nome de quem recebe</label><input type="text" id="cf-pixnome" maxlength="40" value="${esc(pix.nome || '')}"></div>${salvarBtn('cf-ok')}`;
            c.querySelectorAll('[data-quando]').forEach((b) => { b.onclick = () => { quando = b.dataset.quando; sujo = true; c.querySelectorAll('[data-quando]').forEach((x) => x.classList.toggle('on', x === b)); c.querySelector('#cf-quando-txt').textContent = QUANDO[quando]; }; });
            c.querySelector('#cf-ok').onclick = (e) => {
                const pg = quando === 'os2' ? { antes: true, nahora: true } : { [quando]: true }; c.querySelectorAll('[data-pag]:checked').forEach((i) => { pg[i.dataset.pag] = true; });
                const tipo = c.querySelector('#cf-pixtipo').value, chave = tipo ? window.Logica.normalizarChavePix(tipo, c.querySelector('#cf-pix').value.trim()) : '';
                if (tipo && !chave) return toast('A chave Pix não bate com o tipo escolhido', 'erro');
                if (quando !== 'nahora') { if (!chave) return toast('Para receber antes, coloque a sua chave Pix', 'erro'); pg.pix = true; }
                guardar(e.currentTarget, () => fb.mudarVarios({ [da('pagamento')]: pg, [da('pix')]: null, ['arenas_privado/' + st.arenaId + '/pix']: tipo ? { tipo, chave, nome: c.querySelector('#cf-pixnome').value.trim() } : null }), 'Pagamento salvo');
            };
        },
        contato(c, a) {
            let locais = Object.values(a.locais || {}).slice(0, 4);
            c.innerHTML = `<div class="campo"><label for="cf-nome">Nome da arena</label><input type="text" id="cf-nome" maxlength="60" value="${esc(a.nome)}"></div>
                <div class="linha-2"><div class="campo"><label for="cf-cidade">Cidade e estado</label><input type="text" id="cf-cidade" maxlength="60" value="${esc(a.cidade || '')}" placeholder="Morada Nova/CE"></div>
                <div class="campo"><label for="cf-whats">WhatsApp</label><input type="tel" id="cf-whats" inputmode="tel" maxlength="20" value="${esc(a.whats ? A.formatarFone(a.whats) : '')}"></div></div>
                <div class="campo"><label for="cf-end">Endereço</label><input type="text" id="cf-end" maxlength="120" value="${esc(a.endereco || '')}" placeholder="Rua, número e bairro"></div>
                <h3 class="lista-rotulo">Outras unidades</h3><p class="subtext">Tem quadra em outro endereço? O cliente escolhe a unidade em "Como chegar".</p><div id="cf-locais"></div>
                <button type="button" class="btn-texto" id="cf-loc">${ic('plus', 'i-sm')}Adicionar unidade</button>${salvarBtn('cf-ok')}`;
            const cx = c.querySelector('#cf-locais');
            const ler = () => locais.map((l, i) => ({ nome: cx.querySelector(`[data-ln="${i}"]`).value.trim(), endereco: cx.querySelector(`[data-le="${i}"]`).value.trim() }));
            const pintar = () => {
                cx.innerHTML = locais.map((l, i) => `<div class="cf-loc"><div class="campo"><label for="ln${i}">Nome</label><input type="text" id="ln${i}" data-ln="${i}" maxlength="40" value="${esc(l.nome || '')}" placeholder="Unidade ${i + 2}"></div><div class="campo"><label for="le${i}">Endereço</label><input type="text" id="le${i}" data-le="${i}" maxlength="120" value="${esc(l.endereco || '')}"></div><button type="button" class="icon-btn" data-lx="${i}" aria-label="Tirar esta unidade">${ic('trash')}</button></div>`).join('');
                cx.querySelectorAll('[data-lx]').forEach((b) => { b.onclick = () => { sujo = true; locais = ler(); locais.splice(Number(b.dataset.lx), 1); pintar(); }; });
            };
            pintar();
            c.querySelector('#cf-loc').onclick = () => { if (locais.length >= 4) return toast('No máximo 4 outras unidades', 'erro'); sujo = true; locais = [...ler(), { nome: '', endereco: '' }]; pintar(); };
            c.querySelector('#cf-ok').onclick = (e) => {
                const v = (id) => c.querySelector(id).value.trim(), nome = v('#cf-nome'), whats = A.normalizarFone(v('#cf-whats')), ls = ler();
                if (nome.length < 3) return toast('Digite o nome da arena', 'erro');
                if (v('#cf-whats') && !whats) return toast('Confira o WhatsApp (DDD e número)', 'erro');
                if (ls.some((l) => l.endereco.length < 3)) return toast('Preencha o endereço de cada unidade', 'erro');
                guardar(e.currentTarget, () => fb.mudarVarios({ [da('nome')]: nome, [da('cidade')]: v('#cf-cidade'), [da('whats')]: whats, [da('endereco')]: v('#cf-end'), [da('locais')]: ls.length ? Object.assign({}, ls.map((l) => (l.nome ? l : { endereco: l.endereco }))) : null }), 'Contato salvo');
            };
        },
        conta(c) {
            const pref = window.Tema.preferencia();
            c.innerHTML = `<p class="rotulo">E-mail de acesso</p><p class="cf-email">${esc(st.user.email || '')}</p>
                <div class="campo"><span class="rotulo">Aparência</span><div class="seg">${[['auto', 'Automática'], ['claro', 'Clara'], ['escuro', 'Escura']].map(([v, t]) => `<button type="button" data-tema-op="${v}" class="${pref === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
                <h3 class="lista-rotulo">Trocar a senha</h3><form novalidate>
                <div class="campo"><label for="cf-s1">Senha de agora</label><input type="password" id="cf-s1" autocomplete="current-password"></div>
                <div class="campo"><label for="cf-s2">Senha nova</label><input type="password" id="cf-s2" autocomplete="new-password" data-forca><small class="dica">Pelo menos 8 caracteres, com uma maiúscula e um símbolo.</small></div>
                <div class="cf-salvar"><button type="submit" class="btn" id="cf-ok">Trocar senha</button></div></form>
                <div class="lista cf-sair"><button type="button" class="lista-item perigo" id="cf-sair">${ic('logout')}<span class="li-txt"><span class="li-titulo">Sair da conta</span></span></button></div>
                <p class="cf-legal"><a href="../termos-uso.html">Termos de uso</a> · <a href="../politica-privacidade.html">Privacidade</a></p>`;
            c.querySelector('form').onsubmit = async (e) => {
                e.preventDefault();
                const at = c.querySelector('#cf-s1'), nv = c.querySelector('#cf-s2'), b = c.querySelector('#cf-ok');
                if (!at.value) return toast('Digite a senha de agora', 'erro');
                if (!window.SenhaForca.ok(nv.value)) return toast('A senha nova precisa de 8 caracteres, uma maiúscula e um símbolo', 'erro');
                if (nv.value === at.value) return toast('A senha nova precisa ser diferente', 'erro');
                ocupado(b, true);
                try { await fb.trocarSenha(at.value, nv.value); e.target.reset(); sujo = false; toast('Senha trocada'); }
                catch (er) { toast(/invalid-credential|wrong-password/.test((er && er.code) || '') ? 'A senha de agora não confere' : x.erroTxt(er), 'erro'); }
                ocupado(b, false);
            };
            c.querySelector('#cf-sair').onclick = async () => { if (await confirmar({ titulo: 'Sair da conta?', texto: 'Para voltar, é só entrar com o e-mail e a senha.', ok: 'Sair' })) { sujo = false; fb.sair(); } };
        }
    };

    function editarQuadra(id) {
        const q = id ? (st.arena.quadras || {})[id] : { nome: 'Quadra ' + (Object.keys(st.arena.quadras || {}).length + 1), tipo: 'Society', preco: 0, ativa: true };
        const dinheiro = (v) => (v ? x.virgula(v) : '');
        abrirSheet(id ? esc(q.nome) : 'Nova quadra', `<form novalidate>
            <div class="linha-2"><div class="campo"><label for="qd-nome">Nome</label><input type="text" id="qd-nome" maxlength="40" value="${esc(q.nome)}"></div>
            <div class="campo"><label for="qd-tipo">Tipo</label><select id="qd-tipo">${TIPOS.map((t) => `<option${q.tipo === t ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
            <div class="campo"><label for="qd-preco">Preço de cada horário (R$)</label><input type="text" id="qd-preco" inputmode="decimal" value="${dinheiro(q.preco)}" placeholder="100,00"></div>
            <div class="linha-2"><div class="campo"><label for="qd-noite">À noite (opcional)</label><input type="text" id="qd-noite" inputmode="decimal" value="${dinheiro(q.precoNoite)}"></div>
            <div class="campo"><label for="qd-hnoite">Noite começa às</label><input id="qd-hnoite" type="time" value="${esc(q.horaNoite || '18:00')}"></div></div>
            <div class="campo"><label for="qd-fds">Sábado e domingo (opcional)</label><input type="text" id="qd-fds" inputmode="decimal" value="${dinheiro(q.precoFds)}"></div>
            ${liga('qd-ativa', 'Quadra ativa', 'Desativada some da agenda e da página de reservas', q.ativa !== false)}
            <div class="sheet-acoes"><button type="submit" class="btn btn-primary" id="qd-ok">Salvar quadra</button></div></form>`, (p) => {
            p.querySelector('form').onsubmit = (e) => {
                e.preventDefault();
                const v = (k) => p.querySelector('#' + k).value, preco = x.num(v('qd-preco'));
                if (!(preco > 0)) return toast('Digite o preço', 'erro');
                const dados = { nome: v('qd-nome').trim() || 'Quadra', tipo: v('qd-tipo'), preco, precoNoite: x.num(v('qd-noite')) || null, horaNoite: v('qd-hnoite') || '18:00', precoFds: x.num(v('qd-fds')) || null, ativa: p.querySelector('#qd-ativa').checked };
                ocupado(p.querySelector('#qd-ok'), true);
                fb.gravar(da('quadras', id || 'q' + A.idNovo().slice(-6)), dados).then(() => { fecharSheet(); toast('Quadra salva'); }).catch((er) => { ocupado(p.querySelector('#qd-ok'), false); x.falhou(er); });
            };
        });
    }
    // recorta no meio e reduz no próprio aparelho (a principal fica entre 60 e 250 KB)
    function reduzirFoto(arq, W = 1280, H = 720, maximo = 340000) {
        return new Promise((pronto, falhou) => {
            const url = URL.createObjectURL(arq), img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const alvo = W / H, r = img.width / img.height;
                let sw = img.width, sh = img.height, sx = 0, sy = 0;
                if (r > alvo) { sw = img.height * alvo; sx = (img.width - sw) / 2; } else { sh = img.width / alvo; sy = (img.height - sh) / 2; }
                const fator = Math.min(1, W / sw), cv = document.createElement('canvas');
                cv.width = Math.round(sw * fator); cv.height = Math.round(sh * fator);
                const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);   // logo com fundo transparente não vira preto
                g.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
                let q = 0.78, out = cv.toDataURL('image/jpeg', q);
                while (out.length > maximo && q > 0.3) { q -= 0.1; out = cv.toDataURL('image/jpeg', q); }
                if (out.length > maximo) falhou(new Error('foto')); else pronto(out);
            };
            img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('foto')); };
            img.src = url;
        });
    }

    window.ConfigArena = { ligar: (contexto) => { x = contexto; st = x.st; fb = x.fb; }, desenhar };
})();
