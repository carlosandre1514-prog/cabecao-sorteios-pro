    // ---------- PAINEL DO ADMINISTRADOR (só o e-mail de admin/email; antes configuracoes/admin_email) ----------
    // Ajusta configuracoes/monetizacao e configuracoes/divulgacao e libera o Pro (planos/<uid>) pelo app,
    // sem precisar do site do Firebase. As regras só deixam o administrador gravar esses caminhos.
    const DIA_MS = 24 * 60 * 60 * 1000;
    async function abrirPainelAdmin() {
        if (!souAdmin) return;
        const $ = id => document.getElementById(id);
        const f = window.firebaseFns, db = window.firebaseDb;
        if ($('adm-meu-uid')) $('adm-meu-uid').textContent = currentUserUid || '';
        try {
            const s = await f.get(f.ref(db, 'configuracoes'));
            const c = (s.exists() ? s.val() : {}) || {};
            const m = c.monetizacao || {}, dv = c.divulgacao || {};
            $('adm-ativo').checked = m.ativo !== false;
            const virgula = v => Number(v).toFixed(2).replace('.', ',');
            $('adm-mensal').value = virgula(m.preco_mensal != null ? m.preco_mensal : 9.9);
            $('adm-anual').value = virgula(m.preco_anual != null ? m.preco_anual : 79.9);
            if ($('adm-trimestral')) $('adm-trimestral').value = virgula(m.preco_trimestral != null ? m.preco_trimestral : 26.9);
            $('adm-teste').value = m.dias_teste != null ? m.dias_teste : 7;
            $('adm-lim-jog').value = m.limite_jogadores_gratis != null ? m.limite_jogadores_gratis : 25;
            $('adm-lim-hist').value = m.limite_historico_gratis != null ? m.limite_historico_gratis : 3;
            $('adm-pix').value = m.chave_pix || '';
            $('adm-pix-nome').value = m.nome_pix || '';
            $('adm-zap').value = m.whatsapp_suporte || '';
            $('adm-checkout').value = m.link_checkout || '';
            if ($('adm-checkout-api')) $('adm-checkout-api').value = m.checkout_api || '';
            $('adm-url').value = dv.url_publica || basePublica();
            if ($('adm-proteger')) $('adm-proteger').classList.toggle('hidden', !c.admin_email);
            $('adm-link').value = dv.link || '';
            const lg = c.legal || {};
            [['adm-legal-nome', 'responsavel'], ['adm-legal-doc', 'documento'], ['adm-legal-end', 'endereco'], ['adm-legal-email', 'email']].forEach(([id, k]) => { if ($(id)) $(id).value = lg[k] || ''; });
        } catch (e) { toast('Não foi possível ler as configurações.', 'erro'); }
        carregarArenasAdmin();
    }
    (function ligarPainelAdmin() {
        const $ = id => document.getElementById(id);
        const form = $('form-admin');
        if (!form) return;
        const num = (id, padrao) => { const v = parseFloat(String($(id).value).replace(',', '.')); return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : padrao; };
        const url = id => { const v = String($(id).value || '').trim(); return /^https?:\/\//i.test(v) ? v : ''; };
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!souAdmin) return;
            const f = window.firebaseFns, db = window.firebaseDb;
            const mon = {
                ativo: $('adm-ativo').checked,
                preco_mensal: num('adm-mensal', 9.9), preco_anual: num('adm-anual', 79.9),
                preco_trimestral: $('adm-trimestral') ? num('adm-trimestral', 26.9) : undefined,
                dias_teste: Math.round(num('adm-teste', 7)),
                limite_jogadores_gratis: Math.max(1, Math.round(num('adm-lim-jog', 25))),
                limite_historico_gratis: Math.round(num('adm-lim-hist', 3)),
                chave_pix: String($('adm-pix').value || '').trim(),
                nome_pix: String($('adm-pix-nome').value || '').trim(),
                whatsapp_suporte: (d => d.length === 10 || d.length === 11 ? '55' + d : d)(String($('adm-zap').value || '').replace(/\D/g, '')),   // completa o 55 do Brasil
                link_checkout: url('adm-checkout'),
                checkout_api: $('adm-checkout-api') ? url('adm-checkout-api') : undefined
            };
            const div = { url_publica: url('adm-url'), link: url('adm-link') };
            const txt = id => ($(id) ? String($(id).value || '').trim().slice(0, 200) : undefined);
            const legal = { responsavel: txt('adm-legal-nome'), documento: txt('adm-legal-doc'), endereco: txt('adm-legal-end'), email: txt('adm-legal-email') };
            const btn = $('adm-salvar'); btn.disabled = true;
            try {
                // campo a campo: não apaga o que não está na tela (patrocinador, checkout_api...)
                await Promise.all([
                    ...Object.entries(mon).filter(([, v]) => v !== undefined).map(([k, v]) => f.set(f.ref(db, 'configuracoes/monetizacao/' + k), v)),
                    ...Object.entries(div).map(([k, v]) => f.set(f.ref(db, 'configuracoes/divulgacao/' + k), v || null)),
                    ...Object.entries(legal).filter(([, v]) => v !== undefined).map(([k, v]) => f.set(f.ref(db, 'configuracoes/legal/' + k), v || null))
                ]);
                if (div.url_publica) urlPublicaConfig = div.url_publica;
                toast('Configurações salvas. Valem na próxima vez que o app abrir.');
            } catch (er) {
                const cod = String((er && (er.code || er.message)) || 'erro');
                mostrarAlerta(/permission/i.test(cod) ? 'O Firebase não deixou salvar. Publique as regras novas (database.rules.json) e confira se o seu e-mail de administrador está em letras minúsculas.' : 'Não foi possível salvar. Confira a internet. (' + cod + ')', 'Configurações');
            } finally { btn.disabled = false; }
        });
        // tira o e-mail do administrador de configuracoes (público) e guarda em admin/email (só ele lê)
        $('adm-proteger-btn')?.addEventListener('click', async () => {
            const f = window.firebaseFns, db = window.firebaseDb, email = String(emailUsuario || '').trim().toLowerCase();
            if (!email) return;
            try {
                await f.set(f.ref(db, 'admin/email'), email);
                await f.set(f.ref(db, 'configuracoes/admin_email'), null);
                $('adm-proteger').classList.add('hidden');
                toast('Pronto: seu e-mail não fica mais público.');
            } catch (er) {
                mostrarAlerta('O Firebase não deixou. Publique primeiro as regras novas (database.rules.json) e tente de novo.', 'Esconder e-mail');
            }
        });
        const uidValido = () => { const u = String($('adm-uid').value || '').trim(); return /^[A-Za-z0-9_-]{6,128}$/.test(u) ? u : ''; };
        $('adm-ver')?.addEventListener('click', async () => {
            const uid = uidValido(), alvo = $('adm-plano-atual');
            if (!uid) { toast('Cole o ID do usuário.', 'erro'); return; }
            try {
                const s = await window.firebaseFns.get(window.firebaseFns.ref(window.firebaseDb, 'planos/' + uid));
                const p = s.exists() ? s.val() : null;
                alvo.textContent = !p || !p.ativo ? 'Esse usuário está no plano grátis.'
                    : 'Pro ' + (p.ate ? (p.ate > Date.now() ? 'até ' : 'vencido em ') + new Date(p.ate).toLocaleDateString('pt-BR') : 'sem prazo') + (p.origem ? ' · ' + p.origem : '');
            } catch (e) { alvo.textContent = 'Não foi possível consultar.'; }
        });
        $('adm-liberar')?.addEventListener('click', async () => {
            const uid = uidValido();
            if (!uid) { toast('Cole o ID do usuário.', 'erro'); return; }
            const plano = $('adm-plano').value;
            const f = window.firebaseFns, ref = f.ref(window.firebaseDb, 'planos/' + uid);
            let atual = null;
            try { const s = await f.get(ref); atual = s.exists() ? s.val() : null; } catch (e) { /* segue */ }
            // renovação soma ao que ainda falta, igual ao pagamento automático
            const base = Math.max(Date.now(), atual && atual.ativo && atual.ate ? Number(atual.ate) : 0);
            const dados = { ativo: true, plano, origem: 'manual' };
            if (plano !== 'vitalicio') dados.ate = base + ({ anual: 366, trimestral: 92 }[plano] || 31) * DIA_MS;
            const ok = await mostrarConfirmacao(`O usuário ${uid.slice(0, 8)}… fica Pro ${dados.ate ? 'até ' + new Date(dados.ate).toLocaleDateString('pt-BR') : 'sem prazo'}.`, 'Liberar o Pro?', { ok: 'Liberar' });
            if (!ok) return;
            try {
                await f.set(ref, dados);
                $('adm-plano-atual').textContent = 'Liberado: Pro ' + (dados.ate ? 'até ' + new Date(dados.ate).toLocaleDateString('pt-BR') : 'sem prazo') + '.';
                toast('Pro liberado. Aparece na hora para a pessoa.');
                // painel de métricas: assinatura confirmada (o valor é o preço do plano salvo aqui no painel)
                if (window.Painel) {
                    const valor = plano === 'mensal' ? num('adm-mensal', 9.9) : plano === 'trimestral' ? num('adm-trimestral', 26.9) : num('adm-anual', 79.9);
                    const renovou = !!(atual && atual.ativo && (!atual.ate || Number(atual.ate) > Date.now()));
                    Painel.ev('assinatura', { plano, valor, status: renovou ? 'renovada' : 'ativa', origem: 'manual',
                        expira_em: dados.ate ? new Date(dados.ate).toISOString() : undefined }, { usuario: uid });
                }
            } catch (er) {
                mostrarAlerta('O Firebase não deixou liberar. Publique as regras novas (database.rules.json).', 'Liberar o Pro');
            }
        });
    })();


    // ---------- APROVAÇÃO DAS ARENAS (Cabeção Arenas) ----------
    // arenas_aprovadas/<id> só o administrador grava (regras). Ao aprovar, já põe a arena na vitrine;
    // ao tirar a aprovação, tira da vitrine e ela para de receber pedidos pelo link.
    const admArenas = { lista: {}, aprovadas: {}, filtro: 'esperando' };
    function carregarAgendaArenas() {
        if (window.Agenda) return Promise.resolve(window.Agenda);
        return new Promise((ok, falha) => {
            const s = document.createElement('script');
            s.src = 'arenas/js/agenda.js'; s.onload = () => ok(window.Agenda); s.onerror = falha;
            document.head.appendChild(s);
        });
    }
    async function carregarArenasAdmin() {
        const $ = id => document.getElementById(id), alvo = $('adm-arenas-lista');
        if (!alvo || !souAdmin) return;
        const f = window.firebaseFns, db = window.firebaseDb;
        try {
            const [a, ap] = await Promise.all([f.get(f.ref(db, 'arenas')), f.get(f.ref(db, 'arenas_aprovadas'))]);
            admArenas.lista = (a.exists() ? a.val() : {}) || {};
            admArenas.aprovadas = (ap.exists() ? ap.val() : {}) || {};
            desenharArenasAdmin();
        } catch (e) {
            alvo.innerHTML = '<p class="dica">Não consegui ler as arenas. Publique as regras novas do database.rules.json.</p>';
        }
    }
    function desenharArenasAdmin() {
        const $ = id => document.getElementById(id), alvo = $('adm-arenas-lista');
        const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const todas = Object.entries(admArenas.lista).map(([id, a]) => ({ id, a: a || {}, ok: !!admArenas.aprovadas[id] }))
            .sort((x, y) => (Number(y.a.criadoEm) || 0) - (Number(x.a.criadoEm) || 0));
        const esperando = todas.filter(x => !x.ok).length;
        const badge = $('adm-arenas-badge');
        if (badge) { badge.textContent = esperando + ' esperando'; badge.classList.toggle('hidden', !esperando); }
        const vis = todas.filter(x => admArenas.filtro === 'todas' || (admArenas.filtro === 'aprovadas' ? x.ok : !x.ok));
        if (!vis.length) {
            alvo.innerHTML = `<p class="dica">${admArenas.filtro === 'esperando' ? 'Nenhuma arena esperando aprovação.' : 'Nenhuma arena aqui.'}</p>`;
            return;
        }
        alvo.innerHTML = vis.map(({ id, a, ok }) => {
            const quadras = Object.values(a.quadras || {}).filter(q => q && q.ativa !== false).length;
            const zap = String(a.whats || '').replace(/\D/g, '');
            return `<div class="adm-arena ${ok ? 'ok' : ''}">
                <div class="adm-arena-txt">
                    <b>${esc(a.nome || id)}</b>
                    <small>${esc(a.cidade || 'Sem cidade')} · ${quadras} quadra${quadras === 1 ? '' : 's'}${a.criadoEm ? ' · criada em ' + new Date(a.criadoEm).toLocaleDateString('pt-BR') : ''}</small>
                    <small>${ok ? '✅ Aprovada' + (admArenas.aprovadas[id].em ? ' em ' + new Date(admArenas.aprovadas[id].em).toLocaleDateString('pt-BR') : '') : '⏳ Esperando aprovação'}${zap ? ` · <a href="https://wa.me/55${zap.replace(/^55(?=\d{10,11}$)/, '')}" target="_blank" rel="noopener">WhatsApp</a>` : ''} · <a href="arenas/reservar.html?a=${encodeURIComponent(id)}" target="_blank" rel="noopener">Página</a></small>
                </div>
                <button type="button" class="btn ${ok ? 'btn-secondary' : 'btn-primary'} btn-sm" data-arena="${esc(id)}" data-acao="${ok ? 'tirar' : 'aprovar'}">${ok ? 'Tirar' : 'Aprovar'}</button>
            </div>`;
        }).join('');
    }
    (function ligarArenasAdmin() {
        const $ = id => document.getElementById(id), card = $('adm-arenas');
        if (!card) return;
        card.addEventListener('click', async (e) => {
            const fl = e.target.closest('[data-filtro]');
            if (fl) {
                admArenas.filtro = fl.dataset.filtro;
                card.querySelectorAll('[data-filtro]').forEach(b => b.classList.toggle('on', b === fl));
                return desenharArenasAdmin();
            }
            const b = e.target.closest('[data-acao]');
            if (!b || !souAdmin) return;
            const id = b.dataset.arena, a = admArenas.lista[id] || {}, f = window.firebaseFns, db = window.firebaseDb;
            if (b.dataset.acao === 'aprovar') {
                b.disabled = true;
                try {
                    await f.set(f.ref(db, 'arenas_aprovadas/' + id), { em: Date.now() });
                    // já coloca na vitrine (o painel do dono atualiza depois sozinho)
                    try {
                        const Ag = await carregarAgendaArenas();
                        const v = Ag && Ag.resumoVitrine(a);
                        if (v) await f.set(f.ref(db, 'arenas_vitrine/' + id), { ...v, atualizado: Date.now() });
                    } catch (x) { /* o painel do dono coloca na próxima vez que abrir */ }
                    admArenas.aprovadas[id] = { em: Date.now() };
                    toast('Arena aprovada. Já aparece na vitrine.');
                    const zap = String(a.whats || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
                    if (zap && await mostrarConfirmacao('Quer avisar a arena no WhatsApp que ela foi aprovada?', 'Avisar a arena', { ok: 'Avisar' })) {
                        const txt = `Olá! A ${a.nome || 'sua arena'} foi aprovada no Cabeção Arenas. Ela já aparece na vitrine e pode receber pedidos de reserva pelo link. Bom jogo! ⚽`;
                        window.open('https://wa.me/55' + zap + '?text=' + encodeURIComponent(txt), '_blank', 'noopener');
                    }
                } catch (er) {
                    mostrarAlerta('O Firebase não deixou aprovar. Publique as regras novas (database.rules.json).', 'Aprovar arena');
                } finally { b.disabled = false; desenharArenasAdmin(); }
            } else {
                const ok = await mostrarConfirmacao(`A ${a.nome || 'arena'} sai da vitrine e para de receber pedidos pelo link. A agenda do dono continua funcionando.`, 'Tirar a aprovação?', { ok: 'Tirar' });
                if (!ok) return;
                try {
                    await f.set(f.ref(db, 'arenas_aprovadas/' + id), null);
                    await f.set(f.ref(db, 'arenas_vitrine/' + id), null);
                    delete admArenas.aprovadas[id];
                    toast('Aprovação retirada.');
                } catch (er) {
                    mostrarAlerta('O Firebase não deixou. Publique as regras novas (database.rules.json).', 'Tirar aprovação');
                }
                desenharArenasAdmin();
            }
        });
    })();
