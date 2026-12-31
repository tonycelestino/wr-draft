import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyDeltas, loadPrevious, previousDate, saveSnapshot, toSnapshot } from '../scripts/history.mjs';

const champs = () => ({
  Garen: { id: 'Garen', stats: { top: { diamond: { wr: 51.26, pr: 9.75, br: 37, pos: 1 }, master: { wr: 50.9, pr: 9.1, br: 36.2 } } } },
  Zoe: { id: 'Zoe', stats: { mid: { diamond: { wr: 49.5, pr: 1.2, br: 0.3, pos: 30 } } } },
});

describe('histórico diário', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('o snapshot guarda vitória, pick, ban e a posição oficial quando existe', () => {
    const snap = toSnapshot('2026-12-30', champs(), { all: { top: { Garen: [51, 9, 30, 2] } } });
    expect(snap.ranks.diamond.top.Garen).toEqual([51.26, 9.75, 37, 1]);
    expect(snap.ranks.master.top.Garen).toEqual([50.9, 9.1, 36.2]);
    expect(snap.ranks.all.top.Garen).toEqual([51, 9, 30, 2]);
  });

  it('compara com o dia guardado mais recente, nunca com o próprio dia nem com um dia distante', () => {
    expect(previousDate(['2026-12-28', '2026-12-29', '2026-12-30'], '2026-12-30')).toBe('2026-12-29');
    expect(previousDate(['2026-12-30'], '2026-12-30')).toBeNull();
    expect(previousDate(['2026-12-20'], '2026-12-30')).toBeNull();
    expect(previousDate(['2026-12-23'], '2026-12-30')).toBe('2026-12-23');
  });

  it('grava a variação em pontos percentuais e pula quem não tinha número no dia anterior', () => {
    const today = champs();
    const before = { date: '2026-12-29', ranks: { diamond: { top: { Garen: [51.0, 10.05, 37] } } } };
    expect(applyDeltas(today, before)).toBe(1);
    expect(today.Garen.stats.top.diamond).toMatchObject({ d: [0.26, -0.3, 0] });
    expect(today.Garen.stats.top.master).not.toHaveProperty('d');
    expect(today.Zoe.stats.mid.diamond).not.toHaveProperty('d');
  });

  it('rodar duas vezes no mesmo dia não duplica nada, e a janela descarta os dias mais antigos', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'wr-history-'));
    for (const date of ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-29']) await saveSnapshot(dir, toSnapshot(date, champs()), 2);
    expect((await readdir(dir)).sort()).toEqual(['2026-12-28.json', '2026-12-29.json', 'index.json']);
    expect(JSON.parse(await readFile(path.join(dir, 'index.json'), 'utf8'))).toEqual({ dates: ['2026-12-28', '2026-12-29'] });
    expect((await loadPrevious(dir, '2026-12-29'))?.date).toBe('2026-12-28');
    expect(await loadPrevious(dir, '2026-12-28')).toBeNull();
  });
});

describe('dados publicados', () => {
  const read = async (file: string) => JSON.parse(await readFile(new URL(`../public/data/${file}`, import.meta.url), 'utf8'));

  it('o índice do histórico aponta para arquivos que existem e inclui o dia das estatísticas', async () => {
    const [meta, index] = await Promise.all([read('meta.json'), read('history/index.json')]);
    expect(index.dates).toContain(meta.statsDate);
    for (const date of index.dates) expect((await read(`history/${date}.json`)).date).toBe(date);
    if (meta.deltaFrom) expect(index.dates).toContain(meta.deltaFrom);
  });
});
