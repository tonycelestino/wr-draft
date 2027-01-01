-- A leitura rica de uma partida: o que a IA escreveu, frase por frase, e o relato do jogador que entrou nela.
-- A coluna `analysis` continua recebendo o mesmo conteúdo em texto, para o app que ainda não conhece a leitura nova.
alter table public.matches
  add column reading jsonb check (reading is null or pg_column_size(reading) < 12000),
  add column report text check (report is null or char_length(report) <= 1200);

comment on column public.matches.reading is 'Leitura da partida escrita pela IA (título, frases com origem e evidência, crítica do build, pergunta, plano). Só a função matches escreve.';
comment on column public.matches.report is 'O que o jogador contou sobre a partida, usado na leitura. Só a função matches escreve, a partir do pedido do próprio jogador.';

-- Nenhuma permissão nova: quem está logado já lê as próprias linhas (select da tabela inteira) e continua sem poder escrever
-- nestas colunas, como em `analysis`. Só a função, com a chave de serviço, grava as duas.
