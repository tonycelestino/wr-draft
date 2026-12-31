import { useMemo, useState } from 'react';
import { champIcon, laneLabel, LANES } from '../data';
import { rankPool, recommend, suggestPoolBans, type PoolEntry, type Suggestion } from '../engine';
import type { DraftState, Lane, Meta, Rank } from '../types';
import { IconBan, IconClose, IconPlus, LaneIcon } from './Icons';
import { Picker } from './Picker';

type Target = { side: 'allies' | 'enemies'; index: number } | { side: 'bans' };

interface Props {
  meta: Meta;
  rank: Rank;
  draft: DraftState;
  setDraft: (d: DraftState) => void;
  /** Favoritos da rota deste draft, em ordem de preferência. */
  favorites: string[];
  onReset: () => void;
  onOpen: (id: string, lane: Lane) => void;
  onEditPool: () => void;
  onStrategy: () => void;
}

const STATE: Record<Exclude<PoolEntry['state'], 'open'>, string> = { banned: 'Banido', enemy: 'Pick do inimigo', ally: 'Pick de um aliado' };

export function Draft({ meta, rank, draft, setDraft, favorites, onReset, onOpen, onEditPool, onStrategy }: Props) {
  const [target, setTarget] = useState<Target | null>(null);
  const [limit, setLimit] = useState(3);
  const [lanes, setLanes] = useState(false);

  const pool = useMemo(() => rankPool(meta, rank, draft, favorites), [meta, rank, draft, favorites]);
  const others = useMemo(() => recommend(meta, rank, draft, favorites), [meta, rank, draft, favorites]);
  const bans = useMemo(() => suggestPoolBans(meta, rank, draft, favorites), [meta, rank, draft, favorites]);

  const picks = [...draft.allies, ...draft.enemies].filter((x): x is string => !!x);
  const taken = [...picks, ...draft.bans, ...(draft.pick ? [draft.pick] : [])];
  const dirty = taken.length > 0;
  const open = pool.filter((p) => p.state === 'open');
  const mine = draft.pick ? meta.champions[draft.pick] : null;
  // Sem favorito disponível, a lista geral deixa de ser plano B e vira a recomendação
  const fallback = !open.length;
  const shown = fallback ? Math.max(limit, 6) : limit;

  const place = (id: string) => {
    if (!target) return;
    if (target.side === 'bans') setDraft({ ...draft, bans: [...draft.bans, id] });
    else setDraft({ ...draft, [target.side]: draft[target.side].map((v, i) => (i === target.index ? id : v)) });
    setTarget(null);
  };
  const clear = (side: 'allies' | 'enemies', index: number) =>
    setDraft({ ...draft, [side]: draft[side].map((v, i) => (i === index ? null : v)) });
  const ban = (id: string) => setDraft({ ...draft, bans: [...draft.bans, id], pick: draft.pick === id ? null : draft.pick });
  const unban = (id: string) => setDraft({ ...draft, bans: draft.bans.filter((b) => b !== id) });
  const choose = (id: string | null) => setDraft({ ...draft, pick: id });

  const slots = (side: 'allies' | 'enemies') =>
    draft[side].map((id, i) => {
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
    });

  const why = (s: Suggestion) => (
    <span className="pick__why">
      {s.reasons.length
        ? s.reasons.slice(0, 3).map((r, k) => <em key={k} className={r.kind}>{r.text}</em>)
        : <em className="meta">{s.wr ? `${s.wr.toFixed(1)}% de vitória` : 'Sem estatística nesta rota'}</em>}
    </span>
  );
  const title = (s: Suggestion) => (
    <span className="pick__name">
      {s.champ.name}
      {s.tier && <i className={`tier tier--${s.tier.replace('+', 'p')}`}>{s.tier}</i>}
    </span>
  );

  return (
    <>
      <section className="block">
        <div className="block__head">
          <h2 className="lanetag"><LaneIcon lane={draft.lane} size={16} /> Draft · {laneLabel(draft.lane)}</h2>
          <span className="block__links">
            <button className="link" onClick={() => setLanes(!lanes)} aria-expanded={lanes}>Trocar rota</button>
            {dirty && <button className="link" onClick={onReset}>Novo draft</button>}
          </span>
        </div>
        {lanes && (
          <div className="lanes" role="radiogroup" aria-label="Sua rota">
            {LANES.map((l) => (
              <button key={l.id} role="radio" aria-checked={draft.lane === l.id} className={draft.lane === l.id ? 'on' : ''} onClick={() => { setDraft({ ...draft, lane: l.id, pick: null }); setLanes(false); }}>
                <LaneIcon lane={l.id} />
                <span>{l.label}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="block">
        <div className="block__head">
          <h2>Seu pool</h2>
          <span className="muted">{mine ? 'pick confirmado' : picks.length ? 'recalculado a cada pick' : 'pelo meta atual'}</span>
        </div>
        {pool.length ? (
          <ol className="favs">
            {pool.map((p, i) => {
              const best = !mine && p.state === 'open' && i === 0;
              const chosen = draft.pick === p.champ.id;
              return (
                <li key={p.champ.id} className={`fav ${best ? 'fav--best' : ''} ${chosen ? 'fav--mine' : ''} ${p.state !== 'open' ? 'fav--out' : ''} ${mine && !chosen ? 'fav--dim' : ''}`}>
                  {best && picks.length > 0 && <span className="scribble" aria-hidden="true">melhor pick!</span>}
                  <button className="fav__main" onClick={() => onOpen(p.champ.id, draft.lane)}>
                    <img src={champIcon(meta, p.champ)} alt="" />
                    <span className="pick__body">
                      {title(p)}
                      {p.state === 'open' ? why(p) : <span className="pick__why"><em className="bad">{STATE[p.state]}</em></span>}
                    </span>
                    {p.state === 'open' && <span className="pick__score">{Math.round(p.score)}</span>}
                  </button>
                  <div className="fav__acts">
                    {p.state === 'banned' ? (
                      <button className="chip" onClick={() => unban(p.champ.id)}>Desfazer ban</button>
                    ) : p.state === 'open' && chosen ? (
                      <>
                        <span className="fav__tag">Seu pick</span>
                        <button className="chip" onClick={() => choose(null)}>Trocar</button>
                      </>
                    ) : p.state === 'open' ? (
                      <>
                        <button className="chip chip--ban" onClick={() => ban(p.champ.id)}><IconBan size={14} /> Foi banido</button>
                        <button className="chip chip--go" onClick={() => choose(p.champ.id)}>Escolhi este</button>
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="muted note">
            Você ainda não tem favoritos em {laneLabel(draft.lane)}. <button className="link" onClick={onEditPool}>Escolher favoritos</button>
          </p>
        )}
        {pool.length > 0 && fallback && <p className="notice">Nenhum favorito sobrou. As melhores opções fora do seu pool estão logo abaixo.</p>}
        {mine && !favorites.includes(mine.id) && (
          <div className="fav fav--mine">
            <button className="fav__main" onClick={() => onOpen(mine.id, draft.lane)}>
              <img src={champIcon(meta, mine)} alt="" />
              <span className="pick__body">
                <span className="pick__name">{mine.name}</span>
                <span className="pick__why"><em>Fora do seu pool</em></span>
              </span>
            </button>
            <div className="fav__acts">
              <span className="fav__tag">Seu pick</span>
              <button className="chip" onClick={() => choose(null)}>Trocar</button>
            </div>
          </div>
        )}
      </section>

      <section className="block">
        <div className="block__head">
          <h2>Bans</h2>
          {!picks.length && bans.length > 0 && <span className="muted">{fallback ? 'os mais banidos do meta' : 'sugestões para proteger seu pool'}</span>}
        </div>
        {!picks.length && !mine && (
          <ul className="bansug">
            {bans.map((b) => (
              <li key={b.champ.id}>
                <button onClick={() => ban(b.champ.id)} aria-label={`Marcar ${b.champ.name} como banido`}>
                  <span className="ban ban--hint"><img src={champIcon(meta, b.champ)} alt="" /></span>
                  <span className="bansug__text">
                    <strong>{b.champ.name}</strong>
                    <span>{b.reason}</span>
                  </span>
                  <span className="chip chip--ban"><IconBan size={14} /> Banir</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="bans">
          {draft.bans.map((id) => {
            const c = meta.champions[id];
            return c ? (
              <button key={id} className="ban" onClick={() => unban(id)} aria-label={`Remover ban de ${c.name}`} title={c.name}>
                <img src={champIcon(meta, c)} alt="" />
              </button>
            ) : null;
          })}
          {draft.bans.length < 10 && (
            <button className="ban ban--add" onClick={() => setTarget({ side: 'bans' })} aria-label="Adicionar ban"><IconPlus /></button>
          )}
          {!draft.bans.length && <span className="muted bans__hint">Registre aqui os bans dos dois times.</span>}
        </div>
      </section>

      <section className="block teams">
        <div>
          <h2 className="ally">Seu time</h2>
          <div className="slots slots--allies">
            {mine ? (
              <button className="slot slot--full slot--me" onClick={() => choose(null)} aria-label={`Você: ${mine.name}. Trocar pick`}>
                <img src={champIcon(meta, mine)} alt="" />
                <span className="slot__name">Você</span>
              </button>
            ) : (
              <span className="slot slot--me" aria-label="Seu pick ainda não foi escolhido">
                <LaneIcon lane={draft.lane} size={18} />
                <span className="slot__name">Você</span>
              </span>
            )}
            {slots('allies')}
          </div>
        </div>
        <div>
          <h2 className="enemy">Inimigos</h2>
          <div className="slots slots--enemies">{slots('enemies')}</div>
        </div>
      </section>

      <section className="block">
        <div className="block__head">
          <h2>{pool.length ? 'Fora do seu pool' : 'Melhores picks'}</h2>
          <span className="muted">{picks.length ? 'para este draft' : 'pelo meta atual'}</span>
        </div>
        <ol className="picks">
          {others.slice(0, shown).map((s, i) => (
            <li key={s.champ.id} className="pickrow">
              <button className={`pick ${fallback && i === 0 && !mine ? 'pick--best' : ''}`} onClick={() => onOpen(s.champ.id, draft.lane)}>
                <span className="pick__rank">{i + 1}</span>
                <img src={champIcon(meta, s.champ)} alt="" loading="lazy" />
                <span className="pick__body">
                  {title(s)}
                  {why(s)}
                </span>
                <span className="pick__score">{Math.round(s.score)}</span>
              </button>
              <button className="pickrow__go" onClick={() => choose(s.champ.id)} aria-label={`Escolhi ${s.champ.name}`} aria-pressed={draft.pick === s.champ.id}>Escolhi</button>
            </li>
          ))}
        </ol>
        {shown < others.length && <button className="more" onClick={() => setLimit(shown + 10)}>Ver mais</button>}
      </section>

      {mine && (
        <div className="cta">
          <button className="btn btn--wide" onClick={onStrategy}><span>Gerar estratégia com {mine.name}</span></button>
        </div>
      )}

      {target && <Picker meta={meta} rank={rank} title={target.side === 'bans' ? 'Banir campeão' : target.side === 'allies' ? 'Pick aliado' : 'Pick inimigo'} taken={taken} onPick={place} onClose={() => setTarget(null)} />}
    </>
  );
}
