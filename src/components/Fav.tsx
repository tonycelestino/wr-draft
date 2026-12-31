import type { ReactNode } from 'react';
import { laneLabel } from '../data';
import { Icon } from '../icons/Icon';
import { favLanes } from '../pool/favorites';
import type { Pool } from '../types';

// A faísca da marca, no centro da fita (mesmo desenho de src/icons/library.ts, na grade de 12 × 15).
const SPARK = 'M6 2.2 6.8 4.6 9.2 5.4 6.8 6.2 6 8.6 5.2 6.2 2.8 5.4 5.2 4.6Z';

/** A fita de favorito: a silhueta do ícone "Favorito", pendurada no canto do retrato. */
export const FavMark = () => (
  <svg className="favmark" viewBox="0 0 12 15" role="img" aria-label="Seu favorito">
    <path d="M0 0h12v15l-6-4.2-6 4.2Z" />
    <path className="favmark__spark" d={SPARK} />
  </svg>
);

/**
 * Retrato de campeão que pode levar a fita. Sem `fav` devolve o retrato como veio,
 * para que nada mude no desenho de quem não é favorito.
 */
export function FavBox({ fav, children }: { fav: boolean; children: ReactNode }) {
  if (!fav) return <>{children}</>;
  return (
    <i className="favbox">
      {children}
      <FavMark />
    </i>
  );
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0]);

/** Na ficha: diz que o campeão é favorito e em que rotas. Não aparece para quem não é. */
export function FavNote({ pool, id }: { pool: Pool; id: string }) {
  const lanes = favLanes(pool, id);
  if (!lanes.length) return null;
  return (
    <div className="favnote">
      <Icon name="favorito" size={16} weight={2} accent="var(--gold-hi)" />
      Seu favorito em {list(lanes.map(laneLabel))}
    </div>
  );
}
