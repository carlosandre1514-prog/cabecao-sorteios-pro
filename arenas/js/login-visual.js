// login-visual.js — textos do cartão de login mudam entre "Entrar" e "Criar conta"
(function () {
    const $ = (id) => document.getElementById(id);
    const tabs = document.querySelectorAll('.abas [data-modo]');
    if (!tabs.length) return;
    function aplicar(modo) {
        const criar = modo === 'criar';
        $('cl-titulo').innerHTML = criar ? 'Crie sua <b>conta</b>' : 'Bem-vindo <b>de volta</b>';
        $('cl-sub').textContent = criar ? 'Leva menos de um minuto e seus dados ficam salvos.' : 'Entre na sua conta para reservar mais rápido.';
        $('cl-rod-txt').textContent = criar ? 'Já tem conta?' : 'Ainda não tem conta?';
        $('cl-troca').textContent = criar ? 'Entrar' : 'Criar conta';
        $('cl-troca').dataset.ir = criar ? 'entrar' : 'criar';
        document.querySelector('.cl-linha').style.visibility = criar ? 'hidden' : '';
    }
    tabs.forEach((b) => b.addEventListener('click', () => aplicar(b.dataset.modo)));
    $('cl-troca').dataset.ir = 'criar';
    $('cl-troca').addEventListener('click', () => { const t = document.querySelector('.abas [data-modo="' + $('cl-troca').dataset.ir + '"]'); if (t) t.click(); });
})();
