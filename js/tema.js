// =====================================================================
// tema.js — aparência clara ou escura, em todas as páginas do projeto.
// Carregado no <head>, antes do desenho, para não piscar.
//   preferência guardada em localStorage.cab_tema: 'claro' | 'escuro' | (vazio = igual ao celular)
//   Tema.definir('escuro'); Tema.preferencia(); Tema.atual()
// Também faz os botões [data-tema-op="auto|claro|escuro"] funcionarem.
// =====================================================================
(function () {
    const raiz = document.documentElement;
    // telas com login não abrem dentro de outro site (golpe da página invisível por cima)
    if (raiz.dataset.moldura === 'nao') { let fora = false; try { fora = window.top !== window.self; } catch (e) { fora = true; } if (fora) { raiz.style.display = 'none'; try { window.top.location = window.location.href; } catch (e) { /* bloqueado: fica escondida */ } return; } }
    if (/CabecaoApp\//.test(navigator.userAgent || '')) raiz.classList.add('no-app');   // dentro do aplicativo: sem barra de rolagem
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const ler = () => { try { const v = localStorage.getItem('cab_tema'); return v === 'claro' || v === 'escuro' ? v : 'auto'; } catch (e) { return 'auto'; } };
    let pref = ler();
    const atual = () => (pref === 'auto' ? (mq && mq.matches ? 'escuro' : 'claro') : pref);
    function aplicar() {
        raiz.dataset.tema = atual();
        const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = atual() === 'escuro' ? '#06130c' : '#06301f';   // barra do celular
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
