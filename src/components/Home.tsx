import { useMemo, useState } from 'react';
import { champIcon, fmtDate, laneLabel, LANES } from '../data';
import { emptyDraft, rankPool, recommend } from '../engine';
import type { Lane, Meta, Pool, Rank } from '../types';
import { LaneIcon } from './Icons';

interface Props {
  meta: Meta;
  rank: Rank;
  pool: Pool;
  /** Rota do último draft: a que vem marcada. */
  lane: Lane;
  /** Há um draft em andamento. */
  ongoing: boolean;
  /** Não deu para buscar os favoritos no servidor e o aparelho não tem cópia. */
  offline: boolean;
  onStart: (lane: Lane) => void;
  onResume: () => void;
  onEdit: () => void;
  onRetry: () => void;
  onOpen: (id: string, lane: Lane) => void;
}

export function Home({ meta, rank, pool, lane: last, ongoing, offline, onStart, onResume, onEdit, onRetry, onOpen }: Props) {
  const mine = LANES.filter((l) => pool[l.id]?.length);
  const [lane, setLane] = useState<Lane>(pool[last] || !mine.length ? last : mine[0].id);
  const [others, setOthers] = useState(!mine.length || !pool[lane]);
  const ids = pool[lane] ?? [];

  const rows = useMemo(() => {
    const draft = emptyDraft(lane);
    return ids.length ? rankPool(meta, rank, draft, ids) : recommend(meta, rank, draft).slice(0, 3);
  }, [meta, rank, lane, ids]);

  return (
    <div className="home">
      <section className="home__hero">
        <p className="eyebrow">Patch {meta.patch ?? '?'} · estatísticas de {fmtDate(meta.statsDate)}</p>
        <h1>Qual rota agora?</h1>

        {mine.length > 0 && (
          <div className="mylanes" role="radiogroup" aria-label="Suas rotas">
            {mine.map((l) => (
              <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                <LaneIcon lane={l.id} size={22} />
                <span>{l.label}</span>
                <span className="mylanes__faces">
                  {pool[l.id]!.map((id) => meta.champions[id] && <img key={id} src={champIcon(meta, meta.champions[id])} alt={meta.champions[id].name} />)}
                </span>
              </button>
            ))}
          </div>
        )}

        {others ? (
          <div className="lanes" role="radiogroup" aria-label={mine.length ? 'Outras rotas' : 'Sua rota'}>
            {LANES.filter((l) => !pool[l.id]?.length).map((l) => (
              <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                <LaneIcon lane={l.id} />
                <span>{l.label}</span>
              </button>
            ))}
          </div>
        ) : (
          mine.length < LANES.length && <button className="link home__other" onClick={() => setOthers(true)}>Caí em outra rota</button>
        )}

        <button className="btn btn--wide" onClick={() => onStart(lane)}><span>Começar draft</span></button>
        {ongoing && <button className="link home__resume" onClick={onResume}>Continuar o draft em andamento</button>}
      </section>

      {offline && (
        <p className="notice">
          Não deu para carregar seus favoritos. <button className="link" onClick={onRetry}>Tentar de novo</button>
        </p>
      )}

      <section className="block home__best">
        <div className="block__head">
          <h2>{ids.length ? `Seu pool · ${laneLabel(lane)}` : `Melhores picks · ${laneLabel(lane)}`}</h2>
          {!offline && <button className="link" onClick={onEdit}>{mine.length ? 'Editar favoritos' : 'Escolher favoritos'}</button>}
        </div>
        {!ids.length && !offline && <p className="muted note home__nopool">Você não tem favoritos nesta rota. Estes são os mais fortes do meta.</p>}
        <ol className="picks">
          {rows.map((s, i) => (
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
                    <em>{s.wr ? `${s.wr.toFixed(1)}% de vitória` : 'Sem estatística nesta rota'}</em>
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
