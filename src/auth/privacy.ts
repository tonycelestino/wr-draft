// Excluir a conta e levar os dados: o que as duas telas precisam, sem depender da biblioteca de login.
import type { Account, AuthUser } from './profile';

/** A palavra que a pessoa digita para confirmar; a função `account` exige a mesma. */
export const CONFIRM = 'EXCLUIR';
export const confirmed = (typed: string) => typed.trim().toUpperCase() === CONFIRM;

/** As chaves deste aparelho que são da conta. A preferência de efeitos e a cópia do meta não são pessoais e ficam. */
export const deviceKeys = (uid: string) => [
  'wr-draft:account',
  `wr-draft:profile:${uid}`,
  `wr-draft:pool:${uid}`,
  `wr-draft:matches:${uid}`,
  `wr-draft:forecasts:${uid}`,
  `wr-draft:links:${uid}`,
  // Estas não são separadas por conta
  'wr-draft:strategies',
  'wr-draft:draft',
  'wr-draft:prefs',
];
export function forgetDevice(uid: string, storage: Pick<Storage, 'removeItem'> = localStorage) {
  for (const key of deviceKeys(uid)) {
    try {
      storage.removeItem(key);
    } catch {
      /* sem persistência */
    }
  }
}

/** O que vai no arquivo de "Baixar meus dados": tudo o que o servidor guarda da conta. */
const TABLES = [
  { table: 'lane_pools', as: 'favoritos', columns: 'lane, champions, updated_at', order: ['lane'] },
  { table: 'strategies', as: 'estrategias', columns: 'created_at, draft, content, model', order: ['created_at', 'id'] },
  { table: 'matches', as: 'partidas', columns: '*', order: ['created_at', 'id'] },
  { table: 'draft_forecasts', as: 'previsoes', columns: 'created_at, patch, rank, version, points, lane, pick, draft', order: ['created_at', 'id'] },
  { table: 'match_calls', as: 'usoDaIA', columns: 'created_at, kind, model, tokens_in, tokens_out', order: ['created_at', 'id'] },
] as const;
const PAGE = 1000;
/** A tabela não existe neste servidor (a migração ainda não foi aplicada). */
export const missingTable = (error: unknown) => ['PGRST205', '42P01'].includes((error as { code?: string } | null)?.code ?? '');

export type Page = (table: string, columns: string, order: readonly string[], from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>;

/** Lê as tabelas inteiras, de página em página. Falhou uma, falha tudo: arquivo pela metade não serve. */
export async function readAll(page: Page): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const { table, as, columns, order } of TABLES) {
    const rows: unknown[] = [];
    // Até vir uma página vazia: o servidor pode devolver menos linhas do que o pedido
    for (;;) {
      const { data, error } = await page(table, columns, order, rows.length, rows.length + PAGE - 1);
      // O servidor ainda não tem a tabela das previsões: não há nada dela para levar
      if (table === 'draft_forecasts' && missingTable(error)) break;
      if (error || !data) throw error ?? new Error(table);
      if (!data.length) break;
      rows.push(...data);
    }
    out[as] = rows;
  }
  return out;
}

export function buildExport(user: AuthUser & { created_at?: string }, account: Account, tables: Record<string, unknown[]>, now: Date) {
  return {
    geradoEm: now.toISOString(),
    conta: {
      id: user.id,
      email: user.email ?? account.email,
      criadaEm: user.created_at ?? null,
      entraCom: (user.app_metadata?.providers as string[] | undefined) ?? [],
      perfil: { nome: account.name, avatar: account.avatar ?? null, rotaPrincipal: account.lane ?? null, elo: account.rank ?? null },
      dadosDoLogin: user.user_metadata ?? {},
    },
    ...tables,
  };
}

/** No toque (celular e tablet) abre a folha de compartilhar; no resto, baixa o arquivo. */
export async function saveFile(file: File): Promise<void> {
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
