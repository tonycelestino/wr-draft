import { describe, expect, it } from 'vitest';
import { buildExport, confirmed, deviceKeys, forgetDevice, readAll, type Page } from '../src/auth/privacy';

describe('confirmação da exclusão', () => {
  it('só a palavra inteira vale, em qualquer caixa', () => {
    expect([' excluir ', 'EXCLUIR'].every(confirmed)).toBe(true);
    expect(['', 'EXCLUI', 'sim', 'EXCLUIR CONTA'].some(confirmed)).toBe(false);
  });
});

describe('dados no aparelho', () => {
  it('apaga o que é da conta e deixa o de outra conta e o que não é pessoal', () => {
    const left = new Set(['wr-draft:account', 'wr-draft:pool:u1', 'wr-draft:pool:u2', 'wr-draft:matches:u1', 'wr-draft:links:u1', 'wr-draft:strategies', 'wr-draft:draft', 'wr-draft:fx', 'wr-draft:meta']);
    forgetDevice('u1', { removeItem: (k) => void left.delete(k) });
    expect([...left]).toEqual(['wr-draft:pool:u2', 'wr-draft:fx', 'wr-draft:meta']);
    expect(deviceKeys('u1')).toContain('wr-draft:profile:u1');
  });
});

describe('baixar meus dados', () => {
  const rows = { lane_pools: 1, strategies: 3, matches: 0, draft_forecasts: 1, match_calls: 2 } as Record<string, number>;
  // O servidor devolve menos do que o pedido (teto próprio): a leitura precisa continuar
  const page: Page = async (table, _c, _o, from) => ({ data: Array.from({ length: rows[table] }, (_, i) => i).slice(from, from + 2), error: null });

  it('lê todas as páginas de todas as tabelas', async () => {
    const all = await readAll(page);
    expect(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.length]))).toEqual({ favoritos: 1, estrategias: 3, partidas: 0, previsoes: 1, usoDaIA: 2 });
  });
  it('servidor ainda sem a tabela das previsões não derruba o arquivo', async () => {
    const all = await readAll(async (table, ...rest) => (table === 'draft_forecasts' ? { data: null, error: { code: 'PGRST205' } } : page(table, ...rest)));
    expect(all.previsoes).toEqual([]);
  });
  it('uma tabela que falha derruba o arquivo inteiro', async () => {
    await expect(readAll(async (table, ...rest) => (table === 'matches' ? { data: null, error: new Error('rede') } : page(table, ...rest)))).rejects.toThrow('rede');
  });
  it('junta a conta, o perfil escolhido e as tabelas', () => {
    const file = buildExport(
      { id: 'u1', email: 'ana@example.com', created_at: '2026-01-02T00:00:00Z', app_metadata: { providers: ['google'] }, user_metadata: { name: 'Ana Souza' } },
      { id: 'u1', email: 'ana@example.com', name: 'Ana Lima', lane: 'mid' },
      { favoritos: [] },
      new Date('2026-12-31T12:00:00Z'),
    );
    expect(file).toMatchObject({
      geradoEm: '2026-12-31T12:00:00.000Z',
      conta: { email: 'ana@example.com', entraCom: ['google'], perfil: { nome: 'Ana Lima', rotaPrincipal: 'mid', elo: null }, dadosDoLogin: { name: 'Ana Souza' } },
      favoritos: [],
    });
  });
});
