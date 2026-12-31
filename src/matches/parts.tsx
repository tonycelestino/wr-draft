import { champIcon, fmtDate } from '../data';
import type { Meta } from '../types';
import type { Match } from './stats';

export const RESULT_PT = { win: 'Vitória', loss: 'Derrota', remake: 'Refeita' } as const;
export const num = (n: number) => n.toLocaleString('pt-BR');
export const dec = (n: number, digits = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** "28 de dez. · 21:14" para partida com data do jogo; sem ela, o dia em que foi importada. */
export function when(m: Match): string {
  if (m.playedAt) return `${fmtDate(m.playedAt.slice(0, 10))} · ${m.playedAt.slice(11, 16)}`;
  return `importada em ${fmtDate(m.createdAt)}`;
}

export function Face({ meta, id, size = 48 }: { meta: Meta; id: string | null; size?: number }) {
  const champ = id ? meta.champions[id] : null;
  return champ ? (
    <img className="mt-face" src={champIcon(meta, champ)} alt="" width={size} height={size} loading="lazy" />
  ) : (
    <span className="mt-face mt-face--none" style={{ width: size, height: size }} aria-hidden="true">?</span>
  );
}
