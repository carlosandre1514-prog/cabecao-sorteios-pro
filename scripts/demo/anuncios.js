// anuncios.js — grava o material do anúncio: 3 vídeos de 10 segundos do app de verdade funcionando (dados inventados).
//   node scripts/demo/montar.js pasta && python3 -m http.server 8802 -d pasta
//   NODE_PATH=$(npm root -g) node scripts/demo/anuncios.js http://localhost:8802 saida [tela|fotos]      (precisa do ffmpeg)
// sem "tela": o app num celular sobre a foto do campo (720 x 1280). Com "tela": só a tela do app (1080 x 1920) e as fotos das telas (1440 x 2560), uma por arquivo.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const [, , BASE, SAIDA, MODO] = process.argv, TELA = /^(tela|fotos)$/.test(MODO || ''), DURA = 10000;
const VP = TELA ? { viewport: { width: 405, height: 720 }, deviceScaleFactor: 1080 / 405 } : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 }, [L, A] = TELA ? [1080, 1920] : [720, 1280];
const palco = (pag) => TELA ? `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;overflow:hidden;background:#080b09}iframe{width:100vw;height:100vh;border:0;display:block}#c{transform:none!important}</style><div id="c"><iframe src="${pag}"></iframe></div>` : `<!doctype html><meta name="viewport" content="width=device-width"><style>
body{margin:0;height:640px;overflow:hidden;background:#050f09;perspective:1100px}
.f{position:absolute;inset:-20px;background:linear-gradient(rgba(3,10,6,.35),rgba(3,10,6,.1) 60%,rgba(3,10,6,.6)),url(/img/fundos/entrada.webp) 50% 60%/cover;animation:z 11s linear both}@keyframes z{to{transform:scale(1.14)}}
.c{position:absolute;left:50%;top:78px;width:390px;height:800px;margin-left:-195px;transform-origin:50% 0;transform:scale(.56) rotateY(-16deg) rotateX(7deg) translateY(60px);transition:transform 1.5s cubic-bezier(.3,.7,.2,1);border-radius:54px;padding:11px;background:linear-gradient(135deg,#4a524e,#0b0e0d 22%,#0b0e0d 78%,#3c4440);box-shadow:0 0 0 2px #000,0 60px 90px -20px rgba(0,0,0,.85),0 0 120px rgba(255,196,60,.10);box-sizing:content-box}
iframe{width:390px;height:800px;border:0;border-radius:44px;display:block;background:#080b09}</style><div class="f"></div><div class="c" id="c"><iframe src="${pag}"></iframe></div>`;
const cam = (p, s, y = 0) => p.evaluate((t) => { document.getElementById('c').style.transform = t; }, `scale(${s}) translateY(${y}px)`);
const aba = (t, id) => t.f.evaluate((id) => document.querySelector(`[data-tab="${id}"]`).click(), id);
const ROTEIROS = {
    // cada um confirma pelo link
    1: { pag: '/presenca.html?c=RACHA234', antes: async () => {},
        vai: async (t) => { await t.espera(500); await cam(t.p, .62); await t.espera(1100); await t.desce('.entrar', 14); await cam(t.p, .84, -60); await t.espera(1700); await t.toque('.nome-op:not(:disabled)', 1); await t.espera(1700); await t.toque('[data-confirmar="vou"]'); await t.espera(1500); await cam(t.p, .7, -20); } },
    // marca quem veio e sorteia
    2: { pag: '/index.html', antes: async (t) => { await aba(t, 'tab-sorteio'); await t.f.evaluate(() => document.getElementById('btn-marcar-todos').click()); await t.f.evaluate(() => [0, 1, 2, 3].forEach((i) => document.querySelectorAll('.chk-presenca')[i].click())); },
        vai: async (t) => { await t.espera(500); await cam(t.p, .84, -140); await t.espera(700); for (let i = 0; i < 4; i++) { await t.toque('.figurinha label', i); await t.espera(330); } await t.espera(300); await t.toque('#btn-sortear'); await t.f.waitForSelector('#resultado-sorteio:not(.hidden)'); await cam(t.p, .84, -100); await t.espera(1500); await t.rolar('.campinho', 1); await t.espera(1500); await cam(t.p, .62); } },
    // quem pagou, quem deve
    3: { pag: '/index.html', antes: (t) => aba(t, 'tab-financeiro'),
        vai: async (t) => { await t.espera(500); await cam(t.p, .66); await t.espera(1500); await cam(t.p, .82, -270); await t.espera(900); await t.toque('[data-cx-pagar]'); await t.espera(1700); await t.toque('[data-cx-pagar]'); await t.espera(1700); await cam(t.p, .64); await t.espera(600); } }
};
const naAba = (id, mais) => `document.querySelector('[data-tab="${id}"]').click();${mais || ''}`, TODOS = "document.getElementById('btn-marcar-todos').click();";
const ENTRAR = "scrollTo(0, document.querySelector('.entrar').getBoundingClientRect().top + scrollY - 14);", ESCOLHE = "document.querySelector('.nome-op:not(:disabled)').click();";
const FOTOS = [
    ['01-inicio', '/index.html', ''],
    ['02-lista-escolher-o-nome', '/presenca.html?c=RACHA234', ENTRAR],
    ['03-lista-vou-ou-nao-vou', '/presenca.html?c=RACHA234', ESCOLHE],
    ['04-lista-confirmado', '/presenca.html?c=RACHA234', ESCOLHE + "setTimeout(() => document.querySelector('[data-confirmar=vou]').click(), 600)"],
    ['05-marcar-quem-veio', '/index.html', naAba('tab-sorteio', TODOS + "document.querySelectorAll('.chk-presenca')[3].click();document.querySelectorAll('.chk-presenca')[7].click()")],
    ['06-times-sorteados', '/index.html', naAba('tab-sorteio', TODOS + "document.getElementById('btn-sortear').click()")],
    ['07-jogo-cronometro', '/index.html', naAba('tab-campeonato')],
    ['08-placar-ao-vivo', '/ao-vivo.html?c=PLACAR23', ''],
    ['09-caixa', '/index.html', naAba('tab-financeiro')]
];
const fotografar = (b) => FOTOS.map(async ([nome, pag, faz]) => {
    const c = await b.newContext({ ...VP, deviceScaleFactor: 1440 / 405, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' }); await c.route(/^https:\/\//, (x) => x.abort());
    const p = await c.newPage(); await p.goto(BASE + pag); await p.waitForTimeout(3000);
    await p.evaluate(faz); await p.waitForTimeout(4500);
    await p.evaluate(() => document.querySelectorAll('a[href$="menu.html"], .toast').forEach((x) => x.remove()));
    await p.screenshot({ path: path.join(SAIDA, nome + '.png') }); await c.close();
});
(async () => {
    fs.mkdirSync(SAIDA, { recursive: true });
    const b = await chromium.launch();
    if (MODO !== 'fotos') await Promise.all(Object.entries(ROTEIROS).map(async ([nome, r]) => {
        const c = await b.newContext({ ...VP, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
        await c.route(/^https:\/\//, (x) => x.abort()); await c.route('**/palco.html', (x) => x.fulfill({ contentType: 'text/html', body: palco(r.pag) }));
        const p = await c.newPage(); await p.goto(BASE + '/palco.html'); await p.waitForTimeout(3500);
        const f = p.frames()[1];
        await f.addStyleTag({ content: '.dedo{position:fixed;z-index:9999;width:58px;height:58px;margin:-29px;border-radius:50%;background:rgba(255,255,255,.32);border:2px solid rgba(255,255,255,.9);pointer-events:none;animation:dd .5s both}@keyframes dd{0%{transform:scale(1.7);opacity:0}45%{transform:scale(1);opacity:1}100%{transform:scale(.8);opacity:0}}a[href$="menu.html"]{display:none!important}' });
        const t = { p, f, espera: (ms) => p.waitForTimeout(ms),
            toque: (s, n = 0) => f.evaluate(async ([s, n]) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length)[n]; if (!e) throw new Error('sem ' + s); const q = e.getBoundingClientRect(), d = document.createElement('i'); d.className = 'dedo'; d.style.left = q.x + q.width / 2 + 'px'; d.style.top = q.y + q.height / 2 + 'px'; document.body.append(d); setTimeout(() => d.remove(), 520); await new Promise((z) => setTimeout(z, 200)); e.click(); }, [s, n]),
            rolar: (s, n) => f.evaluate(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [s, n]),
            desce: (s, folga) => f.evaluate(([s, folga]) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - folga, behavior: 'smooth' }), [s, folga]),
        };
        await r.antes(t); await p.waitForTimeout(500);
        await f.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove()));
        const quadros = [], cdp = await c.newCDPSession(p);
        cdp.on('Page.screencastFrame', (q) => { quadros.push([q.metadata.timestamp, q.data]); cdp.send('Page.screencastFrameAck', { sessionId: q.sessionId }).catch(() => {}); });
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: L, maxHeight: A });
        const ini = Date.now(); await r.vai(t).catch((e) => console.log(nome, e.message.split('\n')[0])); await p.waitForTimeout(Math.max(0, DURA + 300 - (Date.now() - ini)));
        await cdp.send('Page.stopScreencast');
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anuncio-')), linhas = [];
        quadros.forEach(([em, dado], i) => { const g = path.join(dir, String(i).padStart(4, '0') + '.jpg'); fs.writeFileSync(g, Buffer.from(dado, 'base64')); linhas.push(`file '${g}'`, 'duration ' + Math.max(0.01, (i + 1 < quadros.length ? quadros[i + 1][0] : em + 0.1) - em).toFixed(3)); });
        fs.writeFileSync(path.join(dir, 'lista.txt'), linhas.join('\n'));
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'lista.txt'), '-vf', `fps=30,scale=${L}:${A}:flags=lanczos,tpad=stop_mode=clone:stop_duration=6`, '-t', '10', '-c:v', 'libx264', '-crf', TELA ? '20' : '28', '-preset', TELA ? 'medium' : 'slow', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', path.join(SAIDA, nome + '.mp4')]);
        console.log(nome, quadros.length, 'quadros'); fs.rmSync(dir, { recursive: true });
        await c.close();
    }));
    if (TELA) await Promise.all(fotografar(b));
    await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
