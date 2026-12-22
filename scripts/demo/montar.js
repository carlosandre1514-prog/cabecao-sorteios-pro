#!/usr/bin/env node
// Monta uma cópia do projeto que funciona sem Firebase, com dados de exemplo.
//   node scripts/demo/montar.js <pasta-de-destino>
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
console.log('Demonstração montada em ' + DEST);
