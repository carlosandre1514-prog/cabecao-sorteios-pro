# Cabeção Arenas

Sistema de reservas para donos de quadras. Roda no mesmo site do Cabeção Sorteios Pro (HTML, JavaScript puro e Firebase), na pasta `arenas/`.

## Telas

| Arquivo | Quem usa | O que faz |
|---|---|---|
| `index.html` + `js/vitrine.js` | Cliente | Lista de arenas, busca, filtro por cidade e tipo, horários livres hoje, "Cadastrar minha arena" |
| `reservar.html` + `js/reservar.js` | Cliente | Página da arena: galeria, aberto hoje, WhatsApp, Como chegar, Sobre, escolha de dia/quadra/horário e pedido |
| `conta.html` + `js/conta.js` | Cliente | Login, dados para reservar, Meus pedidos (Próximos e Anteriores) |
| `painel.html` + `js/painel-arena.js` | Dono | Agenda, Pedidos, Mensalistas, Caixa e Arena (configurações) |
| `js/agenda.js` | Todos | Regras de negócio puras (horários, preços, mensalistas, financeiro, textos de WhatsApp). Testada em `tests/arenas.test.js` |
| `js/fb.js` | Todos | Ponte com o Firebase (login, ler, gravar) |
| `arenas.css` | Todos | Visual único. O bloco "Refinamento visual" no fim do arquivo tem a palavra final |

## Banco de dados (Realtime Database)

Público para leitura: `arenas/<id>` (dados da arena), `arenas_vitrine`, `arenas_aprovadas`, `arenas_ocupacao`, `arenas_fixas_pub`, `arenas_fotos`, `arenas_miniaturas`, `arenas_galeria`.

Só o dono da arena lê e grava: `arenas_reservas`, `arenas_fixas`, `arenas_pedidos` (leitura), `arenas_privado` (chave Pix).

Só o próprio cliente: `arenas_clientes/<uid>` (nome, WhatsApp e lista de pedidos).

Campos de `arenas/<id>`: `dono`, `nome`, `cidade`, `endereco`, `locais` (outras unidades), `whats`, `logo`, `temFoto`, `nGaleria`, `sobre`, `tags`, `pagamento`, `quadras`, `funcionamento`, `duracao`, `diasAntecedencia`, `aceitaPedidos`, `naVitrine`.

A chave Pix **não** fica em `arenas/<id>`: fica em `arenas_privado/<id>/pix` (leitura só do dono). Arenas antigas são migradas sozinhas quando o dono abre o painel.

As regras estão em `database.rules.json` e são testadas por `tests/regras-ataques.mjs` (rodam no emulador do Firebase).

## Regras de ouro

1. Pagamento nunca passa pelo sistema. A arena combina com o cliente pelo WhatsApp.
2. O cliente nunca vê o nome de quem reservou: só "livre" ou "ocupado".
3. Sem emojis na interface nem nas mensagens. Ícones são SVG próprios (`<symbol>` em cada HTML, prefixo `i-` para interface e `t-` para etiquetas).
4. Todo texto vindo do banco passa por `esc()` antes de entrar no HTML.
5. Fotos são reduzidas no aparelho do dono antes de subir (principal 1280px, miniatura 480px).
