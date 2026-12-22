#!/usr/bin/env node
// Monta uma cópia do projeto que funciona sem Firebase, com dados de exemplo.
//   node scripts/demo/montar.js <pasta-de-destino> [--barra]
// Sem banco de verdade e sem mandar estatísticas. Serve para mostrar o produto e para os testes de tela. Não vai para o site.
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..', '..'), DEST = path.resolve(process.argv[2] || path.join(RAIZ, 'demo-site'));
const IR = ['index.html', 'ao-vivo.html', 'presenca.html', 'conheca.html', 'termos-uso.html', 'politica-privacidade.html', 'manifest.json', 'css', 'js', 'fonts', 'img', 'arenas', 'admin'];
fs.rmSync(DEST, { recursive: true, force: true }); fs.mkdirSync(DEST, { recursive: true });
IR.forEach((f) => fs.cpSync(path.join(RAIZ, f), path.join(DEST, f), { recursive: true }));
fs.mkdirSync(path.join(DEST, 'demo'));
const termos = (/VERSAO_TERMOS\s*=\s*['"]([^'"]+)/.exec(fs.readFileSync(path.join(RAIZ, 'js/app.js'), 'utf8')) || [])[1] || '';
['firebase-demo.js', 'dados.js', 'fotos.js'].forEach((f) => fs.writeFileSync(path.join(DEST, 'demo', f), fs.readFileSync(path.join(__dirname, f), 'utf8').replace("'VERSAO_TERMOS'", JSON.stringify(termos))));
const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(path.join(d, e.name)) : [path.join(d, e.name)]));
andar(DEST).filter((f) => /\.(html|js)$/.test(f) && !/vendor|\/demo\//.test(f)).forEach((f) => {
    const s = fs.readFileSync(f, 'utf8');
    const rel = path.relative(path.dirname(f), path.join(DEST, 'demo', 'firebase-demo.js')).replace(/\\/g, '/');
    let n = s.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|auth|database)\.js/g, rel.startsWith('.') ? rel : './' + rel);
    n = n.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(' data-moldura="nao"', '').replace(/const CHAVE = 'pk_[^']*'/, "const CHAVE = ''").replace(/navigator\.serviceWorker\.register\([^)]*\)/g, 'Promise.resolve()');
    if (n !== s) fs.writeFileSync(f, n);
});
fs.copyFileSync(path.join(__dirname, 'barra.js'), path.join(DEST, 'demo', 'barra.js'));
if (process.argv.includes('--barra')) {   // versão para mostrar a outras pessoas: botão "Telas" e avisos no lugar de WhatsApp e pagamento
    andar(DEST).filter((f) => f.endsWith('.html')).forEach((f) => {
        const rel = path.relative(path.dirname(f), path.join(DEST, 'demo', 'barra.js')).replace(/\\/g, '/');
        fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/(<meta name="viewport"[^>]*>)/, '$1\n    <script src="' + rel + '"></script>'));
    });
    const m = path.join(DEST, 'js/monetizacao.js'), a = 'location.href = j.url;', t = fs.readFileSync(m, 'utf8');
    if (!t.includes(a)) throw new Error('mudou o checkout em monetizacao.js');
    fs.writeFileSync(m, t.replace(a, "demoAviso('aqui abre a página segura do Asaas, com Pix ou cartão.');"));
}
console.log('Demonstração montada em ' + DEST);
