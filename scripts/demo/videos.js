// videos.js — grava as telas da apresentação do Cabeção Arenas (arenas/video) a partir da demonstração.
//   node scripts/demo/montar.js pasta && python3 -m http.server 8802 -d pasta
//   NODE_PATH=$(npm root -g) node scripts/demo/videos.js http://localhost:8802 arenas/video      (precisa do ffmpeg)
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const [, , BASE, SAIDA] = process.argv;
const ROTEIROS = {
    cliente: ['/arenas/reservar.html?a=arena-cabecao', async (t) => { await t.espera(700); await t.toque('.dia:nth-child(3)'); await t.espera(900); await t.rolar(330); await t.toque('[data-hora]:not([disabled])', 3); await t.espera(900); await t.escrever('#pd-nome', 'Rafael Lima'); await t.escrever('#pd-fone', '88995550111'); await t.toque('#pd-ok'); await t.espera(2600); }],
    dono: ['/arenas/painel.html#pedidos', async (t) => { await t.espera(900); await t.toque('[data-aceitar]'); await t.espera(1500); await t.toque('#sheet .btn[data-fechar]'); await t.espera(700); await t.toque('[data-aba="agenda"]'); await t.espera(900); await t.toque('.ag-dias button:nth-child(3)'); await t.espera(1300); await t.rolar(300); await t.espera(1900); }]
};
(async () => {
    const b = await chromium.launch();
    await Promise.all(Object.entries(ROTEIROS).map(async ([nome, [url, roteiro]]) => {
        const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
        await c.route(/^https:\/\//, (r) => r.abort());
        const p = await c.newPage(); await p.goto(BASE + url); await p.waitForTimeout(2600);
        await p.addStyleTag({ content: '.dedo{position:fixed;z-index:9999;width:46px;height:46px;margin:-23px;border-radius:50%;background:rgba(255,255,255,.3);border:2px solid rgba(255,255,255,.85);pointer-events:none;animation:dedo .55s both}@keyframes dedo{0%{opacity:0;transform:scale(1.7)}45%{opacity:1;transform:scale(1)}65%{transform:scale(.82)}100%{opacity:0}}' });
        const quadros = [], cdp = await c.newCDPSession(p);
        cdp.on('Page.screencastFrame', (f) => { quadros.push([f.metadata.timestamp, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 780, maxHeight: 1560 });
        const t = {
            espera: (ms) => p.waitForTimeout(ms),
            toque: async (s, n = 0) => {
                const alvo = p.locator(s).nth(n), r = await alvo.boundingBox();
                await p.evaluate(([x, y]) => { const d = document.createElement('i'); d.className = 'dedo'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); setTimeout(() => d.remove(), 560); }, [r.x + r.width / 2, r.y + r.height / 2]);
                await p.waitForTimeout(300); await alvo.evaluate((e) => e.click());
            },
            rolar: async (y) => { await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y); await p.waitForTimeout(800); },
            escrever: async (s, txt) => { await p.fill(s, ''); for (const l of txt) { await p.locator(s).press(l === ' ' ? 'Space' : l); await p.waitForTimeout(35); } }
        };
        await roteiro(t);
        await cdp.send('Page.stopScreencast');
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-')), linhas = [];
        quadros.forEach(([em, dado], i) => { const f = path.join(dir, String(i).padStart(4, '0') + '.jpg'); fs.writeFileSync(f, Buffer.from(dado, 'base64')); linhas.push(`file '${f}'`, 'duration ' + Math.max(0.01, (i + 1 < quadros.length ? quadros[i + 1][0] : em + 1.2) - em).toFixed(3)); });
        fs.writeFileSync(path.join(dir, 'lista.txt'), linhas.join('\n'));
        const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
        ff('-f', 'concat', '-safe', '0', '-i', path.join(dir, 'lista.txt'), '-vf', 'fps=30,scale=540:-2:flags=lanczos', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', path.join(SAIDA, nome + '.mp4'));
        ff('-i', path.join(SAIDA, nome + '.mp4'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', path.join(SAIDA, nome + '.webp'));
        console.log(nome, quadros.length, 'quadros');
        await c.close();
    }));
    // telas paradas
    for (const [nome, url, sel] of [['calendario', '/arenas/painel.html', '[data-calendario]'], ['agenda', '/arenas/painel.html', null], ['pagina', '/arenas/reservar.html?a=arena-cabecao', null], ['caixa', '/arenas/painel.html#caixa', null]]) {
        const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, reducedMotion: 'reduce', colorScheme: 'dark', serviceWorkers: 'block' });
        await c.route(/^https:\/\//, (r) => r.abort()); const p = await c.newPage(); await p.goto(BASE + url); await p.waitForTimeout(2600);
        if (nome === 'agenda') { await p.evaluate(() => document.querySelector('.ag-dias button:nth-child(3)').click()); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); }
        if (sel) { await p.click(sel); await p.waitForTimeout(900); }
        const f = path.join(os.tmpdir(), nome + '.png'); await p.screenshot({ path: f });
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-vf', 'scale=540:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '84', path.join(SAIDA, nome + '.webp')]); await c.close();
    }
    await b.close();
})().catch((e) => { console.error(e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
