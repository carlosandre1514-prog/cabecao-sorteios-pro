
    // Anúncio de quem não é Pro: um vídeo curto em pé, sorteado a cada vez, antes do sorteio e ao encerrar o campeonato.
    // Pode ser pulado depois de 7 segundos (seta no canto) e no fim entra um cartão com X. Já vem ligado: desliga e troca
    // por vídeos de anunciantes no painel de administração; sem nenhum cadastrado, passam os do próprio Cabeção (CASA).
    const Anuncio = (() => {
        const BANCO = 'https://studio-7737408264-35a36-default-rtdb.firebaseio.com', PULO = 7;
        // vídeos do próprio Cabeção (scripts/demo/anuncios.js): sem som, com as frases no próprio vídeo
        const CASA = [1, 2, 3].map((n) => ({ url: `img/anuncios/${n}.mp4`, mudo: true }));
        const FIM = {
            sorteio: ['Sorteie sem esperar', 'Ir para o sorteio', 'Fechar e ir para o sorteio'],
            campeonato: ['Jogue sem anúncio', 'Ver o resultado', 'Fechar e ver o resultado']
        };
        const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
        const SETA = svg('<path d="M6 5.5l9 6.5-9 6.5z"/><path d="M18.5 5.5v13"/>'), XIS = svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>');
        const SOM = svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'), MUDO = svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>');
        let lista = null, carregando = null, jaViu = false;
        // Sem fetch (navegador antigo, WebView estranho ou ambiente de teste) o app não quebra: fica sem anúncio
        const carregar = () => carregando || (carregando = Promise.resolve().then(() => {
            if (typeof fetch !== 'function') { lista = []; return; }
            return Promise.all([
                fetch(BANCO + '/anuncios_sorteio_ativo.json').then(r => r.json()),
                fetch(BANCO + '/anuncios_sorteio.json').then(r => r.json())
            ]).then(([ativo, v]) => {
                const deFora = Object.values(v || {}).filter(x => x && /^https:\/\//.test(x.url || ''));
                lista = ativo === false ? [] : deFora.length ? deFora : CASA;
            }).catch(() => { carregando = null; });   // sem internet agora: tenta de novo na próxima vez
        }));
        carregar();   // já deixa pronto; assim o sorteio não espera a internet

        // embaralhado: só repete um vídeo depois de passar todos, e nunca o mesmo duas vezes seguidas
        const daVez = () => {
            let vistos = [];
            try { vistos = JSON.parse(localStorage.getItem('cab_ad_vistos') || '[]'); } catch (e) { /* ok */ }
            if (!Array.isArray(vistos)) vistos = [];
            const ultimo = vistos[vistos.length - 1];
            let livres = lista.filter(x => !vistos.includes(x.url));
            if (!livres.length) { vistos = []; livres = lista.length > 1 ? lista.filter(x => x.url !== ultimo) : lista; }
            const ad = livres[Math.floor(Math.random() * livres.length)] || lista[0];
            try { localStorage.setItem('cab_ad_vistos', JSON.stringify(vistos.concat(ad.url).slice(-30))); } catch (e) { /* ok */ }
            return ad;
        };

        // onde: 'sorteio' ou 'campeonato'. Devolve 'pro' se a pessoa pediu para conhecer o Pro no cartão final.
        const mostrar = (onde) => new Promise((resolve) => {
            if (window.Monetizacao && Monetizacao.isPro()) return resolve('');   // quem é Pro não vê anúncio
            // foi ver o Pro pelo cartão final e voltou para sortear: não passa outro
            if (jaViu && onde === 'sorteio') { jaViu = false; return resolve(''); }
            if (!lista) carregar();
            if (!lista || !lista.length || navigator.onLine === false) return resolve('');
            const ad = daVez(), [titulo, sair, fecharRotulo] = FIM[onde], box = document.createElement('div');
            box.className = 'anuncio-sorteio'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Publicidade');
            box.innerHTML = `<video playsinline preload="auto"></video><div class="as-topo"><div class="as-barras" aria-hidden="true"><i><b></b></i></div>
                <div class="as-linha"><span class="as-tag">Publicidade</span><button type="button" class="as-bt as-pular" disabled aria-label="Pular anúncio"><svg class="as-anel" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9"/></svg><span>${PULO}</span></button></div></div>
                <button type="button" class="as-bt as-som"></button>`;
            const v = box.querySelector('video'), pular = box.querySelector('.as-pular'), som = box.querySelector('.as-som'), barra = box.querySelector('.as-barras b');
            let visto = 0, parado = 0, ultimo = 0, passou = false, acabou = false, noFim = false;
            const fechar = (saida) => { if (acabou) return; acabou = true; clearInterval(t); try { v.pause(); } catch (e) { /* ok */ } v.removeAttribute('src'); box.remove(); resolve(saida || ''); };
            const desenharSom = () => { som.innerHTML = v.muted ? MUDO : SOM; som.setAttribute('aria-label', v.muted ? 'Ligar o som' : 'Tirar o som'); };
            const tocar = () => { const p = v.play(); if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError' && !v.muted) { v.muted = true; desenharSom(); tocar(); } }); };
            // vídeo que não chegou a tocar não mostra o cartão: vai direto
            const seguir = () => { if (!acabou && !noFim) { if (passou) cartao(); else fechar(''); } };
            // cartão final: fecha no X e segue o que a pessoa ia fazer
            const cartao = () => {
                noFim = true; clearInterval(t); try { v.pause(); } catch (e) { /* ok */ }
                box.innerHTML = `<div class="as-fim"><img src="img/marca.webp" alt="" width="98" height="110"><h2>${titulo}</h2><p>No Pro não passa anúncio, o elenco não tem limite e o caixa do racha fica organizado.</p>
                    <button type="button" class="btn btn-ouro" data-pro>Conhecer o Pro</button><button type="button" class="btn-texto" data-sair>${sair}</button></div><button type="button" class="as-bt as-x" data-sair aria-label="${fecharRotulo}">${XIS}</button>`;
                box.onclick = (e) => { if (e.target.closest('[data-sair]')) fechar(''); else if (e.target.closest('[data-pro]')) { jaViu = onde === 'sorteio'; fechar('pro'); } };
                box.querySelector('.as-x').focus();
            };
            // conta só o tempo em que o vídeo andou; vídeo que não carrega ou trava 6 segundos não prende ninguém
            let marca = Date.now();
            const t = setInterval(() => {
                const passo = Math.min(1, (Date.now() - marca) / 1000); marca = Date.now();
                if (document.hidden) return;
                if (v.currentTime > ultimo) { visto += passo; parado = 0; ultimo = v.currentTime; passou = true; } else if ((parado += passo) > 6) return seguir();
                if (v.duration) barra.style.width = Math.min(100, v.currentTime / v.duration * 100) + '%';
                if (!pular.disabled) return;
                if (visto >= PULO) { pular.disabled = false; pular.classList.add('pode'); pular.innerHTML = SETA; } else {
                    pular.querySelector('circle').style.strokeDashoffset = visto / PULO * 100; pular.querySelector('span').textContent = Math.max(1, Math.ceil(PULO - visto));
                }
            }, 100);
            pular.onclick = seguir; v.onended = seguir; v.onerror = () => { if (v.getAttribute('src')) seguir(); };
            som.onclick = () => { v.muted = !v.muted; desenharSom(); };
            som.hidden = v.muted = !!ad.mudo;
            desenharSom(); document.body.appendChild(box); v.src = ad.url; tocar();
        });
        return { mostrar };
    })();
