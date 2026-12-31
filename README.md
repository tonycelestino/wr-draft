# WR Draft

Assistente de draft para Wild Rift: indica os melhores picks para a sua rota conforme aliados, inimigos e bans, e mostra build, runas, feitiços, ordem de habilidades, counters e sinergias de cada campeão. PWA instalável, funciona offline com os últimos dados baixados.

## Rodando

```bash
npm install
npm run dev      # desenvolvimento
npm run build    # gera dist/
npm run sync     # atualiza public/data (estatísticas, builds e ícones)
```

## De onde vêm os dados

| Dado | Fonte | Frequência |
| --- | --- | --- |
| Vitória, pick e ban por rota e elo | JSON oficial da Riot/Tencent (servidor CN, Diamante+ até Lendária) | diária |
| Nomes em pt-BR, tags e artes | Riot Data Dragon | a cada sync |
| Builds, runas, feitiços, ordem de skills, counters, sinergias | Páginas de guia do WildRiftFire (scraping) | a cada sync |

`scripts/sync.mjs` junta tudo em `public/data/meta.json` e baixa os ícones para `public/data/img`. Se o guia de um campeão falhar, o dado anterior dele é mantido; se mais de 30% falharem (mudança de layout do site), o sync aborta sem sobrescrever nada. O parser do HTML fica isolado em `scripts/parse-guide.mjs`.

O tier (S+ a C) é calculado no app a partir das estatísticas oficiais, por rota e elo.

## Identidade visual

Estilo de cinema pintado, inspirado em Arcane: fundo de fuligem, molduras de latão, azul Hextec para aliados e magenta Cintila para inimigos. As cores, as fontes (Antonio nos títulos, Inter no texto, Permanent Marker no rabisco "melhor pick!") e as formas ficam nas variáveis no topo de `src/styles.css`. As pinceladas e o granulado estão em `src/assets`; o símbolo e os ícones do PWA, em `public/icons`.

A arte do duelo na aba Início (`src/assets/duelo.webp`) e as ilustrações das fichas são da Riot Games, tiradas do Data Dragon. Campeões com skin de Arcane usam essa ilustração na ficha (lista em `src/data.ts`).

## Como a recomendação funciona

`src/engine.ts` pontua cada campeão jogável na rota escolhida somando: força no meta, matchups contra os inimigos escolhidos (peso maior na mesma rota), sinergia com aliados e equilíbrio da composição (dano físico/mágico e linha de frente). Cada sugestão mostra os motivos.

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

Por trás do conteúdo roda um mundo em WebGL (`src/landing/gl/`, three.js): a pintura em planos 3D, um cristal que acompanha a página e um campo de partículas que se redesenha a cada seção. Ele é baixado depois da primeira pintura e fica fora do cache offline. Sem WebGL, com movimento reduzido ou em aparelho que não sustenta a taxa de quadros, a página usa a versão em camadas de CSS. Para comparar: `?gl=off` desliga o 3D.

## Deploy e atualização automática

`.github/workflows/sync-deploy.yml` roda todo dia: sincroniza os dados, salva o snapshot no repositório, faz o build e publica no GitHub Pages. Para ativar, em **Settings → Pages**, escolha **Source: GitHub Actions**. O agendamento só roda na branch padrão.

## Capacitor

O build usa caminhos relativos, então `dist/` serve direto como `webDir`. Para o app nativo receber dados novos sem republicar na loja, faça o build apontando para o site publicado:

```bash
VITE_DATA_BASE=https://<usuario>.github.io/wr-draft/data/ npm run build
```

## Aviso

Projeto de fã, sem vínculo com a Riot Games. As builds vêm de um site de terceiros; antes de publicar em loja, confira os termos de uso dele.
