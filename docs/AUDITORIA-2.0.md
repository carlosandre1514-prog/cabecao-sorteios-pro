# Auditoria da versão 2.0 (22/12/2026)

Vale para o Cabeção Sorteios Pro, o Cabeção Arenas e a Administração.
Situação: **pronta para você analisar. Ainda não foi publicada.**

## 1. Segurança e banco de dados

| O que foi olhado | Resultado |
|---|---|
| Ataques às regras do banco (`tests/regras-ataques.mjs`) | 35 de 35 passam, no emulador do Firebase |
| Uso normal nas regras (`tests/uso-real.mjs`) | 16 de 16 passam |
| Texto de usuário virando código na página (XSS) | Revisado nas telas do app, das arenas e da administração. Nenhum caso aberto |
| Senhas ou chaves secretas no código ou no histórico do GitHub | Nenhuma |
| Páginas sem política de conteúdo (CSP) | Nenhuma |

### Corrigido nesta versão
- **Contadores de uso**: qualquer um podia criar contadores com nome e data inventados e encher o banco.
  Agora só entram os eventos e as datas que existem.
- **Suporte**: nome, e-mail e racha da mensagem não tinham limite de tamanho. Agora têm.
- **Lista de presença e placar ao vivo**: os códigos e os textos têm formato e tamanho conferidos no servidor.
- **Preço da quadra**: só número. Antes o banco aceitava qualquer texto no lugar.
- **Resposta do pedido de reserva**: só a arena responde, e só "sim" ou "não". O cliente pode cancelar o próprio pedido.
- **Telas com login dentro de outro site**: não abrem mais (golpe da página invisível por cima).
- **Administração em um lugar só**: as telas antigas de dentro do app saíram. Menos lugar para dar erro.

### Limites que continuam
- Os recursos do Pro rodam no celular. Quem entende de programação consegue liberar cor e escudo só no próprio
  aparelho. Não ganha dados de ninguém nem mexe em dinheiro.
- Não há servidor próprio para barrar robôs. As regras limitam tamanho, formato e quantidade de pedidos.

## 2. Pagamento

- **Sorteios Pro**: pago a você, pelo Asaas. O app não vê nem guarda cartão.
- **Cabeção Arenas**: você **não** entra no pagamento. A arena escolhe: na hora, antes por Pix (a chave é dela e vai
  na mensagem de WhatsApp dela) ou os dois. O sistema não cobra, não recebe e não ganha comissão, e isso está escrito
  nos Termos, na página de reserva, na tela do pedido e no painel da arena.

## 3. Parte legal

- **Termos de uso** refeitos na parte das arenas e com um item novo sobre anúncios. Como a mudança é importante, o app
  pede o aceite de novo.
- **Política de Privacidade** (LGPD) atualizada: pagamento direto, resposta do pedido, anúncios e o motivo de não haver
  encarregado nomeado.
- **Nome na lista de presença**: quem escolhe o próprio nome, ou entra como "Sou novo no racha", autoriza o uso do nome
  na lista, no sorteio e no placar. A data da autorização fica guardada.
- **Anúncios**: um vídeo por vez, embaralhado, antes do sorteio e ao encerrar o campeonato (quem é Pro não vê). Sempre marcados como "Publicidade", iguais para todos, e proibidos os de aposta, bebida, cigarro e
  conteúdo adulto.
- **Licenças** de terceiros: fonte Archivo (SIL Open Font) e Three.js (MIT), as duas livres para uso comercial.

Este documento é uma revisão técnica. Não substitui a leitura de um advogado antes de vender o sistema.

### Ponto de atenção: banner "Participe dos sorteios!"
O banner do Sorteios Pro mostra moedas, um presente e a frase "Participe dos sorteios!". O app divide times, não dá
prêmio. Sorteio de prêmio no Brasil precisa de autorização (Lei 5.768/1971), e anúncio que promete o que não existe é
publicidade enganosa (Código de Defesa do Consumidor, art. 37). A imagem entrou como você mandou. O mais seguro é trocar
por algo como "Times equilibrados em segundos", sem moedas e sem presente.

## 4. Só você pode fazer (depois de aprovar)

1. **Publicar as regras novas do banco**: Firebase → Realtime Database → Regras → colar `database.rules.json` → Publicar.
   Fazer isso junto com a publicação do site. Sem as regras novas, a lista de assinantes, a resposta do pedido e a opção
   "na hora / antes por Pix" não gravam.
2. **Dados do responsável**: Administração → Sorteios → Dados do responsável. O Decreto 7.962/2013
   pede que quem compra veja nome, CPF ou CNPJ, endereço e contato. CPF e endereço ficam em `vendedor`, que o banco só entrega
   para quem está logado, e aparecem na tela do plano Pro, antes do pagamento. Com CNPJ, o CPF sai sozinho.
3. **Marca**: registrar "Cabeção Sorteios" e "Cabeção Arenas" no INPI antes de comercializar.
