# Segurança — Cabeção Sorteios Pro e Cabeção Arenas

Revisão feita contra duas listas: "15 falhas de app feito com IA" e "o que um hacker testa
no teu app" (digitar /admin, trocar o ID na URL, mudar o preço, fingir Pix pago etc.).

## O que protege o app

- **Regras do banco (database.rules.json)** são a porta de verdade. O site é público e qualquer
  pessoa pode abrir o código no navegador; o que ela consegue ler ou gravar é decidido pelas regras,
  no servidor do Firebase. Esconder botão na tela não protege nada; as regras protegem.
- **Pagamento (checkout/worker.js)**: o preço vem do banco (só o admin muda), o plano é de uma lista
  fixa, o aviso do Asaas precisa do token secreto e, mesmo assim, o robô consulta o pagamento direto
  no Asaas e confere status e valor. Cada pagamento libera uma vez só.
- **Chaves**: a chave do Firebase no código é pública por natureza (o Google faz assim). A chave do
  Asaas, a conta de serviço do Firebase e o token do webhook ficam só nos segredos do Worker.

## O que foi corrigido nesta revisão

| Falha | Situação |
|---|---|
| Conta sem e-mail (ex.: login anônimo) passava como admin quando `configuracoes/admin_email` estava vazio | **Corrigido** (regra exige e-mail) |
| Admin reconhecido só pelo e-mail | **Corrigido**: o app prende o admin ao ID da conta (`admin/uid`) na 1ª vez que você abre |
| Script malicioso no placar ao vivo (números da tabela sem filtro) | **Corrigido** |
| Script pelo ID da quadra na página de reservas / nº de times na lista | **Corrigido** + regra que só aceita IDs simples |
| Lista de presença: qualquer um mudava a resposta de outro | **Corrigido**: cada resposta fica presa ao celular que respondeu |
| Jogador tirado pelo organizador se recolocava | **Corrigido** |
| Pedidos de reserva sem limite (spam) | **Corrigido**: 1 pedido a cada 20 s por celular |
| Métricas podiam ser apagadas por qualquer um | **Corrigido** |
| Suporte sem limite de tamanho | **Corrigido** (até 1000 letras) |
| Robô de pagamento aceitava chamadas de qualquer site (CORS) | **Corrigido**: só o site do app |
| Gerar cobranças sem parar | **Corrigido**: 5 por conta a cada 10 min |
| Bibliotecas das funções com 8 falhas moderadas | **Corrigido** (firebase-admin 14, firebase-functions 7) |
| Link "intent:" no APK podia abrir telas internas de outros apps | **Corrigido** |
| Imagem gigante no escudo | **Corrigido** (máx. 15 MB; a imagem é redesenhada antes de salvar) |
| Páginas das arenas sem política de conteúdo | **Corrigido** (Content-Security-Policy) |

Os ataques estão em `tests/regras-ataques.mjs` (34 testes no emulador do Firebase, todos bloqueados).

## O que você precisa fazer (pelo celular)

1. **Firebase → Authentication → Método de login → Anônimo → Ativar.**
   Faça isto ANTES do passo 2. É o login invisível de quem responde a lista de presença e de quem
   pede reserva (ninguém precisa criar conta).
2. **Firebase → Realtime Database → Regras**: cole o conteúdo de `database.rules.json` e publique.
3. Abra o app com a sua conta de admin uma vez. Ele grava `admin/uid` sozinho e tira o seu e-mail
   de `configuracoes` (que é público).
4. Cloudflare → Worker do checkout: cole o `checkout/worker.js` novo e implante.
   (Se um dia o site mudar de endereço, crie a variável `ORIGENS` com o endereço novo.)

## Coisas que não se aplicam ou que são limites do modelo

- **/admin**: a página existe, mas só mostra o login. Qualquer conta que não seja a sua é desconectada
  na hora; e mesmo que alguém force a tela a aparecer, as regras do banco recusam ler ou gravar.
- **Senhas**: quem guarda é o Firebase Authentication (criptografado). O app nunca grava senha.
- **Tokens**: o login fica no armazenamento do próprio Firebase no navegador; o app não guarda token.
- **Cupom 100 vezes / comprar -1 item**: o app não tem cupom nem carrinho; o valor é fixo por plano.
- **Mandar a IA ignorar as instruções**: o app não usa IA.
- **IDs na URL**: os códigos de lista e placar têm 8 letras sorteadas (cerca de 1 trilhão de
  combinações); dados de conta, reservas e pedidos só o dono lê, mesmo sabendo o ID.
- **Recursos Pro no aparelho** (cores, escudo, limite de jogadores) rodam no celular. Uma pessoa
  com conhecimento técnico consegue liberar isso só no próprio aparelho; não ganha acesso a dados
  de ninguém nem a dinheiro. O que vale dinheiro (o plano em `planos/`) só o robô de pagamento e
  você gravam.
