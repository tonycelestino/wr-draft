import { champIcon } from '../data';
import type { Suggestion } from '../engine';
import type { Meta } from '../types';
import { ReasonIcon } from './Icons';

/** Nome e tier, como aparecem em qualquer cartão de campeão. */
export function PickName({ pick }: { pick: Suggestion }) {
  return (
    <span className="pick__name">
      <span>{pick.champ.name}</span>
      {pick.tier && <i className={`tier tier--${pick.tier.replace('+', 'p')}`}>{pick.tier}</i>}
    </span>
  );
}

/** Os motivos da sugestão; sem motivos, a taxa de vitória. */
export function PickWhy({ pick }: { pick: Suggestion }) {
  return (
    <span className="pick__why">
      {pick.reasons.length
        ? pick.reasons.slice(0, 3).map((r, k) => <em key={k} className={r.kind}><ReasonIcon kind={r.kind} />{r.text}</em>)
        : <em className="meta">{pick.wr ? `${pick.wr.toFixed(1)}% de vitória` : 'Opção fora do meta'}</em>}
    </span>
  );
}

interface Props {
  meta: Meta;
  pick: Suggestion;
  index: number;
  /** Leva a moldura de latão e o rabisco. Por padrão, o primeiro da lista. */
  best?: boolean;
  onOpen: () => void;
}

/** Cartão de sugestão. */
export function PickCard({ meta, pick, index, best = index === 0, onOpen }: Props) {
  return (
    <button className={`pick ${best ? 'pick--best' : ''}`} onClick={onOpen}>
      {best && <span className="pick__tag" aria-hidden="true">melhor pick!</span>}
      <span className="pick__rank">{index + 1}</span>
      <img src={champIcon(meta, pick.champ)} alt="" loading="lazy" />
      <span className="pick__body">
        <PickName pick={pick} />
        <PickWhy pick={pick} />
      </span>
      <span className="pick__score">{Math.round(pick.score)}</span>
    </button>
  );
}
