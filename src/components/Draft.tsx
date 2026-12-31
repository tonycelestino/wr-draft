import { useMemo, useState } from 'react';
import { champIcon, LANES } from '../data';
import { recommend, suggestBans } from '../engine';
import type { DraftState, Lane, Meta, Rank } from '../types';
import { IconClose, IconPlus, LaneIcon } from './Icons';
import { Picker } from './Picker';

type Target = { side: 'allies' | 'enemies'; index: number } | { side: 'bans' };

interface Props {
  meta: Meta;
  rank: Rank;
  draft: DraftState;
  setDraft: (d: DraftState) => void;
  onReset: () => void;
  onOpen: (id: string, lane: Lane) => void;
}

export function Draft({ meta, rank, draft, setDraft, onReset, onOpen }: Props) {
  const [target, setTarget] = useState<Target | null>(null);
  const [limit, setLimit] = useState(6);

  const suggestions = useMemo(() => recommend(meta, rank, draft), [meta, rank, draft]);
  const bans = useMemo(() => suggestBans(meta, rank, draft), [meta, rank, draft]);
  const taken = [...draft.allies, ...draft.enemies, ...draft.bans].filter((x): x is string => !!x);
  const dirty = taken.length > 0;

  const pick = (id: string) => {
    if (!target) return;
    if (target.side === 'bans') setDraft({ ...draft, bans: [...draft.bans, id] });
    else setDraft({ ...draft, [target.side]: draft[target.side].map((v, i) => (i === target.index ? id : v)) });
    setTarget(null);
  };
  const clear = (side: 'allies' | 'enemies', index: number) =>
    setDraft({ ...draft, [side]: draft[side].map((v, i) => (i === index ? null : v)) });

  const slots = (side: 'allies' | 'enemies') => (
    <div className={`slots slots--${side}`}>
      {draft[side].map((id, i) => {
        const c = id ? meta.champions[id] : null;
        return c ? (
          <button key={i} className="slot slot--full" onClick={() => clear(side, i)} aria-label={`Remover ${c.name}`}>
            <img src={champIcon(meta, c)} alt="" />
            <span className="slot__x"><IconClose /></span>
            <span className="slot__name">{c.name}</span>
          </button>
        ) : (
          <button key={i} className="slot" onClick={() => setTarget({ side, index: i })} aria-label={side === 'allies' ? 'Adicionar aliado' : 'Adicionar inimigo'}>
            <IconPlus />
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <section className="block">
        <div className="block__head">
          <h2>Sua rota</h2>
          {dirty && <button className="link" onClick={onReset}>Novo draft</button>}
        </div>
        <div className="lanes" role="radiogroup" aria-label="Sua rota">
          {LANES.map((l) => (
            <button key={l.id} role="radio" aria-checked={draft.lane === l.id} className={draft.lane === l.id ? 'on' : ''} onClick={() => setDraft({ ...draft, lane: l.id })}>
              <LaneIcon lane={l.id} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="block teams">
        <div>
          <h2 className="ally">Aliados</h2>
          {slots('allies')}
        </div>
        <div>
          <h2 className="enemy">Inimigos</h2>
          {slots('enemies')}
        </div>
        <div>
          <h2>Bans</h2>
          <div className="bans">
            {draft.bans.map((id) => {
              const c = meta.champions[id];
              return c ? (
                <button key={id} className="ban" onClick={() => setDraft({ ...draft, bans: draft.bans.filter((b) => b !== id) })} aria-label={`Remover ban de ${c.name}`}>
                  <img src={champIcon(meta, c)} alt="" />
                </button>
              ) : null;
            })}
            {draft.bans.length < 10 && (
              <button className="ban ban--add" onClick={() => setTarget({ side: 'bans' })} aria-label="Adicionar ban"><IconPlus /></button>
            )}
            {draft.bans.length === 0 && (
              <div className="banhints">
                <span>Sugestões</span>
                {bans.map((b) => (
                  <button key={b.champ.id} className="ban ban--hint" title={`${b.champ.name} · ${b.reason}`} onClick={() => setDraft({ ...draft, bans: [...draft.bans, b.champ.id] })}>
                    <img src={champIcon(meta, b.champ)} alt={b.champ.name} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="block">
        <div className="block__head">
          <h2>Melhores picks</h2>
          <span className="muted">{dirty ? 'para este draft' : 'pelo meta atual'}</span>
        </div>
        <ol className="picks">
          {suggestions.slice(0, limit).map((s, i) => (
            <li key={s.champ.id}>
              <button className={`pick ${i === 0 ? 'pick--best' : ''}`} onClick={() => onOpen(s.champ.id, draft.lane)}>
                <span className="pick__rank">{i + 1}</span>
                <img src={champIcon(meta, s.champ)} alt="" loading="lazy" />
                <span className="pick__body">
                  <span className="pick__name">
                    {s.champ.name}
                    {s.tier && <i className={`tier tier--${s.tier.replace('+', 'p')}`}>{s.tier}</i>}
                  </span>
                  <span className="pick__why">
                    {s.reasons.length
                      ? s.reasons.slice(0, 3).map((r, k) => <em key={k} className={r.kind}>{r.text}</em>)
                      : <em className="meta">{s.wr ? `${s.wr.toFixed(1)}% de vitória` : 'Opção fora do meta'}</em>}
                  </span>
                </span>
                <span className="pick__score">{Math.round(s.score)}</span>
              </button>
            </li>
          ))}
        </ol>
        {limit < suggestions.length && <button className="more" onClick={() => setLimit(limit + 10)}>Ver mais</button>}
      </section>

      {target && <Picker meta={meta} rank={rank} title={target.side === 'bans' ? 'Banir campeão' : target.side === 'allies' ? 'Pick aliado' : 'Pick inimigo'} taken={taken} onPick={pick} onClose={() => setTarget(null)} />}
    </>
  );
}
