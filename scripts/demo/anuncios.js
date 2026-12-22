// anuncios.js — faz os 3 vídeos do anúncio do sorteio (img/anuncios): 10 segundos, em pé, sem som, com as telas de verdade do app.
//   node scripts/demo/montar.js pasta && python3 -m http.server 8802 -d pasta
//   NODE_PATH=$(npm root -g) node scripts/demo/anuncios.js http://localhost:8802 img/anuncios [1|2|3] [segundo]     (precisa do ffmpeg)
// Primeiro fotografa o app passo a passo; depois monta quadro por quadro. Com [segundo], sai só a foto daquele instante.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const [, , BASE, SAIDA, SO, INSTANTE] = process.argv, FPS = 30, DURA = 10, L = 390, A = 800;
const suave = (x) => (x = Math.max(0, Math.min(1, x)), x * x * (3 - 2 * x));

// ---------- 1) fotos do app. Cada passo: { f: foto, em: segundo em que entra, dedo: [x, y] } ----------
async function fotografar(b, dir, n) {
    const c = await b.newContext({ viewport: { width: L, height: A }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
    await c.route(/^https:\/\//, (x) => x.abort());
    const p = await c.newPage(), passos = []; let k = 0;
    const abre = async (u) => { await p.goto(BASE + u); await p.waitForTimeout(2500); await p.addStyleTag({ content: '.toasts,.toast,#aviso{display:none!important}*{scrollbar-width:none}' }); };
    const foto = async (em, extra) => { const f = `${n}-${k++}.jpg`; await p.screenshot({ path: path.join(dir, f), type: 'jpeg', quality: 94 }); passos.push({ f, em, ...extra }); };
    const centro = (s, i = 0) => p.evaluate(([s, i]) => { const q = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length)[i].getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, [s, i]);
    const toca = async (s, i, em, espera = 500) => { passos.push({ dedo: await centro(s, i), em }); await p.evaluate(([s, i]) => [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length)[i].click(), [s, i]); await p.waitForTimeout(espera); };
    // rolagem: uma foto por quadro
    const rola = async (s, ate, em, dura) => { const n0 = Math.round(dura * FPS), de = await p.evaluate((s) => (s ? document.querySelector(s) : document.scrollingElement).scrollTop, s); for (let i = 1; i <= n0; i++) { await p.evaluate(([s, y]) => { (s ? document.querySelector(s) : document.scrollingElement).scrollTop = y; }, [s, de + (ate - de) * suave(i / n0)]); await foto(em + i / FPS); } };
    if (n === 1) {
        await abre('/presenca.html?c=RACHA234'); await foto(0);
        await rola(null, await p.evaluate(() => document.querySelector('.entrar').getBoundingClientRect().top + scrollY - 16), 3.3, .7);
        await toca('.nome-op:not(:disabled)', 1, 4.9); await p.evaluate(() => scrollTo(0, document.querySelector('.entrar').getBoundingClientRect().top + scrollY - 16)); await foto(5.1);
        await toca('[data-confirmar="vou"]', 0, 6.3, 1500); await p.evaluate(() => scrollTo(0, 0)); await foto(6.5);
    } else if (n === 2) {
        await abre('/index.html'); await p.evaluate(() => { document.querySelector('[data-tab="tab-sorteio"]').click(); document.getElementById('btn-marcar-todos').click(); }); await p.waitForTimeout(500);
        await p.evaluate(() => [0, 1, 2, 3, 4, 5].forEach((i) => document.querySelectorAll('.chk-presenca')[i].click())); await p.waitForTimeout(500); await foto(0);
        for (let i = 0; i < 6; i++) { await toca('.figurinha label', i, 3 + i * .27, 350); await foto(3.1 + i * .27); }
        await toca('#btn-sortear', 0, 5.3, 300); await p.waitForSelector('#resultado-sorteio:not(.hidden)'); await p.waitForTimeout(1500); await foto(5.6, { sobe: 1 });
        const rol = await p.evaluate(() => { let e = document.querySelector('.campinho'); while (e && !(e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.setAttribute('data-rola', ''); return document.querySelectorAll('.campinho')[1].getBoundingClientRect().top - e.getBoundingClientRect().top - 90; });
        await rola('[data-rola]', rol, 6.9, .8);
    } else {
        await abre('/index.html'); await p.evaluate(() => document.querySelector('[data-tab="tab-financeiro"]').click()); await p.waitForTimeout(700); await foto(0);
        await toca('[data-cx-pagar]', 0, 4.2, 900); await foto(4.4); await toca('[data-cx-pagar]', 0, 5.8, 900); await foto(6);
    }
    await c.close(); return passos;
}

// ---------- 2) roteiro de cada vídeo: gancho (0 a 2,2), passos no celular (2,2 a 8), marca (8 a 10) ----------
const balao = (t, lado, em) => `<p class="bl ${lado}" data-em="${em}">${t}</p>`;
const ROTEIRO = {
    1: { fundo: 'topo', lugar: '78% 50%', gancho: '<h1>Quem vai<br>pro racha?</h1>' + balao('Quem vai hoje?', 'd', .5) + balao('Talvez', 'e', .85) + balao('Depois eu falo', 'e', 1.15) + balao('Gente???', 'd', 1.5),
        frases: [[2.3, 'Mande o link<br>no grupo'], [4.1, 'Cada um toca<br>no próprio nome'], [6.5, 'Pronto,<br>lista feita']], camera: [[2.2, 1, 0], [4, 1.1, -10], [6.2, 1.1, -10], [6.7, 1, 0]], fim: 'Lista de presença<br>por link' },
    2: { fundo: 'capa', lugar: '82% 50%', gancho: '<h1>Time torto<br>de novo?</h1><div class="pl" data-em=".6"><span>7</span><i>×</i><span>0</span></div>',
        frases: [[2.3, 'Marque<br>quem veio'], [4.75, 'Toque em<br>Sortear'], [5.8, 'Times iguais<br>na hora']], camera: [[2.2, 1, 0], [3, 1.08, -60], [5, 1.08, -60], [5.6, 1, 0]], fim: 'Times equilibrados<br>pelas estrelas' },
    3: { fundo: 'arena', lugar: '10% 50%', gancho: '<h1>Quem tá<br>devendo?</h1>' + ['Gui', 'Paulinho', 'Bruninho'].map((x, i) => `<p class="cd" data-em="${.55 + i * .3}">${x}<b>?</b></p>`).join(''),
        frases: [[2.3, 'O caixa mostra<br>quem falta'], [4, 'Recebeu?<br>Marque pago'], [6.1, 'Todo mundo<br>em dia']], camera: [[2.2, 1, 0], [3.9, 1.12, -150], [6.2, 1.12, -150], [7, 1.04, -40]], fim: 'O caixa do racha<br>organizado' }
};
const palco = (r, passos) => `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/cabecao.css"><style>
*{box-sizing:border-box;margin:0}html,body{width:360px;height:640px;overflow:hidden;background:#040b07!important;color:#fff;font-family:Archivo,sans-serif;font-stretch:112%}
.k{position:absolute;inset:0}.ft{inset:-24px;background-size:cover}#f1{background-image:url(/img/fundos/${r.fundo}.webp);background-position:${r.lugar}}#f2{background-image:url(/img/fundos/entrada.webp);background-position:50% 62%}
#veu{background:radial-gradient(120% 80% at 50% 45%,transparent 30%,rgba(0,0,0,.62)),linear-gradient(rgba(2,8,5,.72),rgba(2,8,5,.12) 45%,rgba(2,8,5,.55))}.po{position:absolute;border-radius:50%;background:#ffe2a0;filter:blur(1px)}
h1{position:absolute;left:44px;right:44px;top:150px;font-size:45px;font-weight:850;line-height:1.02;letter-spacing:-.01em;text-shadow:0 4px 30px rgba(0,0,0,.7)}
.bl{position:absolute;padding:10px 15px;border-radius:17px;font-size:17px;font-weight:600;background:#20302a;box-shadow:0 10px 26px rgba(0,0,0,.45)}.bl.d{right:46px;background:#1f7a48;border-bottom-right-radius:5px}.bl.e{left:46px;border-bottom-left-radius:5px}
.bl:nth-of-type(1){top:286px}.bl:nth-of-type(2){top:337px}.bl:nth-of-type(3){top:388px}.bl:nth-of-type(4){top:439px}
.pl{position:absolute;left:44px;top:276px;display:flex;align-items:center;gap:18px;font-size:120px;font-weight:850;line-height:1}.pl i{font-style:normal;font-size:46px;color:#ffc42e}.pl span:last-child{color:rgba(255,255,255,.45)}
.cd{position:absolute;left:44px;right:44px;height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-radius:14px;background:rgba(18,30,24,.92);box-shadow:0 10px 26px rgba(0,0,0,.45);font-size:19px;font-weight:650}.cd b{color:#ffc42e;font-size:26px}.cd:nth-of-type(1){top:286px}.cd:nth-of-type(2){top:346px}.cd:nth-of-type(3){top:406px}
#janela{perspective:1100px;-webkit-mask:linear-gradient(transparent 140px,#000 156px);mask:linear-gradient(transparent 140px,#000 156px)}#frase{position:absolute;left:36px;right:36px;top:66px;height:72px;display:grid;place-items:center;text-align:center;font-size:28px;font-weight:830;line-height:1.08;text-shadow:0 3px 20px rgba(0,0,0,.8)}
#cel{position:absolute;left:50%;top:158px;width:${L + 22}px;height:${A + 22}px;margin-left:-${(L + 22) / 2}px;padding:11px;border-radius:56px;background:linear-gradient(135deg,#5a625e,#0b0e0d 20%,#0b0e0d 80%,#454d49);box-shadow:0 0 0 2px #000,0 70px 110px -20px #000,0 0 140px rgba(255,196,60,.16);transform-origin:50% 0}
#tela{position:relative;width:${L}px;height:${A}px;border-radius:45px;overflow:hidden;background:#080b09}#tela img{position:absolute;inset:0;width:${L}px;height:${A}px;visibility:hidden}
#dedo{position:absolute;width:64px;height:64px;margin:-32px;border-radius:50%;background:rgba(255,255,255,.34);border:2.5px solid #fff}
#fim{display:grid;place-content:center;justify-items:center;text-align:center;padding-bottom:40px}#fim img{width:132px}#fim strong{margin-top:20px;font-size:31px;font-weight:850;line-height:1.05}#fim strong em{font-style:normal;color:#ffc42e}#fim span{margin-top:14px;font-size:20px;font-weight:600;line-height:1.3;color:#dfe9e3}
</style><div class="k ft" id="f1"></div><div class="k ft" id="f2"></div><div class="k" id="veu"></div><div class="k" id="po"></div>
<div class="k" id="cena1">${r.gancho}</div><div class="k" id="cena2"><div id="frase"><span></span></div><div class="k" id="janela"><div id="cel"><div id="tela">${passos.filter((x) => x.f).map((x) => `<img src="/_f/${x.f}">`).join('')}<div id="dedo"></div></div></div></div></div>
<div class="k" id="fim"><img src="/img/marca.webp"><strong>Cabeção<br>Sorteios <em>Pro</em></strong><span>${r.fim}</span></div>
<script>const R=${JSON.stringify({ frases: r.frases, camera: r.camera })},P=${JSON.stringify(passos)},$=(i)=>document.getElementById(i);
const c=(x)=>Math.max(0,Math.min(1,x)),io=(x)=>(x=c(x),x*x*(3-2*x)),ex=(x)=>1-Math.pow(1-c(x),4);
const imgs=[...document.querySelectorAll('#tela img')],F=P.filter(x=>x.f),D=P.filter(x=>x.dedo);
let g=7;const rnd=()=>(g=(g*16807)%2147483647)/2147483647;const po=Array.from({length:26},()=>{const e=document.createElement('i');e.className='po';const o={e,x:rnd()*360,y:rnd()*640,v:6+rnd()*14,s:1+rnd()*2.6,f:rnd()*6};e.style.width=e.style.height=o.s+'px';$('po').append(e);return o});
window.quadro=(t)=>{
 const s1=1-io((t-2)/.35),s3=io((t-8)/.4),s2=io((t-2)/.3)*(1-s3);
 $('f1').style.opacity=s1;$('f1').style.transform='scale('+(1.02+t*.03)+')';$('f2').style.opacity=1-s1;$('f2').style.transform='scale('+(1+t*.014)+')';
 po.forEach(o=>{const y=((o.y-o.v*t)%640+640)%640;o.e.style.transform='translate('+(o.x+Math.sin(t*.7+o.f)*9)+'px,'+y+'px)';o.e.style.opacity=.18+.22*Math.sin(t*1.6+o.f)});
 $('cena1').style.opacity=s1;$('cena1').style.transform='translateY('+(-(1-s1)*40)+'px)';const h=document.querySelector('h1');h.style.opacity=ex(t/.45);h.style.transform='translateY('+(1-ex(t/.6))*34+'px)';
 document.querySelectorAll('[data-em]').forEach(e=>{const k=ex((t-e.dataset.em)/.38);e.style.opacity=k;e.style.transform='translateY('+(1-k)*22+'px) scale('+(.86+.14*k)+')'});
 $('cena2').style.opacity=s2;const ent=ex((t-2.1)/1);let z=R.camera[0][1],y=R.camera[0][2];for(let i=1;i<R.camera.length;i++){const a=R.camera[i-1],b=R.camera[i];if(t>=a[0]){const k=io((t-a[0])/Math.min(.9,b[0]-a[0]));z=a[1];y=a[2];if(t>=b[0]-.6){const q=io((t-b[0]+.6)/.6);z=a[1]+(b[1]-a[1])*q;y=a[2]+(b[2]-a[2])*q}}}
 const base=.655;$('cel').style.transform='translateY('+((1-ent)*260+y*base*z+s3*60)+'px) rotateY('+(-22*(1-ent)+Math.sin(t*.8)*2.2)+'deg) rotateX('+(14*(1-ent)+1.5)+'deg) scale('+base*z+')';
 let fi=-1;R.frases.forEach((x,i)=>{if(t>=x[0])fi=i});const sp=$('frase').firstChild;if(fi<0)sp.style.opacity=0;else{if(sp.dataset.i!=fi){sp.innerHTML=R.frases[fi][1];sp.dataset.i=fi}const px=R.frases[fi+1],k=ex((t-R.frases[fi][0])/.4),so=px?io((t-px[0]+.18)/.18):0;sp.style.display='block';sp.style.opacity=k*(1-so);sp.style.transform='translateY('+((1-k)*20-so*12)+'px)'}
 let n=0;F.forEach((x,i)=>{if(t>=x.em)n=i});imgs.forEach((e,i)=>{const at=i===n,k=at?c((t-F[i].em)/(F[i].sobe?.45:.16)):0,ant=i===n-1&&t<F[n].em+.5;e.style.visibility=at||ant?'visible':'hidden';e.style.zIndex=at?2:1;const liso=F[i].em===0||(n&&F[n].em-F[n-1].em<.05);e.style.opacity=at&&!liso?io(k):1;e.style.transform=at&&F[i].sobe?'translateY('+(1-ex(k))*160+'px)':''});
 const d=D.find(x=>t>=x.em-.22&&t<x.em+.3),E=$('dedo');if(!d)E.style.opacity=0;else{const k=t-d.em;E.style.left=d.dedo[0]+'px';E.style.top=d.dedo[1]+'px';E.style.opacity=k<0?io((k+.22)/.16):1-io((k-.06)/.24);E.style.transform='scale('+(k<0?1.5-.6*io((k+.22)/.22):.9+k*1.6)+')';E.style.zIndex=5}
 const kf=ex((t-8)/.7),kt=ex((t-8.15)/.5),ks=ex((t-8.35)/.5);$('fim').style.opacity=s3;$('fim').children[0].style.transform='scale('+(.7+.3*kf+(t-8)*.012)+') rotate('+(1-kf)*-14+'deg)';$('fim').children[1].style.cssText='opacity:'+kt+';transform:translateY('+(1-kt)*18+'px)';$('fim').children[2].style.cssText='opacity:'+ks+';transform:translateY('+(1-ks)*14+'px)';
};</script>`;

(async () => {
    fs.mkdirSync(SAIDA, { recursive: true });
    const b = await chromium.launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anuncio-'));
    await Promise.all([1, 2, 3].filter((n) => !+SO || n === +SO).map(async (n) => {
        const passos = await fotografar(b, dir, n), html = palco(ROTEIRO[n], passos), total = FPS * DURA;
        const pagina = async () => { const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, serviceWorkers: 'block' }); await c.route('**/_palco', (r) => r.fulfill({ contentType: 'text/html', body: html })); await c.route('**/_f/*', (r) => r.fulfill({ path: path.join(dir, path.basename(r.request().url())), contentType: 'image/jpeg' })); const p = await c.newPage(); p.on('pageerror', (e) => console.log(n, e.message)); await p.goto(BASE + '/_palco'); await p.evaluate(async () => { document.documentElement.dataset.tema = 'escuro'; await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); }); return p; };
        const tira = async (p, i, f) => { await p.evaluate((t) => window.quadro(t), i / FPS); await p.screenshot({ path: f, type: 'jpeg', quality: 95 }); };
        if (INSTANTE) { const p = await pagina(); for (const t of INSTANTE.split(',')) await tira(p, t * FPS, path.join(SAIDA, `${n}-${t}s.jpg`)); return; }
        await Promise.all([0, 1].map(async (m) => { const p = await pagina(); for (let i = m; i < total; i += 2) await tira(p, i, path.join(dir, `v${n}-${String(i).padStart(4, '0')}.jpg`)); }));
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, `v${n}-%04d.jpg`), '-c:v', 'libx264', '-profile:v', 'high', '-crf', '25', '-maxrate', '2200k', '-bufsize', '4400k', '-preset', 'slow', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-vf', 'scale=1080:1920:out_range=tv', '-an', '-movflags', '+faststart', path.join(SAIDA, n + '.mp4')]);
        console.log(n, 'pronto', (fs.statSync(path.join(SAIDA, n + '.mp4')).size / 1e6).toFixed(2) + ' MB');
    }));
    await b.close(); fs.rmSync(dir, { recursive: true });
})().catch((e) => { console.error(e.message); process.exit(1); });
