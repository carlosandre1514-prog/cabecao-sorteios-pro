#!/usr/bin/env node
// Monta a demonstração completa para mostrar a alguém: um menu com todas as telas + o projeto com dados inventados.
//   node scripts/demo/publicar.js <pasta-de-destino> <pasta-das-fotos-das-telas>
// Sai:  <destino>/index.html (menu)  e  <destino>/app/... (o projeto inteiro, com o mesmo menu em app/menu.html)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DEST = path.resolve(process.argv[2]), FOTOS = path.resolve(process.argv[3]), APP = path.join(DEST, 'app');
execFileSync('node', [path.join(__dirname, 'montar.js'), APP, '--barra'], { stdio: 'inherit' });
fs.cpSync(FOTOS, path.join(APP, 'telas'), { recursive: true });

const aba = (t) => ['[data-tab="' + t + '"]'], mais = (s) => ['#btn-conta', s];
// foto, nome, o que tem, página, toques depois de abrir
const GRUPOS = [
    ['Organizador do racha', 'Cabeção Sorteios Pro: o app de quem monta a pelada.', [
        ['sp-inicio', 'Início', 'O próximo passo do racha', 'index.html'],
        ['sp-elenco', 'Elenco', 'Jogadores e estrelas', 'index.html', aba('tab-jogadores')],
        ['sp-sorteio', 'Sorteio', 'Marcar quem veio e sortear', 'index.html', aba('tab-sorteio')],
        ['sp-anuncio', 'Anúncio no sorteio', 'Quem não é Pro vê antes', 'index.html?gratis=1', ['[data-tab="tab-sorteio"]', '#btn-sortear']],
        ['sp-jogo', 'Jogo', 'Cronômetro, gols e tabela', 'index.html', aba('tab-campeonato')],
        ['sp-caixa', 'Caixa', 'Mensalistas e diárias', 'index.html', aba('tab-financeiro')],
        ['sp-rank', 'Ranking', 'Artilharia do racha', 'index.html', mais('[data-ir="tab-ranking"]')],
        ['sp-hist', 'Histórico', 'Campeonatos guardados', 'index.html', mais('[data-ir="tab-historico"]')],
        ['sp-perfil', 'Cara do racha', 'Nome, cor e escudo', 'index.html', mais('[data-mais="personalizar"]')],
        ['sp-plano', 'Plano Pro', 'O que o Pro libera', 'index.html', mais('[data-mais="plano"]')],
        ['sp-login', 'Entrar', 'Login e cadastro', 'index.html?login=1']
    ]],
    ['Jogador do racha', 'O que abre pelo link no grupo, sem instalar nada.', [
        ['sp-presenca', 'Lista de presença', 'Toca no nome e confirma', 'presenca.html?c=RACHA234'],
        ['sp-aovivo', 'Placar ao vivo', 'Para quem está em casa', 'ao-vivo.html?c=PLACAR23'],
        ['sp-conheca', 'Conheça o app', 'Página para divulgar', 'conheca.html']
    ]],
    ['Cliente da arena', 'Cabeção Arenas: quem quer alugar a quadra.', [
        ['ar-vitrine', 'Arenas', 'Busca, cidade e seus banners', 'arenas/index.html'],
        ['ar-reservar', 'Reservar', 'Dia, quadra e horário', 'arenas/reservar.html?a=arena-cabecao'],
        ['ar-enviado', 'Pedido enviado', 'Escolha um horário e mande', 'arenas/reservar.html?a=arena-cabecao', ['.dia:nth-child(3)', '[data-hora]']],
        ['ar-conta', 'Minha conta', 'Pedidos e respostas', 'arenas/conta.html']
    ]],
    ['Dono da arena', 'O painel de quem aluga.', [
        ['ar-agenda', 'Agenda', 'Todas as quadras no dia', 'arenas/painel.html'],
        ['ar-pedidos', 'Pedidos', 'Confirmar ou recusar', 'arenas/painel.html#pedidos'],
        ['ar-mensal', 'Mensalistas', 'Horários fixos', 'arenas/painel.html#mensalistas'],
        ['ar-caixa', 'Caixa', 'Recebido e a receber', 'arenas/painel.html#caixa'],
        ['ar-config', 'Minha arena', 'Quadras, fotos e horários', 'arenas/painel.html#arena'],
        ['ar-cf-pagamento', 'Pagamento', 'Na hora ou Pix da arena', 'arenas/painel.html#arena-pagamento'],
        ['ar-apres', 'Apresentação', 'Para vender aos donos', 'arenas/apresentacao.html']
    ]],
    ['Administração', 'Só você entra.', [
        ['ad-resumo', 'Resumo', 'Uso, vendas e pendências', 'admin/index.html'],
        ['ad-so', 'Sorteios Pro', 'Assinantes, preços e recebimento', 'admin/index.html#sorteios'],
        ['ad-arenas', 'Arenas', 'Aprovar e cadastrar', 'admin/index.html#arenas'],
        ['ad-suporte', 'Suporte', 'Mensagens', 'admin/index.html#suporte'],
        ['ad-anuncios', 'Anúncios', 'Banners e vídeos', 'admin/index.html#anuncios']
    ]]
];
const PARES = [['sp-jogo', 'Jogo'], ['sp-times', 'Times sorteados'], ['ar-reservar', 'Reservar quadra'], ['ar-agenda', 'Agenda da arena'], ['ad-resumo', 'Administração']];
const usadas = new Set([...GRUPOS.flatMap((g) => g[2].map((t) => t[0])), ...PARES.flatMap(([f]) => [f, 'antes-' + f])]);
usadas.forEach((f) => [f, ...(f.startsWith('antes-') ? [] : ['escuro/' + f])].forEach((n) => { if (!fs.existsSync(path.join(APP, 'telas', n + '.webp'))) throw new Error('falta a foto ' + n); }));

const corpo = (base) => {
    // cada tela tem a foto clara e a escura; aparece a do tema escolhido (a versão antiga só existe em uma)
    const uma = (f, alt, classe) => `<img${classe} src="${base}telas/${f}.webp" width="585" height="1266" alt="${alt}" loading="lazy">`;
    const img = (f, alt) => f.startsWith('antes-') ? uma(f, alt, '') : uma(f, alt, ' class="so-claro"') + uma('escuro/' + f, alt, ' class="so-escuro"');
    const link = ([f, nome, sub, url, toques], dentro) => `<a href="${base}${url}"${toques ? ` data-toques='${JSON.stringify(toques)}'` : ''}>${dentro || `${img(f, '')}<b>${nome}</b><span>${sub}</span>`}</a>`;
    const [org, , cli] = GRUPOS;
    return `<link rel="stylesheet" href="${base}css/cabecao.css">
<script src="${base}js/tema.js"></script>
<style>
html[data-tema=escuro] .so-claro,html:not([data-tema=escuro]) .so-escuro{display:none!important}
.topo{--foto:var(--foto-entrada);--foto-lugar:50% 60%;--veu:var(--veu-topo);padding-block:calc(env(safe-area-inset-top,0px) + 28px) 0;margin-top:calc(-1*env(safe-area-inset-top,0px));overflow:clip}
.topo,.faixa{padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
.dentro{max-width:1160px;margin-inline:auto;min-width:0}
.marca{display:flex;align-items:center;gap:12px;font-weight:750;font-size:17px}.marca img{width:40px;height:40px}
h1{margin:26px 0 12px;max-width:15ch;font-size:clamp(34px,8.5vw,52px);font-stretch:112%;font-weight:830;line-height:1.04}
.topo p{max-width:46ch;font-size:17px;color:var(--sobre-campo-2)}.topo p b{color:var(--sobre-campo)}
.capa{display:flex;justify-content:center;gap:clamp(8px,2.4vw,24px);margin-top:30px;height:clamp(250px,64vw,430px)}
.capa a{flex:0 1 230px;min-width:0;align-self:flex-start}.capa a:nth-child(odd){margin-top:34px}
.capa img,.tira img,.par img{display:block;width:100%;height:auto;border-radius:clamp(14px,3.4vw,24px);background:var(--papel-3);box-shadow:0 0 0 5px #0b0f0d,0 18px 40px -14px rgba(0,0,0,.6)}
html[data-tema=escuro] :is(.capa,.tira,.par) img{box-shadow:0 0 0 1.5px #3e4a43,0 0 0 5px #0b0f0d,0 18px 40px -14px #000}
.faixa{padding-block:34px 6px}.faixa h2{font-size:24px}.faixa .dentro>p{margin-top:4px;color:var(--tinta-2)}
.cab{display:flex;align-items:end;gap:12px}.cab>div{flex:1;min-width:0}.cab button{display:none}
.tira{display:flex;gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;margin-inline:calc(-1*max(5vw,16px));padding:20px max(5vw,16px) 18px;scroll-padding-inline:max(5vw,16px);scrollbar-width:none}
.tira::-webkit-scrollbar{display:none}
.tira>*{flex:0 0 min(44vw,190px);min-width:0;scroll-snap-align:start}
.tira a{display:block;color:inherit;text-decoration:none}.tira a b{display:block;margin-top:14px;font-size:16px;line-height:1.25}.tira a span{display:block;margin-top:2px;font-size:14px;line-height:1.35;color:var(--tinta-2)}
.tira img,.par img{border-radius:18px;box-shadow:0 0 0 4px #0b0f0d,var(--sombra-2)}
.tira .par{flex-basis:min(82vw,400px)}.par div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.par figcaption{margin-top:14px;font-weight:700}.par small{display:block;margin-bottom:10px;font-size:14px;color:var(--tinta-2)}
.fim{margin-top:26px;padding-block:28px calc(40px + env(safe-area-inset-bottom,0px));background:var(--papel)}
.fim h2{margin-bottom:12px;font-size:20px}.fim h2:not(:first-child){margin-top:28px}
.op{display:flex;flex-wrap:wrap;gap:8px}.op button,.op a{min-height:46px;padding:11px 18px;border-radius:12px;background:var(--papel-3);color:var(--tinta);font-weight:700;font-size:15px;text-decoration:none}.op .on{background:var(--marca);color:var(--sobre-marca)}
.topo .tema{margin-top:20px}.topo .tema button{background:rgba(255,255,255,.12);color:var(--sobre-campo);box-shadow:inset 0 0 0 1.5px var(--cal)}html[data-tema=escuro] .topo [data-tema-op=escuro],html:not([data-tema=escuro]) .topo [data-tema-op=claro]{background:var(--sobre-campo);color:#0c2a18}
.fim p{max-width:60ch;margin-top:14px;font-size:15px;color:var(--tinta-2)}
@media(min-width:900px){.topo .dentro{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);column-gap:40px;align-content:start}.topo .marca,.topo h1,.topo p,.topo .tema{grid-column:1}.topo p{align-self:start}.capa{grid-column:2;grid-row:1/span 5;margin-top:0;height:420px}h1{margin-top:64px}}
@media(min-width:760px){.cab button{display:grid;place-items:center;width:46px;height:46px;border-radius:12px;background:var(--papel-3)}}
@media(hover:hover){.tira a:hover img,.capa a:hover img{transform:translateY(-4px)}.tira img,.capa img{transition:transform .2s}}
@media(prefers-reduced-motion:reduce){.tira img,.capa img{transition:none}}
</style>
<header class="topo gramado"><div class="dentro">
<div class="marca"><img src="${base}img/marca.webp" alt="">Projeto Cabeção 2.0</div>
<h1>A versão nova, para você testar</h1>
<p>Toque em qualquer tela para abrir e usar. Os nomes e valores são inventados, e nada sai daqui. <b>O que está no ar hoje continua igual.</b></p>
<div class="op tema" role="group" aria-label="Tema das telas"><button type="button" data-tema-op="escuro">Tema escuro</button><button type="button" data-tema-op="claro">Tema claro</button></div>
<div class="capa">${link(org[2][0], img('sp-inicio', 'Tela de início do Cabeção Sorteios Pro', 1))}${link(org[2].find((t) => t[0] === 'sp-jogo'), img('sp-jogo', 'Tela do jogo com placar e cronômetro', 1))}${link(cli[2][1], img('ar-reservar', 'Página de reserva da arena', 1))}</div>
</div></header>
<main>
${GRUPOS.map(([t, s, l]) => `<section class="faixa"><div class="dentro"><div class="cab"><div><h2>${t}</h2><p class="subtext">${s}</p></div>${setas(t)}</div><div class="tira" tabindex="0" role="group" aria-label="Telas: ${t}">${l.map((x) => link(x)).join('')}</div></div></section>`).join('\n')}
<section class="faixa"><div class="dentro"><div class="cab"><div><h2>Antes e agora</h2><p class="subtext">A versão que está no ar ao lado da nova.</p></div>${setas('antes e agora')}</div><div class="tira" tabindex="0" role="group" aria-label="Antes e agora">${PARES.map(([f, n]) => `<figure class="par"><div><span><small>Antes</small>${img('antes-' + f, n + ', versão antiga')}</span><span><small>Agora</small>${img(f, n + ', versão nova')}</span></div><figcaption>${n}</figcaption></figure>`).join('')}</div></div></section>
</main>
<footer class="faixa fim"><div class="dentro">
<h2>Textos legais</h2><div class="op"><a href="${base}termos-uso.html">Termos de uso</a><a href="${base}politica-privacidade.html">Privacidade</a></div>
<h2>Mexeu em tudo?</h2><div class="op"><button type="button" id="zerar">Recomeçar a demonstração</button></div>
<p id="zerado" role="status">O botão preto na lateral esquerda só existe aqui: ele traz você de volta para este menu. WhatsApp, Pix e cartão também não abrem de verdade na demonstração.</p>
</div></footer>
<script>{
const raiz=document.documentElement;
const doVisor=()=>{if(raiz.dataset.theme&&Tema.preferencia()==='auto')raiz.dataset.tema=raiz.dataset.theme==='dark'?'escuro':'claro'};
doVisor();const olho=new MutationObserver(doVisor);olho.observe(raiz,{attributes:true,attributeFilter:['data-theme']});window.addEventListener('tema-mudou',doVisor);
document.addEventListener('click',(e)=>{
  const a=e.target.closest('a[href]');
  if(a){const u=new URL(a.href);try{sessionStorage.setItem('demo_ir',JSON.stringify({pagina:u.pathname,busca:u.search,marca:u.hash,toques:JSON.parse(a.dataset.toques||'[]'),em:Date.now()}))}catch(x){}}
  const s=e.target.closest('[data-seta]');
  if(s){const t=s.closest('.dentro').querySelector('.tira');t.scrollBy({left:s.dataset.seta*t.clientWidth*.8,behavior:'smooth'})}
  if(e.target.id==='zerar'){try{Object.keys(localStorage).filter((k)=>k!=='cab_tema').forEach((k)=>localStorage.removeItem(k))}catch(x){}document.getElementById('zerado').textContent='Pronto: a demonstração voltou para os dados do começo.'}
});
document.addEventListener('keydown',(e)=>{const t=e.target.classList&&e.target.classList.contains('tira')&&e.target;if(t&&/^Arrow(Left|Right)$/.test(e.key)){e.preventDefault();t.scrollBy({left:(e.key==='ArrowLeft'?-1:1)*220,behavior:'smooth'})}});
}</script>`;
};
function setas(t) { const s = (n, d, p) => `<button type="button" data-seta="${n}" aria-label="${d}: ${t}"><svg class="i" viewBox="0 0 24 24"><path d="${p}"/></svg></button>`; return s(-1, 'Voltar', 'M14.5 6l-6 6 6 6') + s(1, 'Avançar', 'M9.5 6l6 6-6 6'); }

const TITULO = 'Projeto Cabeção 2.0';
fs.writeFileSync(path.join(DEST, 'index.html'), `<title>${TITULO}</title>
<meta name="claude:search" content="Demonstração navegável do Projeto Cabeção: aplicativo para organizar racha de futebol, reserva de quadras, painel do dono da arena e administração. A pessoa toca na foto de uma tela e abre a tela funcionando, com dados inventados. Fotos de campo de futebol à noite, tema claro e escuro, com fotos de telas de celular em faixas que passam para o lado. Também serve como protótipo, mostruário de telas ou comparação de antes e depois.">
<meta name="claude:viewport-fit-sides" content="cover">
${corpo('app/')}
`);
fs.writeFileSync(path.join(APP, 'menu.html'), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${TITULO}</title></head><body>
${corpo('')}
</body></html>
`);
console.log('Pronto em ' + DEST);
