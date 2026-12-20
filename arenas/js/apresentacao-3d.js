// apresentacao-3d.js — bola 3D rolando no gramado, no alto da página (usa js/futebol3d.js).
// Sem WebGL, com "reduzir movimento" ou sem rede para o Three.js, fica a imagem do ícone.
import { bolaNoGramado } from '../../js/futebol3d.js';
const palco = document.getElementById('palco-bola');
if (palco && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bolaNoGramado(palco).then((ok) => { if (ok) document.documentElement.classList.add('com-3d'); }).catch(() => {});
}
