    // ---------- PERFIS DE RACHA ----------
    function nomeRachaAtivo() {
        const r = rachas.find(x => String(x.id) === String(rachaAtivo));
        return r ? r.nome : 'Racha principal';
    }
    function renderizarRachas() {
        const sub = document.getElementById('sub-racha');
        if (sub) sub.textContent = visualRacha.nome || nomeRachaAtivo();
        const box = document.getElementById('lista-rachas');
        if (!box) return;
        box.innerHTML = rachas.map(r => {
            const ativo = String(r.id) === String(rachaAtivo);
            const info = ativo ? { j: jogadores.length, h: historico.length } : (resumoRachas[r.id] || { j: 0, h: 0 });
            return `<button type="button" class="racha-item${ativo ? ' on' : ''}" data-racha="${escapeHtml(String(r.id))}">
                ${window.UI ? UI.camisa(UI.iniciais(r.nome), { classe: 'racha-ic' }) : ''}
                <span class="racha-txt"><b>${escapeHtml(r.nome)}</b><small>${info.j} jogadores · ${info.h} campeonatos</small></span>
                ${ativo ? '<span class="racha-tag">Ativo</span>' : ''}
            </button>`;
        }).join('');
    }
    function trocarRacha(id) {
        id = String(id);
        if (id === String(rachaAtivo) || !dadosCarregados) { irParaAba('tab-inicio'); return; }
        gravar('rachaAtivo', id, true);      // lembra o racha escolhido para a próxima vez
        rachaAtivo = id; rachaEscolhida = true;
        limparEstadoLocal(true);
        irParaAba('tab-inicio');
        carregarDadosDoFirebase();
        toast('Racha: ' + nomeRachaAtivo());
    }
    function abrirNovoRacha() {
        if (!dadosCarregados) return;
        const m = abrirModalHtml(`<h2>Novo perfil de racha</h2>
            <input type="text" id="in-novo-racha" maxlength="30" placeholder="Ex.: Pelada de Sexta">
            <p class="subtext" style="margin-top:8px;">Os jogadores do racha atual (${jogadores.length}) serão copiados, desativados, para o novo perfil.</p>
            <div class="modal-actions"><button type="button" class="btn btn-primary" id="ok-novo-racha">Criar racha</button><button type="button" class="btn btn-secondary" id="cancela-novo-racha">Cancelar</button></div>`);
        m.querySelector('#cancela-novo-racha').onclick = () => m.remove();
        m.querySelector('#ok-novo-racha').onclick = async () => {
            const nome = m.querySelector('#in-novo-racha').value.trim().slice(0, 30);
            if (!nome) return;
            const id = String(Date.now());
            const copia = jogadores.map((j, i) => ({ id: Logica.idUnico() + i, nome: j.nome, estrelas: j.estrelas, isGoleiro: !!j.isGoleiro, presente: false }));
            const extras = rachas.filter(r => r.id !== 'principal').concat([{ id, nome }]);
            m.remove();
            try {
                if (copia.length) await gravar(`rachas/${id}/jogadores`, copia, true);
                await gravar('rachasLista', extras, true);
            } catch (e) { return; }
            rachas = [{ id: 'principal', nome: 'Racha principal' }].concat(extras);
            resumoRachas[id] = { j: copia.length, h: 0 };
            trocarRacha(id);
            toast('Racha criado');
        };
    }

    // ---------- SUPORTE ----------
    function atualizarBotaoAdmin() {
        // a administração fica em admin/ (só aparece para a conta do administrador)
        const el = document.getElementById('mais-admin'); if (el) el.classList.toggle('hidden', !souAdmin);
    }
    async function verificarAdmin() {
        souAdmin = false;
        const meu = String(emailUsuario).trim().toLowerCase();
        const f = window.firebaseFns, db = window.firebaseDb;
        // admin/email só o próprio administrador consegue ler (as regras recusam para os outros)
        try {
            const s = await f.get(f.ref(db, 'admin/email'));
            const adm = String(s.exists() ? s.val() : '').trim().toLowerCase();
            souAdmin = !!adm && adm === meu;
        } catch (e) { /* sem permissão: não é o administrador */ }
        // jeito antigo (e-mail em configuracoes, que é público): continua valendo até migrar no painel
        if (!souAdmin) {
            try {
                const s = await f.get(f.ref(db, 'configuracoes/admin_email'));
                const adm = String(s.exists() ? s.val() : '').trim().toLowerCase();
                souAdmin = !!adm && adm === meu;
            } catch (e) { /* sem admin configurado */ }
        }
        if (souAdmin) fixarAdmin();
        atualizarBotaoAdmin();
    }
    // Segurança: o administrador fica preso ao ID desta conta (admin/uid), não só ao e-mail.
    // Assim ninguém vira admin criando outra conta com o mesmo e-mail. Também tira o e-mail
    // de configuracoes (que é público) e guarda em admin/email (que só o admin lê).
    async function fixarAdmin() {
        const f = window.firebaseFns, db = window.firebaseDb;
        if (!currentUserUid || !f.update) return;
        try {
            const s = await f.get(f.ref(db, 'admin/uid'));
            if (s.exists()) return;
            await f.update(f.ref(db), { 'admin/uid': currentUserUid, 'admin/email': String(emailUsuario).trim(), 'configuracoes/admin_email': null });
        } catch (e) { /* regras antigas ainda publicadas: tenta de novo na próxima vez */ }
    }
    function abrirSuporte() {
        const m = abrirModalHtml(`<h2>Falar com o suporte</h2>
            <textarea id="tx-suporte" rows="4" maxlength="800" placeholder="Conte o problema ou a sugestão..."></textarea>
            <div class="modal-actions"><button type="button" class="btn btn-primary" id="env-suporte">Enviar mensagem</button><button type="button" class="btn btn-secondary" id="cancela-suporte">Cancelar</button></div>`);
        m.querySelector('#cancela-suporte').onclick = () => m.remove();
        m.querySelector('#env-suporte').onclick = () => {
            const texto = m.querySelector('#tx-suporte').value.trim();
            if (!texto || !currentUserUid) return;
            const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
            const msg = { de: (perfil && perfil.apelido) || 'Sem apelido', email: emailUsuario, racha: nomeRachaAtivo(), texto, em: Date.now(), ok: false, uid: currentUserUid };
            window.firebaseFns.set(window.firebaseFns.ref(window.firebaseDb, 'suporte/' + id), msg)
                .then(() => { gravar('suporteEnviados/' + id, true, true); m.remove(); toast('Mensagem enviada ao suporte'); })
                .catch((e) => toast('Não foi possível enviar (' + ((e && e.code) || 'erro') + ')', 'erro'));
        };
    }

