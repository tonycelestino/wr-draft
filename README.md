# WR Draft

Assistente de draft para Wild Rift: você cadastra seus campeões favoritos por rota, e a cada draft o app sugere os bans que protegem esse pool, recalcula o melhor pick conforme aliados, inimigos e bans, e no fim escreve um plano de jogo por IA para ler na tela de carregamento. Também mostra build, runas, feitiços, ordem de habilidades, counters e sinergias de cada campeão. PWA instalável, funciona offline com os últimos dados baixados.

## Rodando

```bash
npm install
npm run dev      # desenvolvimento
npm run build    # gera dist/
npm test         # testes do motor, do pool, do pedido de estratégia, das telas de dados, do gráfico e do saldo
npm run test:e2e # fluxo do teclado no navegador, sobre o dist/ (antes: npm run build)
npm run sync     # atualiza public/data (estatísticas, builds e ícones)
```

## De onde vêm os dados

| Dado | Fonte | Frequência |
| --- | --- | --- |
| Vitória, pick, ban e posição no ranking oficial, por rota e elo | JSON oficial da Riot/Tencent (servidor CN, Diamante+ até Lendária) | diária |
| Nomes em pt-BR, tags, artes e o kit (quais habilidades falam de cura, escudo e controle) | Riot Data Dragon | a cada sync |
| Builds, runas, feitiços, ordem de skills, counters e sinergias (por rota) | Páginas de guia do WildRiftFire (scraping) | a cada sync |

`scripts/sync.mjs` junta tudo em `public/data/meta.json` e baixa os ícones para `public/data/img`. Se o guia de um campeão falhar, o dado anterior dele é mantido; se mais de 30% falharem (mudança de layout do site), o sync aborta sem sobrescrever nada. O parser do HTML fica isolado em `scripts/parse-guide.mjs`.

O tier (S+ a C) é calculado no app a partir das estatísticas oficiais, por rota e elo.

### Histórico diário

Cada sync guarda as estatísticas do dia em `public/data/history/AAAA-MM-DD.json` (vitória, pick, ban e posição oficial por elo, rota e campeão) e lista as datas em `public/data/history/index.json`. Ficam os últimos 90 dias; o resto continua no histórico do git. O arquivo do dia também traz a faixa "todos os elos", que o app ainda não mostra.

Com o dia anterior guardado, o sync grava em cada estatística do `meta.json` a variação de vitória, pick e ban em pontos percentuais (`d`) e a data de comparação (`deltaFrom`). O app mostra essa variação na lista do Meta e na ficha. Se o último dia guardado tiver mais de 7 dias, a variação não é calculada. A lógica fica em `scripts/history.mjs`.

## Identidade visual

Estilo de cinema pintado, inspirado em Arcane: fundo de fuligem, molduras de latão, azul Hextec para aliados e magenta Cintila para inimigos. As cores, as fontes (Antonio nos títulos, Inter no texto, Permanent Marker no rabisco "melhor pick!") e as formas ficam nas variáveis no topo de `src/styles.css`. As pinceladas e o granulado estão em `src/assets`; o símbolo e os ícones do PWA, em `public/icons`.

Os ícones da interface saem de uma biblioteca própria: os desenhos ficam em `src/icons/library.ts` (grade de 24, traço de 1,75, pontas retas) e o componente `<Icon name="vitoria" />` em `src/icons/Icon.tsx`. O traço segue a cor do texto; a luz do ícone (a faísca, uma gema ou um lado iluminado) segue `--icon-accent` ou a prop `accent`. Azul e magenta só entram como acento em ícones de aliado e inimigo.

A arte do duelo na aba Início (`src/assets/duelo.webp`) e as ilustrações das fichas são da Riot Games, tiradas do Data Dragon. Campeões com skin de Arcane usam essa ilustração na ficha (lista em `src/data.ts`). Cada ilustração é enquadrada pelo rosto do campeão (`src/art.ts`, lista `FOCUS`, marcada à mão). Campeão novo sem entrada ali usa o enquadramento padrão; se trocar a skin de um campeão, confira o ponto dele.

## Desktop

Em janelas com pelo menos 1000 × 600 px (computador ou tablet deitado) o app troca o layout de celular por um painel de tela cheia (`src/desktop`), carregado à parte: quem abre no celular não baixa esse código. O estado é o mesmo (draft, elo, favoritos, estratégia), então dá para redimensionar a janela no meio de um draft sem perder nada.

- **Sala de Comando** (`Command.tsx`): escolha da rota com a ilustração do seu principal, o pool da rota com os bans que o protegem, o pulso do meta (quem mais subiu e caiu desde o dia anterior), o topo de cada rota e os mais banidos. As listas mostram quantas linhas couberem na altura do monitor.
- **Mesa de Draft** (`DraftTable.tsx`): seu time à esquerda, inimigos à direita, e no centro o placar do draft, os bans, a recomendação e a grade de campeões sempre aberta. O campeão escolhido na grade vai para o destino marcado (ban, aliado, inimigo ou seu pick) e também pode ser arrastado até um slot.
- **Observatório do Meta** (`Observatory.tsx`): a tabela da rota, ordenável por coluna, ao lado do mapa do meta (escolha × vitória, com o tamanho do ponto pela taxa de ban). A visão Panorama mostra as cinco rotas por tier de uma vez.
- **Ficha** (`Dossier.tsx`): a ficha do campeão em janela larga, com vitória por elo e a tendência dos últimos dias.

O plano de jogo tem janela própria no desktop (`Briefing.tsx`): a condição de vitória em destaque, as três fases numa linha do tempo, os cartões de ameaças, papel nas lutas e ajuste de item, e a build sob o nome do campeão. O texto e a geração são os mesmos do celular (`src/strategy.ts`); sem a IA, a janela mostra o resumo pelos dados com a build completa. Cada fase traz a força do campeão em três degraus (a linha `Força:` do plano), e uma faixa de itens de resposta mostra as trocas que o guia registra para o que o time inimigo tem (`src/answers.ts`), com ou sem IA.

A balança do draft mostra a barra de 100 pontos (`draftScore`, a mesma do celular), aberta nos cinco fatores, com o último movimento, os confrontos e as sinergias que renderam pontos. Os anéis de cada recomendação e a ficha larga leem os confrontos pela rota. As leituras próprias do desktop ficam em `src/desktop/insight.ts`, cobertas por `tests/desktop.test.ts`.

A ficha larga mostra a build em etapas (início, botas, núcleo, build completa), o estilo da build e as trocas por situação em português, e troca o elo sem fechar. A Mesa de Draft tem o botão Compartilhar, que gera a mesma imagem do celular (`src/share.ts`) e baixa o PNG quando o navegador não tem folha de compartilhar.

O desktop baixa os últimos 30 dias de `public/data/history` (`src/history.ts`) para desenhar a tendência na ficha; o celular baixa 14, só ao abrir uma ficha. O "Pulso do meta" e o recorte por rota no Observatório usam o mesmo "o que mudou" do celular (`src/shift.ts`): quem subiu, quem caiu e quem passou a ter estatística, desde o dia anterior ou, quando o histórico tem um dia perto de sete dias atrás, desde a semana passada. A coluna de tendência na tabela do Meta aparece quando houver pelo menos 3 dias guardados.

### Teclado

Os atalhos são para quem está com o celular ou o tablet numa mão e registra o draft no computador com a outra. O ciclo é tecla do lado, começo do nome, `Enter`: `I` `yas` `Enter` põe o Yasuo no time inimigo, e a busca já fica pronta para o próximo. `?` abre a lista completa no app (`src/desktop/Shortcuts.tsx`); a lógica fica em `src/desktop/keys.ts`, coberta por `tests/keys.test.ts`.

| Onde | Teclas |
| --- | --- |
| Qualquer sala | `1` `2` `3` `4` trocam de sala, `R` a rota, `E` o elo (com Shift, para trás), `?` mostra os atalhos |
| Draft | `B` `A` `I` `P` marcam ban, aliado, inimigo ou seu pick e abrem a busca; `/` ou Espaço só abre a busca; `Shift+1…9` escolhe a sugestão com esse número ou, com o destino em Ban, marca como banida; `Backspace` ou `Ctrl+Z` desfaz; `G` gera a estratégia; `N` começa outro draft |
| Na busca | `Enter` coloca o campeão marcado, as setas mudam a marca, `Shift+Enter` abre a ficha; com a busca vazia, Espaço troca o destino e `Backspace` desfaz |
| Comando | `N` começa o draft na rota marcada |
| Meta | setas andam pela tabela, `V` alterna rota e panorama, `F` destaca os favoritos |
| Ficha e plano | setas e Espaço rolam, `Esc` fecha; na ficha, `R` e `E` trocam rota e elo |

Desfazer guarda as últimas 60 mudanças do draft, inclusive um "Novo draft", até a página ser recarregada.

Todo pull request roda os testes, o build e o fluxo do teclado (`.github/workflows/ci.yml`).

### Atmosfera

O fundo é uma cena em WebGL2 escrita à mão (`src/desktop/fx/atmosphere.ts`, sem three.js): fumaça azul e magenta que se encontram no meio da tela, o portal hextec, brasas e um pulso de luz a cada ban ou pick. Na Mesa de Draft, a linha de encontro das duas cores acompanha a barra do draft.

O botão na barra de cima alterna entre **Cinema**, **Leve** e **Desligados**; a escolha fica guardada no navegador. A cena mede o próprio ritmo: se a máquina não sustentar perto de 37 quadros por segundo, ela baixa a qualidade sozinha e, se ainda assim não der, sai e deixa o fundo pintado em CSS. Com a janela sem foco roda a um terço do ritmo, e com "reduzir movimento" ligado no sistema desenha um quadro parado. `?fx=force` na URL desliga essa medição, para testar em máquina sem placa de vídeo.

## Como a recomendação funciona

`src/engine.ts` dá a cada campeão uma nota que é 50 mais cinco partes, e cada sugestão mostra os motivos:

| Parte | O que mede | De onde vem |
| --- | --- | --- |
| Força no meta | quão forte o campeão está na rota e no elo | z-score de vitória, pick e ban (`standings`) |
| Encaixe na rota | se a rota é mesmo do campeão ou uma secundária | fatia dos picks do campeão em cada rota (`laneShare`) |
| Confrontos | quem ele countera e quem o countera entre os inimigos | counters registrados por rota |
| Sinergia | combinação com os aliados | sinergias registradas por rota |
| Composição | dano físico/mágico e linha de frente | classe e tipo de dano |

Counters e sinergias têm grau. Cada guia registra, para uma rota do campeão, quem o countera e quem combina com ele, e em que rota esse outro campeão joga. Com isso:

- **Counter direto na rota** (grau 3): os dois estão nas rotas do registro. Zed countera a Lux do meio, não a Lux suporte.
- **Counter leve** (grau 1): o registro existe, mas para outra rota de um dos dois.
- **Sinergia ideal** (grau 3) quando os dois campeões registram um ao outro; **boa** (2) quando só um registra; **leve** (1) quando o registro é de outra rota.

Os pesos ficam em um lugar só (`WEIGHTS`). Eles não saem de partidas, porque o app não tem resultado por confronto: são uma régua escolhida, ancorada na taxa de vitória (um desvio padrão de força na rota equivale a cerca de 2 pontos percentuais e vale 9 pontos de nota).

### As rotas dos campeões

Cada campeão entra no draft já na rota provável. `teamSpots` (`supabase/functions/strategy/draft.ts`) olha todas as distribuições do time sem repetir rota e pesa cada uma pelas taxas de escolha: a mais provável vale, e a soma das outras dá a porcentagem de cada rota.

O jogador confirma ou corrige com um toque. Na Mesa de Draft, o card mostra a rota provável marcada, a segunda ao lado e `⋯` para as cinco (`src/components/LaneChips.tsx`). No celular, tocar no retrato abre as cinco rotas, a ficha e a remoção; ao registrar um campeão de rota incerta (menos de 80%), elas já abrem sozinhas.

- Rota confirmada não muda mais; o app reorganiza só quem não foi confirmado. Dois confirmados na mesma rota trocam de lugar (`moveLane`).
- Tocar na rota confirmada devolve o palpite ao app. Campeão que sai do draft perde a confirmação.
- As confirmações ficam em `DraftState.locks` e valem para a barra, a recomendação, os bans, os itens de resposta e a Estratégia.

### A barra do draft

São 100 pontos divididos entre os dois times. Começa em 50 a 50 e cada pick, de qualquer lado, empurra (`draftBar`, a mesma conta no app e na função de Estratégia):

| Fator | O que entra | Régua |
| --- | --- | --- |
| Força na rota | taxa de vitória do campeão na rota e no elo, puxada para 50% quando pouca gente o joga ali | dos dados; sem estatística na rota, cerca de −2 |
| Confrontos | quem countera quem, pelo grau | 2,5 / 1,5 / 0,75 por par |
| Sinergia | pares do mesmo time, pelo grau | 1 / 0,6 / 0,25 por par |
| Composição | com quatro ou mais campeões: um tipo de dano só, ou ninguém na linha de frente | −1,25 cada |
| Você | suas partidas importadas com o seu pick, comparadas ao esperado dele | cresce com as partidas, no máximo 5 |

Popularidade (pick e ban) não conta como força. Cada campeão mostra quantos pontos move, sempre do ponto de vista do seu time, e a soma das partes fecha com a barra. A escala desenhada vai de 35 a 65, com as marcas, porque quase todo draft cai aí; o número é o verdadeiro. Até 1,5 ponto do meio conta como equilibrado.

É uma estimativa só pelo draft. A taxa de vitória vem dos dados; as réguas de confronto, sinergia e composição são escolhidas (`BAR`), porque a fonte não traz taxa de vitória por confronto.

### Conferir a previsão

O app guarda a previsão de cada draft a partir do seu pick e de três inimigos (`src/forecast.ts`, `src/useForecasts.ts`): no aparelho e na tabela `draft_forecasts`. O mesmo draft em andamento atualiza a mesma linha; reaberto depois, não reescreve o que foi previsto. Ao importar a partida, a previsão é achada pelos campeões. A Central de Partidas mostra quantas vezes o favorito da barra venceu, e a aba Draft da partida mostra o que a barra marcava.

Mudou alguma régua em `BAR`, aumente `BAR_VERSION`: a conferência só junta previsões da versão atual. Num servidor sem a tabela (migração `20270101180000_draft_forecasts.sql`), tudo funciona só naquele aparelho.

### O plano e a partida

A aba Draft de uma partida mostra o plano que a Estratégia deu para aquele draft ao lado do que os prints registraram (`src/matches/plan.ts`, `PlanPart.tsx`), sem chamada de IA: a vantagem de ouro, as marcas de abate e os objetivos de cada fase, como terminou cada ameaça citada e quais itens citados estavam no inventário do fim. O plano fala em momentos, não em minutos; o corte das fases aos 5 e aos 12 minutos é uma convenção da tela (`STAGE_CUTS`). A tela não diz se o jogador seguiu o plano, porque os prints não mostram isso.

O plano vem da tabela `strategies` e é achado pelos campeões: o mesmo pick, pelo menos três inimigos no draft e no máximo um campeão diferente, para aceitar um retrato mal lido.

Na revisão dos prints, o app compara os campeões lidos com os drafts guardados para a previsão (`misread`). Quando um draft recente bate quase todo, com até dois campeões diferentes, a revisão diz quem falta. Quando nenhum se parece com a partida, não diz nada.

### Listas de sugestão

- **Seu pool** (`rankPool`): os favoritos da rota, reordenados a cada pick. Favorito banido ou escolhido por alguém vai para o fim da lista, marcado.
- **Fora do seu pool** (`recommend`): os melhores do meta para o draft, sem repetir os favoritos. Vira a lista principal quando nenhum favorito sobra.
- **Bans** (`suggestPoolBans`): até três campeões que counteram os favoritos ainda disponíveis, com peso maior para o favorito principal e para quem é forte e muito banido no elo. Sem favoritos, cai nos mais fortes do meta.

Os dados de matchup são listas de counters (cerca de três por rota), não taxas de vitória por confronto; a recomendação é tão boa quanto essas listas.

As rotas aparecem como Barão, Selva, Meio, Dragão e Suporte (internamente `top`, `jungle`, `mid`, `adc`, `support`).

### Registrar picks e bans por toque

No celular, **Registrar pick ou ban** abre a lista de campeões sem destino fixo: um toque escolhe o campeão e a barra de baixo pergunta o lado (aliado, inimigo ou ban). O campeão vai para a primeira vaga livre daquele lado e a lista continua aberta para o próximo, que é como os picks chegam numa seleção ao vivo. Lado cheio fica desligado e avisa. Tocar num espaço vazio do time continua funcionando como antes. No teclado, Enter escolhe o primeiro resultado da busca e Tab chega aos três lados.

Sem nenhum pick, a barra aparece em 50 a 50.

### Compartilhar o draft

Depois do primeiro pick, **Compartilhar draft** desenha o draft em uma imagem 1080×1350 (`src/share.ts`): arte do pick, os dois times, a barra e o endereço do app. No celular abre a folha de compartilhar do aparelho; onde ela não aceita arquivo, a imagem é baixada. A arte e os ícones vêm do Data Dragon, que libera o uso em canvas; uma imagem de outro domínio sem essa liberação fica de fora do desenho, sem quebrar o resto.

## Meta

A aba Meta abre com **O que mudou** (`src/shift.ts`): quem subiu e quem caiu de taxa de vitória e quem apareceu em uma rota, em todas as rotas do elo escolhido. A comparação padrão é com o dia anterior do histórico. Quando o histórico tem um dia entre 5 e 9 dias atrás, aparece também a comparação com a semana; dia ausente não é interpolado. Só entra quem tem pelo menos 1% de pick, porque abaixo disso a taxa balança demais.

A cor da taxa de vitória (verde a partir de 52%, vermelho abaixo de 49%) sai de um lugar só, `wrTone` em `src/data.ts`, e vale para o celular e o desktop. A regra olha o número como ele aparece na tela, com uma casa.

## Ficha do campeão

A ficha acompanha a rota e o elo, e o elo pode ser trocado ali mesmo. A build aparece em etapas (início, botas, núcleo, build completa), com o estilo que o guia marca e as trocas por situação em português ("anti-cura", "contra controle"). Confrontos e sinergias são os da rota selecionada.

### Tendência

A ficha desenha a taxa de vitória do campeão, dia a dia, na rota e no elo escolhidos (`src/components/Trend.tsx`, geometria em `src/trend.ts`). O celular baixa as últimas duas semanas do histórico só quando uma ficha abre.

- **Dia ausente não é inventado.** A posição no eixo é a do calendário e a linha só liga dias seguidos; um dia sem dado deixa um vão, e a legenda diz quantos faltam. O minigráfico do desktop segue a mesma regra.
- **Toque, mouse e teclado.** Tocar ou passar o mouse escolhe o dia mais perto; com o foco no gráfico, as setas andam de dia em dia e Home/End vão às pontas. O dia escolhido é lido embaixo, com a variação desde o dia guardado anterior.
- Com menos de dois dias guardados, a seção explica o que falta.

Toda seção da ficha que pode faltar (trocas por situação, ordem de habilidades, counters, sinergias) aparece com uma linha escrita dizendo que não há registro, em vez de sumir.

## Pool de favoritos

Até três campeões por rota, em ordem de preferência. No primeiro acesso o cadastro pergunta as rotas e depois os campeões; daí em diante, **conta → Meus favoritos** (ou "Editar favoritos" no Início) abre uma tela só com as cinco rotas, onde dá para adicionar e tirar campeões de qualquer uma. Pedida a partir de uma rota sem favoritos, a edição já abre a busca dela. `src/pool/usePool.ts` guarda uma cópia no aparelho (o app abre e funciona offline) e sincroniza com a tabela `lane_pools` do Supabase, protegida por RLS: cada usuário só lê e escreve as próprias linhas.

Fora do pool, o favorito leva uma fita dourada no canto do retrato (`src/components/Fav.tsx`, a silhueta do ícone `favorito`): na tier list e no mapa do meta, no Panorama, nas listas de alta e queda, na grade do draft e nos confrontos da ficha, que também diz "Seu favorito em tal rota". Onde a tela mostra uma rota, vale o pool daquela rota (`isFav` em `src/pool/favorites.ts`): favorito do Meio não é marcado na coluna do Suporte. No Meta, o botão **Meus favoritos** apaga os outros campeões e, na tabela, traz os seus para o topo.

## Perfil

**Conta → Meu perfil** reúne nome, avatar (foto do Google, um campeão ou as iniciais), rota principal, elo das estatísticas, favoritos, o saldo de estratégias, troca de senha (só para quem entra com e-mail) e a saída deste ou de todos os aparelhos. Não há tabela própria: o que a pessoa escolhe fica no `user_metadata` da conta, em chaves nossas (`display_name`, `avatar`, `main_lane`, `rank`), porque o login com Google reescreve `name` e a foto. Mudança feita sem conexão fica no aparelho e sobe quando der (`src/auth/AuthProvider.tsx`).

### Privacidade, meus dados e exclusão

Na mesma tela, **Privacidade** tem três coisas. **Meus dados → Baixar** junta num JSON tudo o que o servidor guarda da conta (login, favoritos, estratégias, previsões, partidas e uso da IA), lido com a própria sessão (`src/auth/privacy.ts`). **Política de privacidade** abre `privacidade.html`, uma página à parte que não pede login (`https://tonycelestino.github.io/wr-draft/privacidade.html`; serve também para a tela de consentimento do Google). **Excluir conta** pede a palavra `EXCLUIR` e chama a função `account` (`supabase/functions/account/`), que apaga o usuário; as tabelas saem junto por `on delete cascade`, e o app limpa as cópias do aparelho.

Para publicar a função: `supabase functions deploy account --no-verify-jwt` (ela confere o login no próprio código). O merge não publica funções; sem ela, excluir a conta avisa que não deu e nada é apagado. Uma tabela nova com dados de usuário precisa referenciar `auth.users` com `on delete cascade`, entrar no arquivo de "Baixar meus dados" e na página de privacidade.

## Estratégia por IA

Com o pick confirmado, **Gerar estratégia** chama a função `strategy` do Supabase (`supabase/functions/strategy/`), que devolve em streaming um plano em sete partes: condição de vitória, níveis 1 a 4, meio de jogo, fim de jogo, ameaças, papel nas lutas e ajuste de item.

- O app envia só a rota, o elo, os ids dos campeões e as rotas confirmadas. A função confere o login, valida os ids contra o `meta.json` publicado e monta o pedido no servidor (`brief.ts`); nenhum texto livre do navegador chega ao modelo.
- O pedido diz, campeão por campeão, se a rota é confirmada ou provável, e leva o balanço da barra e os pares registrados entre os outros jogadores.
- O mesmo draft não é gerado duas vezes (rota confirmada conta como mudança): a resposta fica na tabela `strategies` e numa cópia no aparelho.
- Limite de 30 estratégias por usuário a cada 24 horas. O saldo aparece antes de gerar, embaixo do botão, e de novo no fim do plano (`src/quota.ts`): o app conta as estratégias da própria conta nas últimas 24 horas, a mesma conta que a função faz. No limite, o aviso diz a que horas a próxima libera. Um draft que já tem estratégia salva não gasta, e o botão avisa.
- Sem a chave configurada, sem internet ou no limite, a tela mostra um resumo montado só com os dados do app.

Segredos da função (painel do Supabase → Edge Functions → Secrets):

| Segredo | Obrigatório | Para quê |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | sim | Chave da API da Anthropic. Só existe aqui; nunca no repositório nem no navegador. |
| `STRATEGY_MODEL` | não | Troca o modelo (padrão `claude-opus-5-6`). |
| `STRATEGY_DAILY_LIMIT` | não | Troca o limite diário por usuário (padrão 30). Se mudar, defina `VITE_STRATEGY_DAILY_LIMIT` com o mesmo valor no build, para o saldo mostrado bater. |
| `META_URL` | não | De onde a função lê o meta (padrão: o `meta.json` do GitHub Pages). |

Para publicar a função de novo: `supabase functions deploy strategy --no-verify-jwt` (ela confere o login no próprio código). O banco está em `supabase/migrations/`.

### Força por fase

O plano traz três fases (níveis 1 a 4, meio de jogo, fim de jogo), e cada uma abre com uma linha `Força: alta|média|baixa`. A tela lê essas linhas e desenha a curva de força do campeão nesta partida (`powerCurve` em `src/strategy.ts`). É uma estimativa do modelo, como o resto do plano. Um plano sem as três linhas (gerado antes desta mudança, ou com a função ainda na versão anterior) aparece normalmente, só sem a curva. Mudar o prompt exige publicar a função de novo no Supabase.

### Itens de resposta

Abaixo do plano, e também no resumo sem IA, a tela mostra o que o time inimigo pede de item (`src/answers.ts`): cura, escudo, controle de grupo, dano mágico ou físico em peso, crítico, velocidade de ataque, assassinos e tanques. Cada aviso cita os campeões que o geraram e, quando o guia do seu pick registra uma troca para aquela situação, mostra qual item entra e qual sai. Sem troca registrada, só o aviso aparece.

De onde sai cada sinal:

- **Cura, escudo e controle:** o sync conta quantas habilidades de cada campeão falam disso nos textos do Data Dragon (`scripts/kit.mjs`). É leitura por palavra-chave do kit de PC: indica presença, não intensidade, e pode errar em campeões que mudam no Wild Rift. Por isso o aviso sempre diz quem o gerou.
- **Crítico e velocidade de ataque:** os itens da build registrada de cada inimigo.
- **Dano, assassinos e tanques:** tipo de dano e classe do campeão.

## Partidas

A aba **Partidas** (no painel de tela grande, a sala `4`) guarda as partidas do jogador e diz o que mudar no próximo jogo. O Wild Rift não tem API pública de histórico: a entrada são prints das telas do próprio jogo, lidos por IA na função `matches` do Supabase (`supabase/functions/matches/`).

Há dois jeitos de importar, no botão **Importar prints**:

- **Uma partida, com análise.** Quatro prints do fim do jogo: o placar e, em Stats, as telas Data (página General), Item e Graph (aba Gold). A página Gold de Data é opcional: com ela a análise sabe de onde veio o ouro de cada time (abates, tropas, monstros, torres). Em qualquer ordem; a leitura reconhece cada tela pelo conteúdo.
- **Histórico de partidas.** Prints da lista de histórico do perfil. Cada print traz várias partidas com resultado, campeão, placar, ouro e data. Até 12 prints por vez, lidos de quatro em quatro. O retrato da lista é pequeno: a leitura dá o nome mais parecido e marca os que são palpite, e a revisão pede para conferir esses antes de salvar.

O caminho de uma partida:

1. O navegador reconhece, sem IA, os dez campeões e o gráfico de ouro (`src/matches/look.ts` e `vision.ts`, explicados abaixo). Depois reduz os outros prints para 1200 px de largura (`src/matches/image.ts`) e envia à função. Os prints não são guardados em lugar nenhum.
2. A função lê os números (`read`) e devolve a partida já conferida por `toMatch` em `core.ts`: números em faixa, listas com teto, textos só como rótulo curto. Só quando sobra campeão sem nome o placar vai de novo, a 1800 px, para a chamada `names`; retrato sem certeza volta em branco, não com um palpite.
3. A tela de **revisão** mostra tudo antes de salvar: o jogador marca a própria linha, troca campeão pelo retrato, corrige números, e vê avisos quando as contas entre as telas não fecham (abates do time contra o placar, ouro do placar contra o gráfico). O campeão que veio da chamada `names`, e não dos retratos, é palpite: fica marcado com “?” até o jogador trocar ou confirmar. Sem as quatro telas obrigatórias a partida não é salva.
4. O app grava a linha na tabela `matches` com a sessão do usuário (RLS) e pede a leitura (`analyze`). A função relê a linha do banco, passa pela mesma conferência e monta o pedido no servidor. A resposta é a **leitura** da partida, descrita abaixo.

**A leitura.** É o que a IA escreve sobre a partida, num formato fixo (`reading.ts`): um título, de 3 a 6 frases, até 3 frases sobre o build, uma pergunta do treinador com 2 ou 3 respostas e um plano de 3 metas, cada meta com a evidência e um número para conferir no próximo jogo. Cada frase diz de onde veio (**Números** dos prints, **Seu relato** ou **Hipótese**) e aponta a aba de evidência, e o minuto quando é a linha do tempo; na página, tocar na frase abre essa evidência.

- *Ficha de fatos.* O modelo não faz conta. `sheet.ts` entrega as contas prontas, um bloco por aba: pico, fim, maior queda e maior subida da vantagem, o que aconteceu depois do pico numa derrota, você contra o rival de rota, as rotas lado a lado, quem concentrou os abates, o ouro por origem, o draft contra o Meta do elo, e os itens contra o guia com o catálogo (`public/data/items.json`). `facts.ts` tem as contas que a página e a ficha dividem.
- *Conferência dos números.* Todo número que vai no pedido fica registrado. Frase, meta ou pergunta que cite um número fora desse registro sai da leitura; se sobrarem menos de 3 frases ou 2 metas, ou se o título cair, a leitura inteira é recusada e a reserva escreve. Contagens até 10 e minutos da partida passam sem registro.
- *Relato e treinador.* O jogador pode contar o que viu (até 1.200 caracteres) e responder à pergunta; cada um refaz a leitura com `redo`. O relato vai no pedido como informação, entre aspas triplas, e fica na coluna `report`. O pedido manda chamar os jogadores pelo campeão ou pela rota, nunca por apelido.
- *Quando a IA é chamada.* Abrir uma partida nunca chama. A leitura salva volta do banco, e refazer com o mesmo relato, a mesma resposta e os mesmos campeões também (a chave disso fica na própria leitura). Corrigir um campeão deixa a leitura para trás e a página oferece atualizar. Uma análise do formato anterior continua aparecendo e só vira leitura nova a pedido.
- *O que fica guardado.* A leitura em `reading` (jsonb), o relato em `report`, e o mesmo conteúdo em texto em `analysis`, para a versão do app que ainda não conhece a leitura nova. Só a função escreve as três colunas.

**O que é lido sem IA.** Cada leitura confere a si mesma e, na dúvida, deixa aquele pedaço para a IA.

- *Campeões.* O app compara os retratos da tela Item (ou do placar) com os retratos oficiais do Wild Rift, guardados em `public/data/img/portraits.json`. O arquivo é montado por `scripts/portraits.mjs`, que roda junto com `npm run sync`. As posições em `LAYOUTS` foram medidas em prints de iPad; em outro formato de tela os nomes saem da chamada `names`, até alguém medir esse formato e acrescentar uma linha ali. Falta o retrato do Aphelios na fonte oficial.
- *Gráfico de ouro.* Os pontos brancos dão a curva, as etiquetas da esquerda dão a escala, e a cor dos ícones separa abates e objetivos dos dois times. O desenho de cada ícone de objetivo é comparado com os três da legenda do gráfico (dragão, arauto, barão) e o tipo fica guardado junto do horário; um ícone coberto por outro, ou que não é nenhum dos três, fica sem tipo. O tipo aparece na linha do tempo, na leitura e no PDF; partidas importadas antes disso seguem só com horário e time. O jogo marca os pontos perto do meio de cada minuto; o app guarda o valor no fim de cada minuto, tirado da reta entre dois pontos. O resultado só vale se a duração e o ouro final combinarem com as outras telas; senão a leitura é refeita com o gráfico junto, o que gasta mais uma do limite do dia.

O que fica guardado são números, rotas e ids de campeão. Não existe campo para apelido de jogador, nem no banco nem no pedido ao modelo.

**Retrospecto e arquivo.** `src/matches/stats.ts` calcula, sem IA, vitórias, KDA, ouro médio, sequência, MVP/SVP e o aproveitamento por campeão (a comparação de melhor e pior só entra com 3 partidas ou mais por campeão). A mesma partida não entra duas vezes: prints repetidos caem pela impressão digital do placar, e a partida vista pela lista (que traz a data) e pelo detalhe (que traz o resto) é reconhecida pelo placar e pelo ouro do jogador e vira uma linha só.

**Modelos e custo.** Cada etapa usa o modelo que se saiu melhor na medição com prints reais (iPad, uma partida de 5 prints e 6 prints de lista, em 31/12/2026, esforço `low`, preço de tabela da API):

| Etapa | Modelo padrão | Medido | Custo por chamada |
| --- | --- | --- | --- |
| Ler os números de uma partida (5 prints) | `claude-haiku-5-5` | 160 de 160 campos certos em 3 rodadas, com os prints fora de ordem; 32 a 39 s | US$ 0,005 |
| Dar nome aos 10 campeões do placar | `claude-sonnet-5-6` | 9 de 10 nomeados e 1 em branco, igual em 2 rodadas; 6 a 8 s | US$ 0,012 |
| Escrever a leitura | `openai/gpt-6.1-terra`, pela OpenRouter | formato certo e nenhum número fora dos dados em 12 de 12 (3 partidas reais, com e sem relato, em 01/01/2027); 5,1 a 5,3 mil tokens de entrada e 640 a 810 de saída; 7 a 10 s | US$ 0,009 a 0,011 |
| Escrever a leitura, de reserva | `claude-sonnet-5-6` | formato certo e nenhum número fora dos dados em 5 de 5; 16 a 25 s | US$ 0,052 a 0,059 pelo Claude Code, que soma cerca de 1.230 tokens dele a cada chamada |
| **Uma partida inteira** | | números dos prints (US$ 0,0020) e leitura, medidos em separado; campeões reconhecidos no aparelho | **cerca de US$ 0,012** |
| Refazer a leitura com o relato ou a resposta | o mesmo da leitura | medido com o relato de uma partida real | mais US$ 0,010 cada vez |
| Ler 3 prints da lista (15 partidas) | `claude-sonnet-5-6` | números iguais aos da medição anterior nas 30 linhas de dois trios de prints; campeão nomeado nas 50 linhas de 10 prints, igual em 2 rodadas, com 1 nome errado (marcado como palpite); 12 a 15 s | US$ 0,025 |

Com os campeões e o gráfico lidos no aparelho, a chamada de nomes some e a leitura fica menor: caiu de US$ 0,0032 para US$ 0,0020, medido pela OpenRouter em 01/01/2027.

A análise do formato anterior (três observações e duas ações) custava US$ 0,0036 a 0,0038 no mesmo modelo, medido no mesmo dia: a leitura custa perto de três vezes isso, porque o pedido leva a ficha de fatos e a resposta é maior. Pedidos idênticos repetidos em poucos minutos saíram por US$ 0,003 a 0,004, pelo cache do provedor; em uso real cada partida é um pedido diferente, então a conta usa o valor cheio.

**A leitura tem reserva.** Se a OpenRouter falhar, passar de 25 segundos, devolver um texto fora do formato ou uma leitura que não passa na conferência dos números, ou se faltar a chave dela, o `claude-sonnet-5-6` escreve no lugar, direto pela Anthropic. O motivo fica no log da função, e a coluna `analysis_model` diz quem escreveu cada leitura. Nas três partidas, a leitura da reserva cruzou mais fatos e fez perguntas mais ligadas ao campeão; a do Terra é correta e mais genérica. Na comparação anterior, com a análise curta, o Terra afirmou menos coisas sem base nos dados que o Sonnet, mas o texto é mais genérico (utilidade 3,5 contra 4,3, de 5).

O modelo menor lê números tão bem quanto os maiores, mas deixou quase todos os retratos sem nome; por isso os nomes vão separados. Os números foram conferidos campo a campo contra os prints; os nomes dos campeões não têm gabarito conferido, só a contagem de quantos vieram. A medição foi feita num layout só (iPad): em outro aparelho a leitura pode se sair diferente, e a revisão existe para isso.

Limite de 20 chamadas de cada tipo por usuário a cada 24 horas (tabela `match_calls`, escrita só pela função); o saldo aparece antes de ler e antes de analisar. Segredos da função, além do `ANTHROPIC_API_KEY` e do `META_URL` que ela divide com a `strategy`:

| Segredo | Obrigatório | Para quê |
| --- | --- | --- |
| `MATCHES_READ_MODEL` | não | Modelo que lê os números (padrão `claude-haiku-5-5`). |
| `MATCHES_NAMES_MODEL` | não | Modelo que dá nome aos retratos e lê a lista de histórico (padrão `claude-sonnet-5-6`). |
| `OPENROUTER_API_KEY` | para o Terra | Chave da OpenRouter. Sem ela, a análise sai pelo Sonnet. |
| `MATCHES_ANALYSIS_MODEL` | não | Modelo que escreve a análise (padrão `openai/gpt-6.1-terra`). Com `/` no nome vai pela OpenRouter; para voltar ao Sonnet, use `claude-sonnet-5-6`. |
| `MATCHES_DAILY_LIMIT` | não | Limite diário por usuário e por tipo de chamada (padrão 20). Se mudar, defina `VITE_MATCHES_DAILY_LIMIT` igual no build. |

Para publicar: aplicar `supabase/migrations/20261231120000_matches.sql` e `20270101120000_match_reading.sql` (as colunas da leitura), nessa ordem e antes da função, e `supabase functions deploy matches --no-verify-jwt` (a função confere o login no próprio código). O app publicado antes da leitura continua funcionando com a função nova: ele lê a coluna `analysis`. O app novo contra o banco antigo também abre, sem a leitura. Enquanto a função não estiver publicada, a aba abre e mostra o arquivo, e a importação avisa que a leitura ainda não está ligada. `tests/matches.test.ts` cobre a conferência, as contas e o arquivo; `tests/reading.test.ts`, a ficha de fatos, o formato da leitura e a conferência dos números; `e2e/partidas.e2e.ts` percorre a importação inteira com o servidor simulado.

## Contas e tela inicial

O app abre numa tela inicial pública (`src/landing/`) e só mostra o assistente para quem está logado. O login usa o Supabase Auth (e-mail e senha, ou Google).

A configuração fica no arquivo `.env` na raiz, já apontando para o projeto `wr-draft` (região `sa-east-1`):

```
VITE_SUPABASE_URL=https://<ref-do-projeto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A chave publicável é pública por natureza e pode ficar no repositório. A chave `service_role` e o segredo do OAuth do Google nunca entram aqui.

No painel do Supabase, em Authentication:

- **URL Configuration**: Site URL `https://tonycelestino.github.io/wr-draft/` e, em Redirect URLs, essa mesma URL e `http://localhost:5173/`.
- **Providers → Google**: ative e cole o Client ID e o Client Secret de um cliente OAuth "Web application" criado no Google Cloud, cujo "Authorized redirect URI" é `https://<ref-do-projeto>.supabase.co/auth/v1/callback`.

Sem essas variáveis o app ainda compila, mas as telas de conta avisam que o login não foi configurado.

O bloqueio é feito no navegador: os dados de campeões são arquivos públicos no GitHub Pages. A conta serve para identificar o usuário, não para esconder os dados.

Enquanto o Google não for ativado no painel, o botão "Continuar com Google" avisa isso em vez de redirecionar.

A tela inicial usa o motor do [scroll-craft](https://github.com/nateherkai/scroll-craft) (cópia sem edição em `src/landing/engine/`). O brief está em `scrollcraft/builds/landing/BRIEF.md`. O hero é uma pintura original em camadas (`src/landing/art/hero/`), gerada por IA e sem arte da Riot.

Por trás do conteúdo roda um mundo em WebGL (`src/landing/gl/`, three.js): a pintura em planos 3D, uma caixa hextec que acompanha a página e se abre quando a resposta chega, e um campo de partículas que se redesenha a cada seção. Ele é baixado depois da primeira pintura e fica fora do cache offline. Sem WebGL, com movimento reduzido ou em aparelho que não sustenta a taxa de quadros, a página usa a versão em camadas de CSS. Para comparar: `?gl=off` desliga o 3D.

### A caixa 3D

A caixa é um modelo de terceiro ("Hextech Crafting Box", licença Royalty Free da CGTrader). A licença permite usar o modelo dentro do app, mas não redistribuir os arquivos. Por isso:

- os originais (FBX, OBJ, texturas 4K) **nunca entram no repositório**;
- o que entra é `src/assets/relic-hi.bin` e `relic-lo.bin` (este para telas de toque): geometria quantizada e texturas reduzidas, num formato próprio e cifrado com AES-256-GCM. Quem lê é `src/landing/gl/relic.ts`;
- a chave fica fora do código. No deploy, vem do segredo `RELIC_KEY` do repositório; no computador, de `.env.local`, na linha `VITE_RELIC_KEY=<64 dígitos hexadecimais>`. Sem a chave o build funciona e a página roda sem a caixa.

Isso dificulta a extração do modelo, não a impede: a chave precisa chegar ao navegador para abrir o arquivo.

`src/assets/relic-still.webp` é uma imagem renderizada da caixa, usada na versão sem WebGL.

Para gerar os arquivos de novo (trocar a chave, mudar como as peças se afastam), com os originais em mãos e o Pillow instalado:

```bash
python3 scripts/relic/textures.py <pasta-dos-mapas-4k> /tmp/relic-tex
export VITE_RELIC_KEY=<chave>   # uma nova: openssl rand -hex 32
node scripts/relic/pack.mjs <caixa.fbx> /tmp/relic-tex/hi src/assets/relic-hi.bin
node scripts/relic/pack.mjs <caixa.fbx> /tmp/relic-tex/lo src/assets/relic-lo.bin
```

Ao trocar a chave, atualize também o segredo `RELIC_KEY` e o `.env.local`.

## Deploy e atualização automática

`.github/workflows/check.yml` roda em cada pull request para a `main`: instala com `npm ci`, roda `npm test` e `npm run build`. Faça o merge só com a verificação verde.

`.github/workflows/sync-deploy.yml` roda todo dia: sincroniza os dados, salva o snapshot no repositório, faz o build e publica no GitHub Pages. Para ativar, em **Settings → Pages**, escolha **Source: GitHub Actions**. O agendamento só roda na branch padrão.

Para a caixa 3D da tela inicial aparecer no site publicado, crie o segredo `RELIC_KEY` em **Settings → Secrets and variables → Actions** (veja "A caixa 3D" acima). Sem ele o deploy segue, com um aviso, e a página sai sem a caixa.

## Capacitor

O build usa caminhos relativos, então `dist/` serve direto como `webDir`. Para o app nativo receber dados novos sem republicar na loja, faça o build apontando para o site publicado:

```bash
VITE_DATA_BASE=https://<usuario>.github.io/wr-draft/data/ npm run build
```

## Aviso

Projeto de fã, sem vínculo com a Riot Games. As builds vêm de um site de terceiros; antes de publicar em loja, confira os termos de uso dele.
