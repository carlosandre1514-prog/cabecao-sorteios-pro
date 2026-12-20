// anuncios.js — página do administrador para publicar/remover banners da vitrine (arenas/anuncios.html)
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let imagem = '', tT = 0;
    const toast = (m) => { const t = $('toast'); t.textContent = m; t.className = 'toast'; clearTimeout(tT); tT = setTimeout(() => t.classList.add('hidden'), 3000); };
    const erro = (m) => { const e = $('a-erro'); e.textContent = m; e.classList.toggle('hidden', !m); };

    // reduz para 1200 x 400 (corta o excesso no centro) em JPEG, abaixo de 200 mil letras
    function reduzir(arq) {
        return new Promise((ok, falha) => {
            const url = URL.createObjectURL(arq), img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const alvo = 3, r = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0;
                if (r > alvo) { sw = img.height * alvo; sx = (img.width - sw) / 2; } else { sh = img.width / alvo; sy = (img.height - sh) / 2; }
                const f = Math.min(1, 1200 / sw), cv = document.createElement('canvas');
                cv.width = Math.round(sw * f); cv.height = Math.round(sh * f);
                cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
                let q = 0.82, out = cv.toDataURL('image/jpeg', q);
                while (out.length > 200000 && q > 0.3) { q -= 0.08; out = cv.toDataURL('image/jpeg', q); }
                out.length > 200000 ? falha(new Error('grande')) : ok(out);
            };
            img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('foto')); };
            img.src = url;
        });
    }
    function lista(v) {
        const itens = Object.entries(v || {}).sort((a, b) => (a[1].criado || 0) - (b[1].criado || 0));
        $('a-lista').innerHTML = itens.length ? itens.map(([id, a]) => `<div class="card" style="margin-bottom:10px;"><div class="vt-ads" style="margin:0 0 10px;"><img src="${esc(a.img)}" alt="" style="width:100%;height:100%;object-fit:cover"></div><b>${esc(a.nome || 'Sem nome')}</b><p class="dica" style="margin:2px 0 8px;">${a.ate ? 'Até ' + new Date(a.ate).toLocaleDateString('pt-BR') + (a.ate < Date.now() ? ' (vencido)' : '') : 'Sem data para acabar'}${a.link ? ' · ' + esc(a.link) : ''}</p><button type="button" class="btn btn-cinza" data-tirar="${esc(id)}">Tirar do ar</button></div>`).join('') : '<p class="dica">Nenhum anúncio ainda. A vitrine mostra o convite "Anuncie aqui".</p>';
        $('a-lista').querySelectorAll('[data-tirar]').forEach((b) => b.onclick = () => { if (confirm('Tirar este anúncio?')) window.fb.apagar('arenas_anuncios/' + b.dataset.tirar).then(() => toast('Tirado')).catch(() => toast('Sem permissão')); });
    }
    function ligar() {
        const fb = window.fb;
        fb.aoMudarLogin((u) => {
            const dentro = !!u && !u.isAnonymous;
            $('a-login').classList.toggle('hidden', dentro); $('a-app').classList.toggle('hidden', !dentro);
            if (dentro) { fb.ouvir('arenas_anuncios', lista); fb.ouvir('arenas_anuncios_ativo', (v) => { $('a-ativo').checked = v === true; }); }
        });
        $('a-entrar').onclick = () => fb.entrar($('a-email').value.trim(), $('a-senha').value).catch(() => toast('E-mail ou senha incorretos'));
        $('a-ativo').onchange = (e) => fb.gravar('arenas_anuncios_ativo', e.target.checked).then(() => toast(e.target.checked ? 'Carrossel ligado' : 'Carrossel desligado')).catch(() => { e.target.checked = !e.target.checked; toast('Sem permissão'); });
        $('a-sair').onclick = () => fb.sair();
        $('a-escolher').onclick = () => $('a-arq').click();
        $('a-arq').onchange = async (e) => {
            const arq = e.target.files && e.target.files[0]; e.target.value = ''; if (!arq) return;
            try { imagem = await reduzir(arq); $('a-previa').innerHTML = `<img src="${imagem}" alt="" style="width:100%;height:100%;object-fit:cover">`; erro(''); }
            catch (x) { imagem = ''; erro('Não consegui usar essa imagem. Tente outra.'); }
        };
        $('a-publicar').onclick = async () => {
            const link = $('a-link').value.trim(), dias = Math.max(0, Math.min(365, parseInt($('a-dias').value, 10) || 0));
            if (!imagem) return erro('Escolha a imagem do banner.');
            if (link && !/^https:\/\/.{3,}/.test(link)) return erro('O link precisa começar com https://');
            const d = { img: imagem, nome: $('a-nome').value.trim().slice(0, 60), criado: Date.now() };
            if (link) d.link = link.slice(0, 300);
            if (dias) d.ate = Date.now() + dias * 86400000;
            try { await fb.gravar('arenas_anuncios/' + window.Agenda.idNovo(), d); imagem = ''; $('a-previa').innerHTML = '<div class="ad-vazio"><b>Escolha o banner</b><small>1200 x 400</small></div>'; $('a-nome').value = ''; $('a-link').value = ''; erro(''); toast('Anúncio no ar'); }
            catch (x) { erro('Sem permissão. Entre com a conta de administrador.'); }
        };
    }
    if (window.fb) ligar(); else window.addEventListener('fb-pronto', ligar, { once: true });
})();
