# Cabeção Arenas

Sistema separado para **donos de arenas e quadras**, no mesmo repositório e no mesmo Firebase do
Cabeção Sorteios Pro (a mesma conta serve para os dois).

| Página | Endereço | Para quem |
|---|---|---|
| Vitrine (todas as arenas) | `.../cabecao-sorteios-pro/arenas/` | jogadores: escolhem arena → dia → quadra → horário |
| Painel do dono | `.../cabecao-sorteios-pro/arenas/painel.html` | quem aluga as quadras (feito para computador; funciona no celular) |
| Página de reservas | `.../cabecao-sorteios-pro/arenas/reservar.html?a=<id-da-arena>` | clientes da arena |

## O que tem

- **Agenda**: dia por dia, por quadra. Toque num horário livre para criar uma **reserva**, um
  **mensalista** (toda semana, mesmo dia e hora) ou **bloquear** (manutenção, evento). Toque numa reserva
  para marcar como paga, mandar a confirmação ou um lembrete no WhatsApp, ou cancelar. No mensalista dá
  para dar folga só num dia ou encerrar.
- **Pedidos**: o que os clientes pedem pela página de reservas. Aceitar confirma e abre o WhatsApp com a
  mensagem pronta; recusar pode avisar o cliente.
- **Mensalistas**: todos os horários fixos e quanto rendem por mês (estimado).
- **Caixa**: hoje, semana, mês e mês passado: previsto, recebido, a receber, por quadra, e a lista de quem
  falta pagar com botão de cobrança no WhatsApp.
- **Arena**: link de reservas (copiar e divulgar), ligar/desligar pedidos, quantos dias para frente,
  quadras (preço normal, à noite e no fim de semana), funcionamento por dia (inclusive depois da
  meia-noite), duração do horário (1h, 1h30, 2h), dados e Pix.

## Página de reservas (cliente)

O cliente escolhe o dia, a quadra e um horário livre, digita nome e WhatsApp e envia o pedido. Depois ele
pode avisar a arena no WhatsApp e já copiar o **Pix copia e cola** com o valor. A página **nunca** mostra
nomes ou telefones de outros clientes: só "livre" ou "ocupado".

## Banco (Firebase)

| Caminho | Quem lê | Quem grava |
|---|---|---|
| `arenas/<id>` | todos (dados públicos da arena) | o dono |
| `arenas_vitrine/<id>` | todos (nome, cidade, tipos, menor preço) | o dono — o painel atualiza sozinho; some se a arena desligar "aparecer na vitrine" ou "aceitar pedidos" |
| `arenas_de/<uid>` | o próprio dono | o próprio dono |
| `arenas_reservas/<id>/<data>/<quadra_hora>` | o dono | o dono |
| `arenas_fixas/<id>` (mensalistas) | o dono | o dono |
| `arenas_ocupacao/<id>/<data>` | todos (só "ocupado") | o dono |
| `arenas_fixas_pub/<id>` | todos (sem nomes) | o dono |
| `arenas_pedidos/<id>` | o dono | qualquer pessoa cria um pedido (se a arena aceita e está aprovada), com login anônimo e no máximo 1 a cada 20 s por celular; só o dono apaga |
| `arenas_limite/<uid>` | ninguém | o próprio celular (hora do último pedido, para o limite) |

**Antes**, ative o login anônimo: Firebase → Authentication → Método de login → Anônimo (veja docs/SEGURANCA.md).

**Para funcionar é preciso publicar as regras novas** (`database.rules.json`) no Firebase:
Console → Realtime Database → Regras → cole o arquivo → Publicar.

Regras de negócio e testes: `arenas/js/agenda.js` e `node tests/arenas.test.js`.

## No computador

Com a tela larga (900px ou mais), o painel ganha menu lateral e a agenda vira uma
grade: **Dia** (horários × quadras) ou **Semana** (horários × 7 dias de uma quadra).
Clique num quadrado livre para reservar, marcar mensalista ou bloquear (um racha da
casa, manutenção). Tudo que o dono marca aparece como **ocupado** para os clientes,
sem mostrar nomes.

## Aprovação das arenas (administrador)

Toda arena nova começa **esperando aprovação**: o dono já usa agenda, mensalistas e caixa,
mas ela não aparece na vitrine e o link de reservas mostra "ainda está sendo liberada".

O administrador aprova no app Cabeção Sorteios Pro: **Mais → Administrador → Cabeção Arenas**
(abas Esperando / Aprovadas / Todas). Ao aprovar, a arena entra na vitrine na hora e o app
oferece avisar o dono no WhatsApp. "Tirar" remove da vitrine e bloqueia novos pedidos;
a agenda do dono continua funcionando.

| Caminho | Quem lê | Quem grava |
|---|---|---|
| `arenas_aprovadas/<id>` | todos | só o administrador |

As regras também exigem a aprovação para gravar em `arenas_vitrine` (dono) e para um
cliente criar `arenas_pedidos` — não dá para burlar pelo navegador.

## Horários fixos (mensalistas e grupos)

Um horário fixo pode repetir de quatro jeitos:

| Repete | Exemplo |
|---|---|
| Toda semana | Toda quarta às 20h |
| A cada 15 dias | Sexta sim, sexta não |
| Uma vez por mês, num dia da semana | Toda 1ª sexta do mês · toda última sábado do mês |
| Uma vez por mês, no mesmo dia | Todo dia 15 (em mês mais curto, cai no último dia) |

O painel mostra os próximos jogos antes de salvar e recusa um horário fixo que caia
no mesmo dia e hora de outro. A estimativa do mês considera a repetição de cada um.
