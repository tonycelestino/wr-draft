import { describe, expect, it } from 'vitest';
import { WR_STRONG, WR_WEAK, wrTone } from '../src/data';
import { quotaFrom, quotaText } from '../src/quota';
import { dayNumber, nearest, trendLayout } from '../src/trend';

describe('faixas de cor da taxa de vitória', () => {
  it('forte a partir de 52%, fraca abaixo de 49%, neutra no meio', () => {
    expect(wrTone(WR_STRONG)).toBe('up');
    expect(wrTone(53.4)).toBe('up');
    expect(wrTone(51.94)).toBe('');
    expect(wrTone(WR_WEAK)).toBe('');
    expect(wrTone(48.94)).toBe('down');
  });

  it('a cor segue o número mostrado, com uma casa', () => {
    // 51,96 aparece como 52,0% e 48,96 como 49,0%
    expect(wrTone(51.96)).toBe('up');
    expect(wrTone(48.96)).toBe('');
  });
});

describe('gráfico de tendência', () => {
  const day = (d: number, value: number) => ({ date: `2026-12-${String(d).padStart(2, '0')}`, value });

  it('dias seguidos viram uma linha só, sem dia faltando', () => {
    const t = trendLayout([day(1, 50), day(2, 51), day(3, 52)], 100, 50, 0);
    expect(t.lines).toHaveLength(1);
    expect(t.missing).toBe(0);
    expect(t.dots.map((d) => d.x)).toEqual([0, 50, 100]);
    // quem vale mais fica mais alto (y menor)
    expect(t.dots[2].y).toBeLessThan(t.dots[0].y);
  });

  it('um dia ausente abre um vão: a linha não o atravessa e o eixo guarda o lugar dele', () => {
    const t = trendLayout([day(1, 50), day(2, 51), day(4, 52), day(5, 53)], 100, 50, 0);
    expect(t.lines).toHaveLength(2);
    expect(t.missing).toBe(1);
    expect(t.runs.map((r) => r.map((d) => d.date.slice(8)))).toEqual([['01', '02'], ['04', '05']]);
    // dia 4 fica a 3/4 do caminho, não a 2/3: a posição é a do calendário
    expect(t.dots[2].x).toBe(75);
    // nenhum caminho liga o dia 2 (x=25) ao dia 4 (x=75)
    expect(t.lines.some((d) => d.includes('25.0') && d.includes('75.0'))).toBe(false);
  });

  it('um dia isolado entre dois vãos é só um ponto', () => {
    const t = trendLayout([day(1, 50), day(3, 51), day(5, 52)], 100, 50, 0);
    expect(t.lines).toHaveLength(0);
    expect(t.runs).toHaveLength(3);
    expect(t.missing).toBe(2);
  });

  it('atravessa a virada do mês e do ano sem contar dia a mais', () => {
    expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1);
    const t = trendLayout([{ date: '2026-12-31', value: 50 }, { date: '2027-01-01', value: 51 }], 100, 50, 0);
    expect(t.lines).toHaveLength(1);
    expect(t.missing).toBe(0);
  });

  it('aceita pontos fora de ordem, valores iguais e lista vazia', () => {
    const t = trendLayout([day(3, 50), day(1, 50), day(2, 50)], 100, 50, 0);
    expect(t.dots.map((d) => d.date.slice(8))).toEqual(['01', '02', '03']);
    expect(t.dots.every((d) => d.y === 25)).toBe(true);
    expect(trendLayout([], 100, 50).dots).toEqual([]);
    expect(trendLayout([day(1, 50)], 100, 50).dots[0].x).toBe(50);
  });

  it('o toque escolhe o dia mais perto', () => {
    const { dots } = trendLayout([day(1, 50), day(2, 51), day(5, 52)], 100, 50, 0);
    expect(nearest(dots, 0)).toBe(0);
    expect(nearest(dots, 30)).toBe(1);
    expect(nearest(dots, 70)).toBe(2);
  });
});

describe('saldo de estratégias', () => {
  const now = Date.parse('2026-12-31T18:00:00Z');
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

  it('só conta o que foi gerado nas últimas 24 horas', () => {
    const q = quotaFrom([ago(30), ago(23), ago(2)], now, 30);
    expect(q.used).toBe(2);
    expect(q.left).toBe(28);
    expect(quotaText(q)).toBe('Restam 28 de 30 estratégias hoje.');
  });

  it('a próxima vaga abre 24 horas depois da geração mais antiga da janela', () => {
    const q = quotaFrom([ago(2), ago(23)], now, 2);
    expect(q.left).toBe(0);
    expect(q.nextAt?.toISOString()).toBe(new Date(now + 3_600_000).toISOString());
    expect(quotaText(q)).toMatch(/^Você usou as 2 estratégias das últimas 24 horas\. A próxima libera às \d{2}:\d{2}\.$/);
  });

  it('nada gerado: saldo cheio, sem hora de volta; nunca fica negativo', () => {
    expect(quotaFrom([], now, 30)).toMatchObject({ used: 0, left: 30, nextAt: null });
    expect(quotaFrom([ago(1), ago(2), ago(3)], now, 2).left).toBe(0);
    expect(quotaText(quotaFrom([ago(1)], now, 2))).toBe('Resta 1 de 2 estratégias hoje.');
  });

  it('ignora data inválida ou no futuro', () => {
    expect(quotaFrom(['não é data', new Date(now + 60_000).toISOString(), ago(1)], now, 30).used).toBe(1);
  });
});
