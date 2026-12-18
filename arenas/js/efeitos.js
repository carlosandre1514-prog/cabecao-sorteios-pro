// =====================================================================
// efeitos.js — o visual animado do Cabeção Arenas (mesmo do Cabeção Sorteios Pro)
//
//   [data-3d="estadio"]  estádio 3D à noite com refletores e a bola rolando
//   [data-3d="bola"]     a bola rolando no gramado
//   window.ArenasFx.gol(texto)   comemoração de gol (arena criada, pedido enviado)
//   brilho que segue o mouse nos cards (.brilha)
//
// Tudo é opcional: sem WebGL ou com "reduzir movimento" ligado, nada acontece
// e as páginas funcionam igual.
// =====================================================================
import * as F from '../../js/futebol3d.js';

const ligados = new WeakSet();
function ligar3d(raiz = document) {
    raiz.querySelectorAll('[data-3d]').forEach((el) => {
        if (ligados.has(el)) return;
        ligados.add(el);
        const tipo = el.getAttribute('data-3d');
        (tipo === 'bola' ? F.bolaNoGramado(el) : F.estadio(el)).then((ok) => { if (ok) el.classList.add('f3d-ok'); }).catch(() => {});
    });
}
ligar3d();

// brilho do mouse nos cards (só no computador)
if (matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', (e) => {
        const c = e.target.closest && e.target.closest('.brilha, .vt-card');
        if (!c) return;
        const r = c.getBoundingClientRect();
        c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    }, { passive: true });
}

window.ArenasFx = {
    gol: (texto) => F.gol(texto).catch(() => {}),
    ligar3d,
    parado: F.parado
};
window.dispatchEvent(new Event('arenasfx-pronto'));
