# Material promocional do WR Draft

Um vídeo de 54 segundos feito inteiro em código: uma página (`index.html`) desenha qualquer instante
com `seek(t)`, um Chromium sem janela avança quadro a quadro e o ffmpeg monta o MP4.
Nada aqui entra no build do app.

```
npx vite promo                       # abre o tocador em http://localhost:4321 (arraste a barra para conferir)
node promo/tools/mix.mjs             # trilha + efeitos -> promo/out/audio.m4a
node promo/tools/render.mjs          # 1920×1080, 60 fps -> promo/out/video.mp4 (uns 25 minutos, ~550 MB)
node promo/tools/mix.mjs --mux       # comprime e junta o áudio em promo/out/wr-draft-promo-16x9.mp4 (~95 MB)
```

O mesmo roteiro sai em pé, para o Instagram (1080×1920), com `--v 9x16`:

```
node promo/tools/render.mjs --v 9x16       # -> promo/out/video-9x16.mp4
node promo/tools/mix.mjs --mux --v 9x16    # -> promo/out/wr-draft-promo-9x16.mp4 (o áudio é o mesmo)
```

No tocador, os links 16:9 e 9:16 trocam o formato (`?v=9x16`).

Para conferir sem renderizar tudo: `node promo/tools/render.mjs --at 8.4,12.3,30.9` salva esses instantes
em `promo/out/stills`; `--from 20 --to 24` renderiza só um trecho.

## Como está organizado

| Onde | O quê |
| --- | --- |
| `src/scenes.js` | O roteiro: uma função por cena, com os tempos. A trilha está a 120 BPM, então os cortes caem em múltiplos de 0,5 s. Cada cena tem duas composições, escolhidas com `pv(deitado, em pé)`; em pé, o que importa fica entre 250 e 1500 px de altura, fora da interface do Instagram. |
| `src/gl.js` | A pintura em WebGL: as artes em camadas (fundo, pinceladas, letreiro, personagem) com paralaxe, foco e revelação a pincel; por cima, as transições de tinta. |
| `src/stage.js` | Peças de palco: tela do app com câmera 3D, bloco de título, recado à mão, logo. |
| `src/cues.js` | Os efeitos sonoros e os instantes em que tocam. |
| `art/` | As artes dos nove campeões das skins de Arcane: cor (2×), recorte do personagem e fundo sem o personagem. |
| `shots/` | Capturas das telas reais do app, com dados de demonstração, e a posição dos elementos (`shots.json`). |
| `audio/` | Trilha e efeitos, gerados no ElevenLabs. |

## Refazer o material

- **Telas**: `npm run build && npx vite preview --port 4173` e, em outro terminal, `node promo/tools/capture.mjs`.
  O draft encenado fica em `tools/draft.mjs` e a partida de demonstração em `tools/match.mjs` (números inventados).
  O plano de jogo (`tools/plan.mjs`) e a leitura da partida são respostas reais dos modelos, com os prompts do app.
- **Artes**: `tools/art.mjs` baixa as artes, recorta o personagem com `@imgly/background-removal-node`
  (instale fora do projeto e aponte `IMGLY` para o `dist/index.cjs` dele) e preenche o fundo.

## Imagens para o Instagram

Uma série de posts em 9:16 (1080×1920) feita com o mesmo palco do vídeo, parado.

```bash
node promo/tools/posts.mjs               # todas as imagens, em promo/out/posts
node promo/tools/posts.mjs --only 12,14  # só os posts cujo id começa com 12 ou 14
npx vite promo                           # e abra /posts.html para navegar (as setas trocam de quadro)
```

Saem duas versões de cada quadro: `stories/` (9:16 inteiro, para Stories e Reels) e `feed/` (o recorte 4:5
do meio, para o feed), mais `legendas.md` com a legenda de cada post. O que importa em cada imagem fica
entre 300 e 1620 px de altura, que é o que sobra do corte do feed e da interface dos Stories.

- **Textos**: tudo em `posts/content.js`, um post por entrada (título, quadros e legenda). Mude ali e rode de novo.
- **Modelos**: `src/posts.js` (capa, dica, função do app, celulares, ranking, raio-X e marca) e `src/posts.css`.
- **Números do meta**: `node promo/tools/posts-data.mjs` relê `public/data/meta.json` com as contas do app
  e grava `posts/data.json`. Rode quando o patch mudar e renderize de novo os posts 14 a 18.
- **Artes dos campeões extras**: ficam em `posts/art`, fora do git. Para refazer do zero:
  `IMGLY=.../dist/index.cjs node promo/tools/art.mjs --out promo/posts/art KSante Shen Mordekaiser Skarner
  RekSai Sylas Hwei Orianna Syndra Smolder Ezreal Sivir Thresh Lulu Braum KogMaw Nasus MasterYi Yasuo Lux`.
  Se um post pedir um campeão sem arte, a página avisa qual falta. As miniaturas do raio-X são baixadas
  do Data Dragon por `tools/posts.mjs` quando faltam.

## Reel de dicas, com narração

"5 erros de draft que custam a partida": 39 segundos em 9:16, com a capa, os cinco erros e a marca
animados no tempo da narração. É outra página do mesmo palco (`reel.html`).

```bash
node promo/tools/reel-mix.mjs                   # narração + trilha + efeitos -> promo/out/reel-erros.m4a
node promo/tools/render.mjs --page reel.html    # 1080×1920, 60 fps -> promo/out/reel-erros-video.mp4
node promo/tools/reel-mix.mjs --mux             # junta tudo em promo/out/wr-draft-reel-5-erros.mp4 e grava a legenda (.txt)
npx vite promo                                  # e abra /reel.html para conferir com som (rode o reel-mix antes)
```

- **Roteiro e tempos**: tudo em `reel/erros.js`: os textos, os cortes, os trechos da narração, a curva de
  volume da trilha, os efeitos e a legenda. A página (`src/reel.js`) e a mixagem leem dali.
- **Narração**: `audio/voz-erros.mp3`, um take só, gerado no ElevenLabs (modelo v4, voz clonada do autor).
  O arquivo é cortado nos silêncios entre os itens e cada trecho entra logo depois de um corte. Se a narração
  for regravada, meça os silêncios (`ffmpeg -i voz.mp3 -af silencedetect=noise=-38dB:d=0.25 -f null -`)
  e atualize `SPEECH` e os instantes `title` e `line` de cada erro.
- **Trilha**: a música do vídeo a partir do segundo 16. Ela tem um acento a cada 4 s, que cai nos cortes
  4, 16 e 32; os outros cortes caem na batida. Enquanto há voz, a trilha fica baixa e ainda cede um pouco
  (sidechain). `node promo/tools/reel-mix.mjs --stems` grava a voz e a base separadas, para medir uma contra a outra.
- **Artes**: usa Jinx e Vi do vídeo e Yasuo, Master Yi, Syndra, Braum e Ezreal de `posts/art` (veja acima como refazer).

## Avisos

WR Draft é um projeto de fã, sem fins comerciais, e não é endossado pela Riot Games.
As artes dos campeões são da Riot Games; o cartão final do vídeo e o do Reel trazem esse aviso.
