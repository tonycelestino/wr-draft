import { useMemo, useState } from 'react';
import duelo from '../assets/duelo.webp';
import { champIcon, fmtDate, laneLabel, LANES } from '../data';
import { emptyDraft, rankPool, recommend } from '../engine';
import type { Lane, Meta, Pool, Rank } from '../types';
import { LaneIcon } from './Icons';
import { Lanes } from './Lanes';
import { PickCard } from './PickCard';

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
  onEdit: (lane: Lane) => void;
  onRetry: () => void;
  onOpen: (id: string, lane: Lane) => void;
}

/** Tela de entrada: pergunta a rota desta partida, mostra o pool dela e leva ao draft. */
export function Home({ meta, rank, pool, lane: last, ongoing, offline, onStart, onResume, onEdit, onRetry, onOpen }: Props) {
  const mine = LANES.filter((l) => pool[l.id]?.length);
  const rest = LANES.filter((l) => !pool[l.id]?.length).map((l) => l.id);
  const [lane, setLane] = useState<Lane>(pool[last] || !mine.length ? last : mine[0].id);
  const [others, setOthers] = useState(!mine.length || !pool[lane]);
  const ids = pool[lane] ?? [];

  const rows = useMemo(() => {
    const draft = emptyDraft(lane);
    return ids.length ? rankPool(meta, rank, draft, ids) : recommend(meta, rank, draft).slice(0, 3);
  }, [meta, rank, lane, ids]);

  return (
    <>
      <section className="duel">
        <img src={duelo} alt="" width={780} height={700} />
        <div className="duel__text">
          <p className="eyebrow">Patch {meta.patch ?? '—'} · estatísticas de {fmtDate(meta.statsDate)}</p>
          <h1>Qual rota agora?</h1>
        </div>
      </section>

      <section className="block block--lift">
        {mine.length > 0 && (
          <div className="mylanes" role="radiogroup" aria-label="Suas rotas">
            {mine.map((l) => (
              <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                <LaneIcon lane={l.id} />
                <span>{l.label}</span>
                <span className="mylanes__faces">
                  {pool[l.id]!.map((id) => meta.champions[id] && <img key={id} src={champIcon(meta, meta.champions[id])} alt={meta.champions[id].name} />)}
                </span>
              </button>
            ))}
          </div>
        )}

        {others
          ? rest.length > 0 && <Lanes value={lane} onChange={setLane} only={mine.length ? rest : undefined} label={mine.length ? 'Outras rotas' : 'Sua rota'} />
          : rest.length > 0 && <button className="link link--center" onClick={() => setOthers(true)}>Caí em outra rota</button>}

        <button className="paint" onClick={() => onStart(lane)}>Começar draft</button>
        {ongoing && <button className="link link--center" onClick={onResume}>Continuar o draft em andamento</button>}
      </section>

      {offline && (
        <p className="notice">
          Não deu para carregar seus favoritos. <button className="link" onClick={onRetry}>Tentar de novo</button>
        </p>
      )}

      <section className="block">
        <div className="block__head">
          <h2>{ids.length ? 'Seu pool' : 'Melhores picks'}</h2>
          {offline
            ? <span className="muted">{laneLabel(lane)} · pelo meta atual</span>
            : <button className="link" onClick={() => onEdit(lane)}>{ids.length ? 'Editar favoritos' : 'Escolher favoritos'}</button>}
        </div>
        {!ids.length && !offline && <p className="muted note">Você não tem favoritos em {laneLabel(lane)}. Estes são os mais fortes do meta.</p>}
        <ol className="picks">
          {rows.map((s, i) => (
            <li key={s.champ.id}><PickCard meta={meta} pick={s} index={i} onOpen={() => onOpen(s.champ.id, lane)} /></li>
          ))}
        </ol>
        {!rows.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
      </section>
    </>
  );
}
