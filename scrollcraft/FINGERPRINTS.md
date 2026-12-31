# Fingerprints

Every site you build with **scroll-craft** gets one row here, appended after it
ships. The registry exists so your next build can prove it is a different page
rather than a re-skin of one you already made.

This file is **yours**. It starts empty on purpose: the gate is about not
repeating *yourself*, so it has nothing to say until you have built something.

The rules and the gate live in the skill's
`references/uniqueness.md`. Short version:

**A new build must differ from EVERY row below on at least 4 of the 6
dimensions.** Four against each row individually, not four on average across the
table. If a planned build fails, change the plan. Never edit a row to make room
for it.

The six dimensions are: **grammar**, **nav treatment**, **hero device**,
**act-sequence shape**, **close pattern**, **signature move**.

Dimension 6 is free, because a signature move is unique by definition. So the
gate really asks for three more out of the remaining five, and a build that
changes only grammar and world will fail it.

---

## The registry

| Build | Grammar | Nav treatment | Hero device | Act-sequence shape | Close pattern | Signature move | World | Port |
|---|---|---|---|---|---|---|---|---|
| WR Draft landing (`src/landing/`) | Filmic one-shot | Barra fixa mínima: marca à esquerda, um único link "Entrar" | Pintura em camadas fixada: céu, cidades com a ponte, primeiro plano, névoa, centelha e brasas; avanço de câmera com troca de foco | pin longo, flow, pin de pico (3.6), pan, flow com contagem, pin curto de fecho; cerca de 11 alturas de tela | As duas pinceladas do logo entram pelos lados e se cruzam no W dentro do hexágono; CTA aparece depois | O relógio do draft: a rolagem roda um draft real com o motor de recomendação e os dados do dia, trocando o melhor pick a cada inimigo que trava | Fuligem, latão, hextec azul e cintila magenta; pincelada SVG; Antonio + Inter | React/Vite, montado em `src/landing/Landing.tsx` |
| WR Draft landing, v2 "A Centelha" (`src/landing/` + `src/landing/gl/`) | Filmic one-shot sobre um mundo WebGL fixo | A mesma barra mínima; granulado e vinheta de película por cima de tudo; barras de cinema abrem uma vez na chegada | A pintura em três planos 3D com um cristal hextec no lugar da centelha; a câmera atravessa o cristal para trocar de mundo | pin 2.2, pin 3.2 de três passos, pin de pico 3.6, pan 2.8, flow com contagem, pin de fecho 1.8; cerca de 14,5 alturas de tela | As partículas montam o hexágono e o W enquanto a cidade volta desfocada ao fundo | Um único campo de partículas que se redesenha a cada ato (brasas, mapa das rotas, dez espaços do draft, anéis de ouro, estrelas, fitas, logo) e reage ao draft de verdade: pulso magenta a cada inimigo, ouro na resposta | O mesmo mundo, mais molduras de fio duplo com cantos chanfrados e gemas, mostradores com marcações, palavra gigante em contorno | three.js carregado sob demanda; plano B em CSS |
| WR Draft landing, v3 "A Caixa" (`src/landing/` + `src/landing/gl/`) | Filmic one-shot sobre um mundo WebGL fixo | A mesma barra mínima, película e barras de cinema | A pintura em três planos 3D com uma caixa hextec de metal (modelo licenciado, PBR) flutuando sobre a ponte; ela vira a gema para a câmera e a câmera entra na gema para trocar de mundo | Igual à v2: pin 2.2, pin 3.2 de três passos, pin de pico 3.6, pan 2.8, flow com contagem, pin de fecho 1.8 | As partículas montam o hexágono e o W enquanto a cidade volta desfocada ao fundo | A caixa acompanha a página e se desmonta: dá uma volta e a armadura se afasta do cubo quando a resposta chega, e de novo no último pick da demonstração | O mesmo mundo da v2 | three.js sob demanda; modelo em arquivo próprio e cifrado, com a chave só no build; plano B em CSS com imagem renderizada da caixa |
| WR Draft landing, v3.1 "Cinco passos" (revisão da v3, mesmos arquivos) | Igual à v3 | Igual à v3 | Igual à v3 | Só o segundo ato muda: pin 4.8 de cinco passos (Rota, Picks, Escolha, Estratégia, Victory); o resto igual à v3 | Igual à v3 | A caixa muda de papel a cada passo: farol acima do mapa, centro do draft, aberta em ouro na escolha, peça na base da prancheta tática, miolo de um emblema alado no Victory | O mesmo mundo, com duas formas novas de partículas: a prancheta tática e o emblema de asas | Igual à v3 |

*(first build: nothing to clear. From the second onwards, this table is the constraint.)*

---

## What is taken

Add a bullet here whenever a build claims something a later build should avoid
reusing: a grammar, a nav treatment, a close pattern, a signature move, an
act-count-and-length band. The shared columns are what the next build inherits
as a constraint, so writing them down is the whole point.

- Grammar: Filmic one-shot (WR Draft landing).
- Nav: fixed minimal bar with a single text link.
- Hero: pinned layered city scene with a dolly-in and a rack focus between planes.
- Close: logo strokes crossing into the mark before the call to action.
- Signature: a live product engine driven by scroll (the draft clock).
- Band: six acts, about eleven viewport heights, peak pin of 3.6.

---

## Appending a row

After shipping, add one line to the table and one bullet to **What is taken** if
the build claimed something new. Fill every column. Say what the build shares
with existing rows.

Rows are append-only. A build that has been superseded stays in the table,
because the space it occupies is still occupied.

---

## Worked example

The skill's author kept a registry of twelve builds across eight page grammars.
If you want to see what a filled-in table looks like, and which shapes tend to
collide, read `EXAMPLES.md` in the scroll-craft repository. Treat it as
illustration only: those rows are somebody else's builds and they do **not**
constrain yours.
