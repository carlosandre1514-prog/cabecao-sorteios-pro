# Revisão de 22/12/2026 — o que mudou nesta versão

Versão 1.1.1. Tudo abaixo já está aplicado no projeto. O que depende de você está na seção
"Precisa de você" no fim.

## Como conferir
```
npm test                  # monta, confere as versões e roda todos os testes
node scripts/build.js     # (se precisar regerar js/app.js e os ?v=)
```
O `npm test` está verde de novo: ele parava no teste de fumaça por causa de um `fetch` que o
ambiente de teste não tinha.

## Correções

### 1. A suíte de testes voltou a rodar (e agora tem guarda no GitHub)
- `tests/fumaca.test.js`: o "navegador falso" do teste ganhou um `fetch` (o app busca os vídeos de
  anúncio ao carregar). Eram 14 verificações paradas; todas passam.
- `src/app/09-sorteio.js`: o carregamento do anúncio agora checa se `fetch` existe. Antes, num
  ambiente sem `fetch`, um erro derrubava o script inteiro do app.
- `.github/workflows/testes.yml`: a cada push ou pull request o GitHub monta o build, confere os
  carimbos de versão e roda `npm test`. Os 22 ataques das regras rodam no emulador num passo
  separado (se o emulador não subir, ele avisa mas não reprova o build).

### 2. Primeira abertura mais leve
- `index.html`: saiu o `<link rel="modulepreload">` do Three.js. Ele forçava os 655 KB a
  descerem antes de qualquer interação, furando o carregamento sob demanda.
- `js/futebol3d.js`: o Three.js só é baixado a partir da segunda abertura no aparelho; na
  primeira fica só a abertura em HTML. Com "economia de dados" ligada ou rede 2G, não baixa nunca.
  Nenhuma tela depende das cenas 3D para funcionar.
- `sw.js`: o Three.js saiu da lista de pré-cache (o navegador guarda a cópia quando ele é usado).
- `css/base.css`: a tela de login que fica sem a cena 3D ganhou um brilho suave no topo, nas
  mesmas cores do app.

### 3. Tetos de tamanho no nó da conta (regras do banco)
`usuarios/<uid>` só tinha "dono pode tudo": dava para gravar qualquer texto, de qualquer
tamanho, em qualquer campo — inclusive numa conta anônima, que é grátis de criar. Agora os
textos têm teto e as imagens só aceitam imagem:

| Onde | Limite |
|---|---|
| `jogadores/<n>/nome` | 60 caracteres |
| `jogadores/<n>/*` (outros textos) | 200 caracteres |
| `historico/<n>/*`, `campeonatoAtivo/*`, `caixa/*`, `rachas/*` | 400 caracteres por texto |
| `perfil/foto` | 400 mil, e só `data:image/...` ou `https://` |
| `visual/escudo` | 400 mil, e só `data:image/...` ou `https://` |
| `pix/chave` | 120 caracteres |
| `suporteEnviados/<id>/texto` | 1.000 caracteres |

As listas em si continuam livres (o app não conta jogador nem campeonato por lá). O objetivo é
impedir que alguém use a conta como depósito de arquivo, não limitar o uso de ninguém.

Conferido no emulador do Firebase, não "no olho":
- `tests/regras-ataques.mjs` — 30 ataques, todos bloqueados (era o teste que já existia).
- `tests/uso-real.mjs` — **novo**: grava o que o app grava de verdade (jogadores, campeonato,
  histórico, caixa, escudo de 90 KB, rachas, suporte, exclusão da conta) e confere que tudo
  passa, além de 4 abusos que precisam falhar. 16 de 16.

**Publique as regras** (Firebase → Realtime Database → Regras) antes de subir o site, senão a
gravação continua livre.

### 4. Acabamento visual (sem tocar nas cores)
- Páginas públicas (placar ao vivo e lista): os links estavam no azul/roxo padrão do navegador;
  agora usam a cor do app.
- Placar ao vivo: o "·" solto depois de "Sem transmissão" sumiu (o separador só aparece quando
  existe data de atualização).
- Foco visível com a cor do app para quem navega de teclado (`:focus-visible`).

## Precisa de você (não dá para fazer pelo código)

1. **Publicar as regras novas** do banco (acima).
2. **Ligar o App Check** no console do Firebase (Play Integrity para o APK, reCAPTCHA na web).
   É a camada que separa o seu app de um script usando a mesma configuração pública.
3. **Senha mínima de 8** em Authentication → Política de senha, e (opcional) exigir e-mail
   verificado para ações sensíveis.
4. Gerar o APK novo, se quiser o número de versão atualizado.

## O que ficou de fora de propósito

- **Imagens no Firebase Storage** e **separar o nó da conta** (histórico paginado): são as duas
  mudanças mais valiosas que sobraram, mas mexem na estrutura dos dados e precisam de migração
  testada com a sua conta real. Ficam para uma próxima rodada, com calma.
- **Remover o resto de `configuracoes/admin_email` nas regras**: se o nó `admin/uid` não existir
  no dia, você perderia o painel de administrador. Precisa ser feito no console, junto com a
  conferência de que `admin/uid` está gravado.
- **Tirar os emojis do texto de interface**: são 169 e vários alimentam as mensagens do WhatsApp,
  onde o emoji é intencional. É uma limpeza que precisa ser feita com o app na mão, tela por tela.
