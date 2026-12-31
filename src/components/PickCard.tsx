import { champIcon } from '../data';
import type { Suggestion } from '../engine';
import type { Meta } from '../types';
import { ReasonIcon } from './Icons';

/** Cartão de sugestão. O primeiro da lista leva a moldura de latão e o rabisco. */
export function PickCard({ meta, pick, index, onOpen }: { meta: Meta; pick: Suggestion; index: number; onOpen: () => void }) {
  const best = index === 0;
  return (
    <button className={`pick ${best ? 'pick--best' : ''}`} onClick={onOpen}>
      {best && <span className="pick__tag" aria-hidden="true">melhor pick!</span>}
      <span className="pick__rank">{index + 1}</span>
      <img src={champIcon(meta, pick.champ)} alt="" loading="lazy" />
      <span className="pick__body">
        <span className="pick__name">
          <span>{pick.champ.name}</span>
          {pick.tier && <i className={`tier tier--${pick.tier.replace('+', 'p')}`}>{pick.tier}</i>}
        </span>
        <span className="pick__why">
          {pick.reasons.length
            ? pick.reasons.slice(0, 3).map((r, k) => <em key={k} className={r.kind}><ReasonIcon kind={r.kind} />{r.text}</em>)
            : <em className="meta">{pick.wr ? `${pick.wr.toFixed(1)}% de vitória` : 'Opção fora do meta'}</em>}
        </span>
      </span>
      <span className="pick__score">{Math.round(pick.score)}</span>
    </button>
  );
}
