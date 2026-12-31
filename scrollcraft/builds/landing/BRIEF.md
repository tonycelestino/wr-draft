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

## Segunda versão: o mundo em 3D

Pedido do Tony depois de ver a primeira no ar: "podemos explorar melhor a experiência da
landing page, inclusive melhorar o design das sessões após a hero section, que ficaram meio
apagadas e sem graça. [...] Quero uma experiência realmente única e cinematográfica [...]
Quem sabe até usar algum elemento 3D com webgl". Vieram junto onze referências de design
inspirado em League of Legends e Arcane no Behance e quatro sites (landonorris.com,
jeskojets.com, breakthroughenergy.org, midlife.engineering).

O que saiu das referências: fundo quase preto com ouro velho e um único acento por seção;
molduras de fio duplo com cantos chanfrados e gemas; anéis com marcações; palavra gigante
em contorno atrás do conteúdo; granulado de filme; um objeto que fica na tela a página
inteira e muda de pose a cada seção; um canvas fixo atrás do conteúdo.

A ideia: a centelha da ponte é um cristal hextec de verdade. A rolagem atravessa o cristal
e cai num campo de partículas que desenha cada passo da explicação. O cristal acompanha a
página inteira, vira ouro quando a resposta chega e, no fim, as partículas montam o logo.

## Terceira versão: a caixa hextec

Pedido do Tony depois de ver a segunda no ar: "Gostei, só não gostei do cristal HexTech. Achei
mal feito." Ele trouxe um modelo pronto, "Hextech Crafting Box" (CGTrader, licença Royalty
Free), e escolheu usar em 3D ao vivo. O cristal feito à mão saiu; a caixa entrou no lugar,
com o mesmo papel: fica na tela a página inteira e muda de pose a cada seção. As peças da
armadura se afastam do cubo quando a resposta chega (o modelo não tem tampa nem interior).

## Atos

1. **Abertura**, pin 2.2. A mesma pintura em três camadas, agora em planos 3D: a câmera
   avança até a ponte, a cidade entra em foco e o primeiro plano desfoca. A centelha é a
   caixa hextec, girando devagar. No fim do ato ela vira a gema para a câmera, que entra nela.
2. **Como funciona**, pin 4.8. Cinco passos, um por vez, na ordem que o Tony definiu:
   Rota, Picks, Escolha, Estratégia, Victory. As partículas desenham cada um: o mapa com as
   três rotas (a caixa é o farol acima dele); os dez espaços do draft, cinco azuis e cinco
   magenta; três anéis de ouro em volta da caixa, que dá uma volta, se abre e passa a
   brilhar em ouro; a prancheta tática, o mesmo mapa com três avanços tracejados em ouro, o
   objetivo no rio e os alvos em X, com a caixa pequena na base aliada; e o emblema do
   Victory, duas asas de penas em lâmina, o V embaixo e raios por trás da caixa. O último
   passo não promete vitória: o texto diz que o resto é com o jogador.
3. **O relógio do draft**, pin 3.6 (pico e assinatura). O motor real (`recommend()`) roda
   sobre o `meta.json` do dia: a cada passo da rolagem trava um inimigo que é counter do
   melhor pick atual, e o pódio se reordena. Cada inimigo solta um pulso magenta no mundo
   3D; a resposta final solta um pulso de ouro, a caixa pousada sobre o painel se abre e a
   moldura do painel muda de gema.
4. **A ficha**, pan horizontal 2.8. Build, runas e feitiços, ordem de habilidades e counters
   do campeão que venceu, em cartas com moldura que se inclinam ao passar. Fitas de
   partículas correm atrás.
5. **Os números**, flow com contagem. Só números lidos do `meta.json`, em numerais de ouro
   dentro de mostradores, e as fontes dos dados.
6. **Fecho**, pin 1.8. As partículas montam o hexágono e o W; a cidade volta ao fundo,
   desfocada; "Criar conta" e "Já tenho conta".

## Regras que valem aqui

- Nenhum número inventado: tudo vem do `meta.json` carregado na hora.
- A caixa é um modelo de terceiro que reproduz um objeto do universo do jogo, por escolha
  do Tony. A licença não deixa redistribuir os arquivos: os originais ficam fora do
  repositório, o que entra é um arquivo próprio e cifrado (`src/assets/relic-*.bin`, gerado
  por `scripts/relic/`) e a chave vem do segredo `RELIC_KEY` no build. Sem a chave, ou se o
  arquivo não carregar, o mundo roda sem a caixa. Na versão sem WebGL entra uma imagem
  renderizada dela.
- Fora a caixa, nenhuma arte da Riot no hero. A cena é uma pintura original gerada por IA na conta
  Higgsfield do Tony (placa-mãe no Muse Image 2.0; recomposição vertical e recorte das
  camadas no Nano Banana 3) e está em `src/landing/art/hero/`: céu, cidades com a ponte e
  primeiro plano, em versão deitada (`d-*`, 1920x1080) e em pé (`m-*`, 1080x1920).
  As duas pinceladas do fecho são SVG gerados por `art.mjs`.
- Celular é composto à parte (pintura vertical própria, texto embaixo, painel em coluna);
  telas baixas (celular deitado) têm um arranjo compacto.
- Movimento reduzido: nada fixa, nada depende da rolagem, a demonstração mostra o estado final.
- O motor (`src/landing/engine/scrollcraft.{js,css}`) é cópia sem edição do scroll-craft 0.3.1.
- O mundo 3D (`src/landing/gl/`, three.js) é carregado depois da primeira pintura e fica
  fora do cache offline. A versão em camadas de CSS continua sendo o estado inicial e o
  plano B: sem WebGL, com perda de contexto ou se o aparelho não sustentar a taxa de quadros
  (primeiro baixa a resolução, depois desliga), a página volta para ela. `?gl=off` força o
  plano B e `?gl=force` desliga a medição de quadros (para testes).
- Com movimento reduzido o 3D nem é carregado.
