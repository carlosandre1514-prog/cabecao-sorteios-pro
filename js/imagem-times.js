// =====================================================================
// imagem-times.js — gera uma IMAGEM dos times sorteados para mandar no grupo
// do WhatsApp. O rodapé leva a marca do app: cada imagem enviada é um anúncio.
//
//   ImagemTimes.gerar(times, { titulo, subtitulo }) -> Promise<Blob JPEG>
//   ImagemTimes.compartilhar(times, opcoes) -> 'compartilhado' | 'baixado' | 'cancelado'
//   ImagemTimes.gerarResumo / compartilharResumo(Logica.resumoCampeonato(h), opcoes)
//     -> resumo do racha que acabou: campeão, números, tabela, artilharia e confrontos
// =====================================================================
(function () {
    const COR = {
        fundo: '#07180f', card: 'rgba(6,17,10,0.84)', linha: 'rgba(255,255,255,0.15)',
        txt: '#f4f8f2', mudo: '#bfd1c4', ouro: '#ffc42e', tinta: '#0c2a18'
    };
    // uma cor de faixa por time (repete se tiver mais de 8)
    const CORES = (window.UI && UI.CORES_TIMES) || [{ cor: '#1f9d57', letra: '#fff' }];
    const FONTE = 'Archivo, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const CAMISA = new Path2D((window.UI && UI.FORMA_CAMISA) || 'M0 0');
    // camisa igual à do app: x, y = canto; t = tamanho
    function camisa(ctx, x, y, t, cor, letra, texto) {
        ctx.save(); ctx.translate(x, y); ctx.scale(t / 48, t / 48);
        ctx.fillStyle = cor; ctx.fill(CAMISA);
        ctx.strokeStyle = letra; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(16.5, 6.5); ctx.bezierCurveTo(17.9, 9.5, 20.5, 11.1, 24, 11.1); ctx.bezierCurveTo(27.5, 11.1, 30.1, 9.5, 31.5, 6.5); ctx.stroke();
        if (texto) { ctx.fillStyle = letra; ctx.font = `800 14px ${FONTE}`; ctx.textAlign = 'center'; ctx.fillText(texto, 24, 32.5); }
        ctx.restore();
    }
    // fundo: a foto do campo visto de cima, escurecida para a letra ficar legível
    async function gramado(ctx, W, H) {
        ctx.fillStyle = COR.fundo; ctx.fillRect(0, 0, W, H);
        const f = await carregarLogo('img/fundos/campo.webp');
        if (!f) return;
        const e = Math.max(W / f.width, H / f.height), w = f.width * e, h = f.height * e;
        ctx.drawImage(f, (W - w) / 2, (H - h) / 2, w, h);
        const v = ctx.createLinearGradient(0, 0, 0, H);
        v.addColorStop(0, 'rgba(5,15,9,.86)'); v.addColorStop(Math.min(.5, 260 / H), 'rgba(5,15,9,.42)'); v.addColorStop(1 - Math.min(.4, 200 / H), 'rgba(5,15,9,.42)'); v.addColorStop(1, 'rgba(5,15,9,.88)');
        ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
    const letras = () => (document.fonts && document.fonts.load ? Promise.all([document.fonts.load(`800 40px Archivo`), document.fonts.load(`500 28px Archivo`)]).catch(() => {}) : Promise.resolve());

    const fmt = n => (Number(n) || 0).toFixed(1).replace('.', ',');

    function cortar(ctx, texto, largura) {
        texto = String(texto || '');
        if (ctx.measureText(texto).width <= largura) return texto;
        while (texto.length > 1 && ctx.measureText(texto + '…').width > largura) texto = texto.slice(0, -1);
        return texto + '…';
    }
    function retangulo(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    // escudo do racha ou a logo do app
    function carregarLogo(src) {
        return new Promise(res => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => res(null);
            img.src = src || 'img/marca.webp';
        });
    }

    // cabe no quadrado, sem esticar
    function desenharLogo(ctx, logo, x, y, lado) {
        const w = logo.width || lado, h = logo.height || lado, e = lado / Math.max(w, h);
        ctx.drawImage(logo, x + (lado - w * e) / 2, y + (lado - h * e) / 2, w * e, h * e);
    }

    async function gerar(times, opcoes) {
        opcoes = opcoes || {};
        await letras();
        times = (times || []).filter(t => t && Array.isArray(t.jogadores));
        const W = 1080, M = 48, GAP = 28;
        const colunas = times.length > 1 ? 2 : 1;
        const larguraCard = (W - M * 2 - GAP * (colunas - 1)) / colunas;
        const ALT_LINHA = 50, TOPO_CARD = 96, BASE_CARD = 28;
        const altCard = t => TOPO_CARD + Math.max(1, t.jogadores.length) * ALT_LINHA + BASE_CARD;

        // altura de cada "linha" da grade = maior card da linha
        const linhas = [];
        for (let i = 0; i < times.length; i += colunas) linhas.push(times.slice(i, i + colunas));
        const altLinhas = linhas.map(l => Math.max(...l.map(altCard)));
        const CAB = 230, RODAPE = 150;
        const H = CAB + altLinhas.reduce((a, b) => a + b, 0) + GAP * Math.max(0, linhas.length - 1) + RODAPE;

        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        const ctx = canvas.getContext('2d');

        await gramado(ctx, W, H);

        // cabeçalho
        const logo = await carregarLogo(opcoes.escudo);
        if (logo) desenharLogo(ctx, logo, M, 52, 124);
        const xt = logo ? M + 152 : M;
        ctx.fillStyle = COR.ouro; ctx.font = `750 32px ${FONTE}`;
        ctx.fillText('Times sorteados', xt, 88);
        ctx.fillStyle = COR.txt; ctx.font = `800 54px ${FONTE}`;
        ctx.fillText(cortar(ctx, opcoes.titulo || 'Racha de hoje', W - xt - M), xt, 146);
        ctx.fillStyle = COR.mudo; ctx.font = `500 28px ${FONTE}`;
        ctx.fillText(cortar(ctx, opcoes.subtitulo || new Date().toLocaleDateString('pt-BR'), W - xt - M), xt, 188);

        // cards
        let y = CAB;
        linhas.forEach((linha, li) => {
            linha.forEach((t, ci) => {
                const idx = li * colunas + ci;
                const x = M + ci * (larguraCard + GAP);
                const h = altLinhas[li];
                retangulo(ctx, x, y, larguraCard, h, 22);
                ctx.fillStyle = COR.card; ctx.fill();
                ctx.strokeStyle = COR.linha; ctx.lineWidth = 2; ctx.stroke();
                const c = CORES[idx % CORES.length];
                const media = t.jogadores.length ? (t.somaEstrelas != null ? t.somaEstrelas : t.jogadores.reduce((a, j) => a + (Number(j.estrelas) || 3), 0)) / t.jogadores.length : 0;
                camisa(ctx, x + 18, y + 16, 66, c.cor, c.letra);
                ctx.fillStyle = COR.txt; ctx.font = `800 38px ${FONTE}`;
                ctx.fillText(cortar(ctx, t.nome || ('Time ' + (idx + 1)), larguraCard - 200), x + 98, y + 62);
                ctx.fillStyle = COR.ouro; ctx.font = `800 32px ${FONTE}`;
                const tm = fmt(media);
                ctx.fillText(tm, x + larguraCard - 26 - ctx.measureText(tm).width, y + 62);

                let numero = 0;   // o goleiro aparece com a camisa escura; os de linha contam 1, 2, 3...
                t.jogadores.forEach((j, k) => {
                    if (!j.isGoleiro) numero++;
                    const yl = y + TOPO_CARD + k * ALT_LINHA + 34;
                    if (k > 0) { ctx.fillStyle = COR.linha; ctx.fillRect(x + 26, yl - 36, larguraCard - 52, 2); }
                    if (j.isGoleiro) camisa(ctx, x + 20, yl - 31, 42, '#3d4c45', '#ffd257');
                    else { ctx.fillStyle = COR.mudo; ctx.font = `700 26px ${FONTE}`; const n = String(numero); ctx.fillText(n, x + 41 - ctx.measureText(n).width / 2, yl); }
                    ctx.fillStyle = COR.txt; ctx.font = `${j.isGoleiro ? 750 : 600} 30px ${FONTE}`;
                    ctx.fillText(cortar(ctx, j.nome, larguraCard - 110), x + 80, yl);
                });
                if (!t.jogadores.length) {
                    ctx.fillStyle = COR.mudo; ctx.font = `500 26px ${FONTE}`;
                    ctx.fillText('Sem jogadores', x + 26, y + TOPO_CARD + 30);
                }
            });
            y += altLinhas[li] + GAP;
        });

        // rodapé com a marca (o "anúncio" grátis)
        const yr = H - RODAPE + 40;
        ctx.fillStyle = COR.linha; ctx.fillRect(M, yr - 10, W - M * 2, 2);
        ctx.fillStyle = COR.txt; ctx.font = `800 32px ${FONTE}`;
        const marca = 'Sorteado com Cabeção Sorteios Pro';
        ctx.fillText(marca, (W - ctx.measureText(marca).width) / 2, yr + 46);
        ctx.fillStyle = COR.mudo; ctx.font = `500 24px ${FONTE}`;
        const conv = opcoes.convite || 'Times equilibrados pelas estrelas, placar e artilharia ao vivo';
        ctx.fillText(conv, (W - ctx.measureText(conv).width) / 2, yr + 86);

        return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Falha ao gerar a imagem')), 'image/jpeg', 0.9));
    }

    // ---------- RESUMO DO RACHA (depois do fim): campeão, tabela, artilharia, confrontos ----------
    // r = Logica.resumoCampeonato(itemDoHistorico)
    async function gerarResumo(r, opcoes) {
        opcoes = opcoes || {};
        await letras();
        const W = 1080, M = 48, IN = 30;            // margem da página e de dentro dos cards
        const CW = W - M * 2;
        const MAX_JOGOS = 40;
        const jogos = r.jogos.slice(0, MAX_JOGOS);
        const arts = r.artilharia.slice(0, 10);
        const campeaoTime = r.times.find(t => t.nome === r.campeao);

        // alturas das seções
        const H_CAB = 230;
        const H_CAMP = r.campeao ? 210 + (campeaoTime && campeaoTime.jogadores.length ? 44 : 0) : 0;
        const H_NUM = 150;
        const secao = n => n ? 92 + n * 52 + 20 : 0;
        const H_TAB = secao(r.classificacao.length) + (r.classificacao.length ? 44 : 0);
        const H_ART = secao(arts.length);
        const H_JOG = secao(jogos.length) + (r.jogos.length > MAX_JOGOS ? 50 : 0);
        const RODAPE = 150, GAP = 28;
        const blocos = [H_CAMP, H_NUM, H_TAB, H_ART, H_JOG].filter(Boolean);
        const H = H_CAB + blocos.reduce((a, b) => a + b, 0) + GAP * blocos.length + RODAPE;

        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        const ctx = canvas.getContext('2d');
        await gramado(ctx, W, H);

        // cabeçalho
        const logo = await carregarLogo(opcoes.escudo);
        if (logo) desenharLogo(ctx, logo, M, 52, 124);
        const xt = logo ? M + 152 : M;
        ctx.fillStyle = COR.ouro; ctx.font = `750 32px ${FONTE}`;
        ctx.fillText('Resultado do racha', xt, 88);
        ctx.fillStyle = COR.txt; ctx.font = `800 54px ${FONTE}`;
        ctx.fillText(cortar(ctx, opcoes.titulo || 'Racha de hoje', W - xt - M), xt, 146);
        ctx.fillStyle = COR.mudo; ctx.font = `500 28px ${FONTE}`;
        ctx.fillText(cortar(ctx, [r.data, r.modo].filter(Boolean).join(' · '), W - xt - M), xt, 188);

        let y = H_CAB;
        const card = (h, borda) => {
            retangulo(ctx, M, y, CW, h, 22);
            ctx.fillStyle = COR.card; ctx.fill();
            ctx.strokeStyle = borda || COR.linha; ctx.lineWidth = 2; ctx.stroke();
        };
        const tituloSecao = (t) => {
            ctx.fillStyle = COR.txt; ctx.font = `800 34px ${FONTE}`;
            ctx.fillText(t, M + IN, y + 62);
        };
        const direita = (txt, x, yy) => ctx.fillText(txt, x - ctx.measureText(txt).width, yy);

        // campeão
        if (H_CAMP) {
            retangulo(ctx, M, y, CW, H_CAMP, 22); ctx.fillStyle = COR.ouro; ctx.fill();
            const ic = Math.max(0, r.times.findIndex(t => t.nome === r.campeao));
            camisa(ctx, M + 20, y + 36, 136, CORES[ic % CORES.length].cor === '#ffc42e' ? COR.tinta : CORES[ic % CORES.length].cor, CORES[ic % CORES.length].cor === '#ffc42e' ? COR.ouro : CORES[ic % CORES.length].letra, '1');
            ctx.fillStyle = COR.tinta; ctx.font = `750 30px ${FONTE}`;
            ctx.fillText('Campeão', M + IN + 146, y + 72);
            ctx.font = `850 70px ${FONTE}`;
            ctx.fillText(cortar(ctx, r.campeao, CW - IN * 2 - 146), M + IN + 146, y + 142);
            const c0 = r.classificacao[0];
            ctx.font = `600 27px ${FONTE}`;
            if (c0) ctx.fillText(`${c0.p} pontos, ${c0.v} vitória${c0.v === 1 ? '' : 's'}, saldo ${c0.sg}`, M + IN + 146, y + 184);
            if (campeaoTime && campeaoTime.jogadores.length) {
                ctx.font = `600 26px ${FONTE}`;
                ctx.fillText(cortar(ctx, campeaoTime.jogadores.join(', '), CW - IN * 2), M + IN, y + 236);
            }
            y += H_CAMP + GAP;
        }

        // números
        const nums = [[r.totalJogos, 'jogos'], [r.totalGols, 'gols'], [String(r.mediaGols).replace('.', ','), 'gols por jogo']];
        const tw = (CW - GAP * 2) / 3;
        nums.forEach(([n, rot], i) => {
            const x = M + i * (tw + GAP);
            retangulo(ctx, x, y, tw, H_NUM, 20); ctx.fillStyle = COR.card; ctx.fill();
            ctx.strokeStyle = COR.linha; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = COR.txt; ctx.font = `800 62px ${FONTE}`;
            const t = String(n); ctx.fillText(t, x + (tw - ctx.measureText(t).width) / 2, y + 80);
            ctx.fillStyle = COR.mudo; ctx.font = `600 24px ${FONTE}`;
            ctx.fillText(rot, x + (tw - ctx.measureText(rot).width) / 2, y + 120);
        });
        y += H_NUM + GAP;

        // classificação
        if (H_TAB) {
            card(H_TAB); tituloSecao('Classificação');
            const cols = [['P', 0], ['J', 1], ['V', 2], ['E', 3], ['D', 4], ['SG', 5]];
            const xCol = i => M + CW - IN - (5 - i) * 74;
            ctx.fillStyle = COR.mudo; ctx.font = `700 22px ${FONTE}`;
            cols.forEach(([t, i]) => direita(t, xCol(i), y + 118));
            r.classificacao.forEach((c, k) => {
                const yl = y + 118 + 44 + k * 52;
                if (k === 0) { ctx.fillStyle = 'rgba(255,196,46,0.14)'; ctx.fillRect(M + 12, yl - 36, CW - 24, 50); }
                ctx.fillStyle = k === 0 ? COR.ouro : COR.mudo; ctx.font = `800 26px ${FONTE}`;
                ctx.fillText(String(k + 1), M + IN, yl);
                ctx.fillStyle = COR.txt; ctx.font = `700 28px ${FONTE}`;
                ctx.fillText(cortar(ctx, c.nome, xCol(0) - 70 - (M + IN + 44)), M + IN + 44, yl);
                [c.p, c.j, c.v, c.e, c.d, c.sg].forEach((v, i) => {
                    ctx.fillStyle = i === 0 ? COR.txt : COR.mudo; ctx.font = `${i === 0 ? 800 : 600} 26px ${FONTE}`;
                    direita(String(v), xCol(i), yl);
                });
            });
            y += H_TAB + GAP;
        }

        // artilharia
        if (H_ART) {
            card(H_ART); tituloSecao('Artilharia');
            arts.forEach((a, k) => {
                const yl = y + 92 + 40 + k * 52;
                if (k > 0) { ctx.fillStyle = COR.linha; ctx.fillRect(M + IN, yl - 38, CW - IN * 2, 2); }
                ctx.fillStyle = k < 3 ? COR.ouro : COR.mudo; ctx.font = `800 28px ${FONTE}`;
                ctx.fillText(String(k + 1), M + IN, yl);
                ctx.fillStyle = COR.txt; ctx.font = `${k < 3 ? 700 : 500} 28px ${FONTE}`;
                ctx.fillText(cortar(ctx, a.nome, CW - IN * 2 - 220), M + IN + 56, yl);
                ctx.fillStyle = k === 0 ? COR.ouro : COR.txt; ctx.font = `800 28px ${FONTE}`;
                direita(a.gols + (a.gols === 1 ? ' gol' : ' gols'), M + CW - IN, yl);
            });
            y += H_ART + GAP;
        }

        // confrontos
        if (H_JOG) {
            card(H_JOG); tituloSecao('Jogos');
            const xm = M + CW / 2 + 60;   // centro do placar
            jogos.forEach((j, k) => {
                const yl = y + 92 + 40 + k * 52;
                if (k > 0) { ctx.fillStyle = COR.linha; ctx.fillRect(M + IN, yl - 38, CW - IN * 2, 2); }
                ctx.fillStyle = COR.mudo; ctx.font = `600 22px ${FONTE}`;
                ctx.fillText(j.rotulo.replace('Rodada ', 'R').replace('Jogo ', 'J'), M + IN, yl);
                const venceuA = j.ga > j.gb, venceuB = j.gb > j.ga;
                ctx.font = `${venceuA ? 800 : 500} 26px ${FONTE}`; ctx.fillStyle = venceuA ? COR.txt : COR.mudo;
                direita(cortar(ctx, j.a, xm - 70 - (M + IN + 70)), xm - 62, yl);
                ctx.fillStyle = COR.txt; ctx.font = `800 28px ${FONTE}`;
                const pl = j.ga + ' x ' + j.gb; ctx.fillText(pl, xm - ctx.measureText(pl).width / 2, yl);
                ctx.font = `${venceuB ? 800 : 500} 26px ${FONTE}`; ctx.fillStyle = venceuB ? COR.txt : COR.mudo;
                const larguraB = M + CW - IN - (xm + 62) - (j.extra ? 150 : 0);
                ctx.fillText(cortar(ctx, j.b, larguraB), xm + 62, yl);
                if (j.extra) { ctx.fillStyle = COR.ouro; ctx.font = `600 20px ${FONTE}`; direita(cortar(ctx, j.extra, 145), M + CW - IN, yl); }
            });
            if (r.jogos.length > MAX_JOGOS) {
                ctx.fillStyle = COR.mudo; ctx.font = `600 24px ${FONTE}`;
                ctx.fillText(`+ ${r.jogos.length - MAX_JOGOS} jogos (veja no app)`, M + IN, y + H_JOG - 30);
            }
            y += H_JOG + GAP;
        }

        // rodapé
        const yr = H - RODAPE + 40;
        ctx.fillStyle = COR.linha; ctx.fillRect(M, yr - 10, CW, 2);
        ctx.fillStyle = COR.txt; ctx.font = `800 32px ${FONTE}`;
        const marca = 'Feito com Cabeção Sorteios Pro';
        ctx.fillText(marca, (W - ctx.measureText(marca).width) / 2, yr + 46);
        ctx.fillStyle = COR.mudo; ctx.font = `500 24px ${FONTE}`;
        const conv = 'Sorteio equilibrado · placar, tabela e artilharia ao vivo';
        ctx.fillText(conv, (W - ctx.measureText(conv).width) / 2, yr + 86);

        return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Falha ao gerar a imagem')), 'image/jpeg', 0.9));
    }

    async function compartilhar(times, opcoes) {
        return enviarImagem(await gerar(times, opcoes), 'times', (opcoes && opcoes.texto) || 'Times de hoje!');
    }
    async function compartilharResumo(r, opcoes) {
        return enviarImagem(await gerarResumo(r, opcoes), 'resultado', (opcoes && opcoes.texto) || 'Resultado do racha!');
    }

    async function enviarImagem(blob, prefixo, texto) {
        const nome = prefixo + '-' + new Date().toISOString().slice(0, 10) + '.jpg';
        let arquivo = null;
        try { arquivo = new File([blob], nome, { type: 'image/jpeg' }); } catch (e) { /* navegador antigo */ }
        if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
            try {
                await navigator.share({ files: [arquivo], text: texto });
                return 'compartilhado';
            } catch (e) {
                if (e && e.name === 'AbortError') return 'cancelado';
            }
        }
        // sem suporte a compartilhar arquivo: baixa a imagem
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nome;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        return 'baixado';
    }

    window.ImagemTimes = { gerar, compartilhar, gerarResumo, compartilharResumo };
})();
