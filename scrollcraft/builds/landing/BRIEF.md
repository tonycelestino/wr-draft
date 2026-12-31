# Brief: tela inicial do WR Draft

> Escrito pelo próprio agente a partir do pedido do Tony e das três respostas dele
> (contas no Supabase, identidade do canvas no app inteiro, imagens por IA). Não houve
> entrevista de briefing separada.

## Pedido

"Cria uma tela inicial linda, bem feita, com scroll-craft, parallax, depth-field,
animation/motion, etc. explicando de forma simples o que é o nosso sistema e convidando-o
a se cadastrar ou logar no sistema."

## Para quem

Jogador de Wild Rift que chega pelo celular, sem conta, e não sabe o que é o app.
Precisa entender em uma rolagem o que ele faz e sair com vontade de criar a conta.

## A frase que a pessoa conta para um amigo

"Tem um site que você rola a página e ele joga um draft de verdade na sua frente,
trocando o melhor pick a cada inimigo que entra."

## Gramática

Filmic one-shot. É um argumento linear único (o que é, como funciona, veja funcionar,
o que vem junto, de onde vêm os dados, entre) e o pedido cita parallax e profundidade
de campo. As outras gramáticas não servem: não há texto longo para a editorial, a live
surface proíbe imagem no hero, o mundo contínuo pede vídeo, o pôster proíbe parallax,
não há coleção para a galeria, o split stage proíbe sangria total e a cutlist proíbe
pin e parallax.

## Curva de sentimento

curiosidade (a cidade em camadas) → reconhecimento ("é para o meu draft") → pico de
encanto ("ele pensa de verdade") → confiança (ficha e fontes) → resolução (a marca se fecha).

## Atos

1. **Abertura**, pin 2. Pintura em três camadas (céu, cidades e ponte, primeiro plano) mais
   névoa, centelha e brasas, cada uma com a sua taxa; a câmera avança até a ponte entre os
   dois lados da cidade, a cidade entra em foco e o primeiro plano desfoca e sai de quadro.
   Título cinético que recebe o visitante; segunda fala no meio do avanço.
2. **Como funciona**, flow com entrada escalonada. Três afirmações simples, sem números.
3. **O relógio do draft**, pin 3.6 (pico e assinatura). O motor real (`recommend()`) roda
   sobre o `meta.json` do dia: a cada passo da rolagem trava um inimigo que é counter do
   melhor pick atual, e o pódio se reordena. Rotulado como demonstração com a data dos dados.
4. **A ficha**, pan horizontal. Build, runas e feitiços, ordem de habilidades e counters do
   campeão que venceu a demonstração, com dados e ícones reais.
5. **Os números**, flow com contagem. Só números lidos do `meta.json` (campeões, rotas,
   faixas de elo) e as fontes dos dados.
6. **Fecho**, pin 1.5. As duas pinceladas do logo entram pelos lados e se cruzam no W;
   "Criar conta" e "Já tenho conta".

## Regras que valem aqui

- Nenhum número inventado: tudo vem do `meta.json` carregado na hora.
- Nenhuma arte da Riot no hero. A cena é uma pintura original gerada por IA na conta
  Higgsfield do Tony (placa-mãe no Muse Image 2.0; recomposição vertical e recorte das
  camadas no Nano Banana 3) e está em `src/landing/art/hero/`: céu, cidades com a ponte e
  primeiro plano, em versão deitada (`d-*`, 1920x1080) e em pé (`m-*`, 1080x1920).
  As duas pinceladas do fecho são SVG gerados por `art.mjs`.
- Celular é composto à parte (pintura vertical própria, texto embaixo, painel em coluna);
  telas baixas (celular deitado) têm um arranjo compacto.
- Movimento reduzido: nada fixa, nada depende da rolagem, a demonstração mostra o estado final.
- O motor (`src/landing/engine/scrollcraft.{js,css}`) é cópia sem edição do scroll-craft 0.3.1.
