// =====================================================================
// tema.js — aparência clara ou escura, em todas as páginas do projeto.
// Carregado no <head>, antes do desenho, para não piscar.
//   preferência guardada em localStorage.cab_tema: 'claro' | 'escuro' | (vazio = igual ao celular)
//   Tema.definir('escuro'); Tema.preferencia(); Tema.atual()
// Também faz os botões [data-tema-op="auto|claro|escuro"] funcionarem.
// =====================================================================
(function () {
    const raiz = document.documentElement;
    if (/CabecaoApp\//.test(navigator.userAgent || '')) raiz.classList.add('no-app');   // dentro do aplicativo: sem barra de rolagem
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const ler = () => { try { const v = localStorage.getItem('cab_tema'); return v === 'claro' || v === 'escuro' ? v : 'auto'; } catch (e) { return 'auto'; } };
    let pref = ler();
    const atual = () => (pref === 'auto' ? (mq && mq.matches ? 'escuro' : 'claro') : pref);
    function aplicar() {
        raiz.dataset.tema = atual();
        document.querySelectorAll('[data-tema-op]').forEach(b => { const on = b.dataset.temaOp === pref; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    }
    function definir(p) {
        pref = p === 'claro' || p === 'escuro' ? p : 'auto';
        try { if (pref === 'auto') localStorage.removeItem('cab_tema'); else localStorage.setItem('cab_tema', pref); } catch (e) { /* sem armazenamento: vale só agora */ }
        aplicar();
        window.dispatchEvent(new Event('tema-mudou'));
    }
    aplicar();
    if (mq && mq.addEventListener) mq.addEventListener('change', aplicar);
    window.addEventListener('storage', (e) => { if (e.key === 'cab_tema') { pref = ler(); aplicar(); } });
    document.addEventListener('DOMContentLoaded', aplicar);
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-tema-op]'); if (b) definir(b.dataset.temaOp); });
    window.Tema = { definir, atual, preferencia: () => pref, aplicar };
})();
