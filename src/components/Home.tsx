import { useMemo } from 'react';
import { champIcon, fmtDate, LANES } from '../data';
import { recommend } from '../engine';
import type { Lane, Meta, Rank } from '../types';
import { LaneIcon } from './Icons';

interface Props {
  meta: Meta;
  rank: Rank;
  lane: Lane;
  onLane: (lane: Lane) => void;
  onStart: () => void;
  onOpen: (id: string, lane: Lane) => void;
}

export function Home({ meta, rank, lane, onLane, onStart, onOpen }: Props) {
  const best = useMemo(
    () => recommend(meta, rank, { lane, allies: [null, null, null, null], enemies: [null, null, null, null, null], bans: [] }).slice(0, 3),
    [meta, rank, lane],
  );
  return (
    <div className="home">
      <section className="home__hero">
        <p className="eyebrow">Patch {meta.patch ?? '?'} · estatísticas de {fmtDate(meta.statsDate)}</p>
        <h1>Escolha sua rota</h1>
        <div className="lanes" role="radiogroup" aria-label="Sua rota">
          {LANES.map((l) => (
            <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => onLane(l.id)}>
              <LaneIcon lane={l.id} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
        <button className="btn btn--wide" onClick={onStart}><span>Começar draft</span></button>
      </section>

      <section className="block home__best">
        <div className="block__head">
          <h2>Melhores picks</h2>
        </div>
        <span className="scribble" aria-hidden="true">melhor pick!</span>
        <ol className="picks">
          {best.map((s, i) => (
            <li key={s.champ.id}>
              <button className={`pick ${i === 0 ? 'pick--best' : ''}`} onClick={() => onOpen(s.champ.id, lane)}>
                <span className="pick__rank">{i + 1}</span>
                <img src={champIcon(meta, s.champ)} alt="" loading="lazy" />
                <span className="pick__body">
                  <span className="pick__name">
                    {s.champ.name}
                    {s.tier && <i className={`tier tier--${s.tier.replace('+', 'p')}`}>{s.tier}</i>}
                  </span>
                  <span className="pick__why">
                    <em>{s.wr ? `${s.wr.toFixed(1)}% de vitória` : 'Opção fora do meta'}</em>
                  </span>
                </span>
                <span className="pick__score">{Math.round(s.score)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
