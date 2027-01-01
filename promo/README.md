# Vídeo promocional do WR Draft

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

## Avisos

WR Draft é um projeto de fã, sem fins comerciais, e não é endossado pela Riot Games.
As artes dos campeões são da Riot Games; o cartão final do vídeo traz esse aviso.
