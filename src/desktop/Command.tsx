import { useMemo, useState, type PointerEvent } from 'react';
import duelo from '../assets/duelo.webp';
import { champSplash, fmtDate, fmtPct, laneLabel, LANES, RANKS } from '../data';
import { emptyDraft, rankPool, recommend, suggestPoolBans } from '../engine';
import { Delta } from '../components/Delta';
import { LaneIcon } from '../components/Icons';
import { PickName, PickWhy } from '../components/PickCard';
import { isFav } from '../pool/favorites';
import type { Session } from '../session';
import type { Lane } from '../types';
import { metaShift, type Mover } from '../shift';
import { weekOf, type Day } from '../history';
import { LANE_IDS, mostBanned, topOf } from './insight';
import { cycle, useKeys } from './keys';
import { Bar, Face, Key, order, Panel, Span, TierBadge, useRows } from './parts';
import { useArt } from '../art';

/** Sala de comando: a rota desta partida, o pool dela e o estado do meta no elo, tudo numa tela. */
const short = (date: string) => fmtDate(date).replace(/\.$/, '');

export function Command({ s, days, busy }: { s: Session; days: Day[]; busy: boolean }) {
  const { meta, rank, store, draft } = s;
  const pool = store.pool;
  const mine = LANES.filter((l) => pool[l.id]?.length);
  const [lane, setLane] = useState<Lane>(pool[draft.lane] || !mine.length ? draft.lane : mine[0].id);
  const ids = pool[lane] ?? [];
  const offline = store.status === 'offline';

  const rows = useMemo(() => {
    const d = emptyDraft(lane);
    return ids.length ? rankPool(meta, rank, d, ids) : recommend(meta, rank, d).slice(0, 3);
  }, [meta, rank, lane, ids]);
  const bans = useMemo(() => suggestPoolBans(meta, rank, emptyDraft(lane), ids), [meta, rank, lane, ids]);
  // Cada lista mostra quantas linhas couberem no painel: menos em notebook baixo, mais em monitor alto
  const [pulse, fit] = useRows<HTMLDivElement>({ spare: 56, lists: 2, min: 2, max: 6 });
  const [topsBox, topRows] = useRows<HTMLDivElement>({ spare: 46, min: 3, max: 7 });
  const [banBox, banRows] = useRows<HTMLUListElement>({ min: 3, max: 9 });
  // O que mudou: desde o dia anterior ou, quando o histórico chega lá, desde a semana passada
  const [span, setSpan] = useState<'day' | 'week'>('day');
  const week = useMemo(() => weekOf(days, meta.statsDate), [days, meta.statsDate]);
  const shift = useMemo(() => metaShift(meta, rank, span === 'week' ? week : null, fit), [meta, rank, span, week, fit]);
  const moved = shift ?? { from: '', up: [], down: [], fresh: [] };
  // A ilustração desliza um pouco contra o ponteiro: é o que dá profundidade ao painel
  const drift = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  const tops = useMemo(() => LANE_IDS.map((l) => ({ lane: l, list: topOf(meta, l, rank, topRows) })), [meta, rank, topRows]);
  const banned = useMemo(() => mostBanned(meta, rank, banRows), [meta, rank, banRows]);
  const maxBan = Math.max(1, ...banned.map((b) => b.standing.stat.br));

  // A arte acompanha a rota: o principal dela ou, sem favoritos, o mais forte do meta
  const face = rows[0]?.champ ?? null;
  const art = face ? champSplash(face) : duelo;
  const artRef = useArt(face?.id, art, 0.62, 0.32);
  const rankLabel = RANKS.find((r) => r.id === rank)!.label;

  const start = () => {
    s.setDraft(emptyDraft(lane));
    s.go('draft');
  };
  useKeys(!busy, (key, e) => {
    if (key === 'r') setLane(cycle(LANES.map((l) => l.id), lane, e.shiftKey));
    else if (key === 'n') start();
  });

  const mover = (m: Mover) => (
    <li key={`${m.champ.id}:${m.lane}`}>
      <button onClick={() => s.setOpen({ id: m.champ.id, lane: m.lane })}>
        <Face meta={meta} champ={m.champ} size={34} fav={isFav(pool, m.champ.id, m.lane)} />
        <span className="dk-mover__name">{m.champ.name}</span>
        <LaneIcon lane={m.lane} size={15} />
        <span className="dk-num">{fmtPct(m.stat.wr)}</span>
        <Delta value={m.dwr} tone what="Vitória" />
      </button>
    </li>
  );

  return (
    <div className="dk-view dk-command">
      <section className="dk-hero dk-panel" style={order(0)} onPointerMove={drift}>
        <div className="dk-hero__art" key={art} ref={artRef} style={{ backgroundImage: `url(${art})` }} />
        <div className="dk-hero__body">
          <p className="eyebrow">Sala de comando · {rankLabel} · patch {meta.patch ?? '—'}</p>
          <h1>Qual rota agora?</h1>
          <div className="dk-lanes" role="radiogroup" aria-label="Rota desta partida">
            {LANES.map((l) => {
              const favs = (pool[l.id] ?? []).map((id) => meta.champions[id]).filter(Boolean);
              return (
                <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                  <LaneIcon lane={l.id} size={26} />
                  <strong>{l.label}</strong>
                  <span className="dk-lanes__faces">
                    {favs.length ? favs.map((c) => <Face key={c.id} meta={meta} champ={c} size={28} />) : <em>sem favoritos</em>}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="dk-hero__cta">
            <button className="paint" onClick={start}>Começar draft <Key>N</Key></button>
            {s.ongoing && <button className="btn btn--ghost" onClick={() => s.go('draft')}><span>Continuar o draft <Key>2</Key></span></button>}
          </div>
        </div>
        {face && (
          <button className="dk-hero__who" onClick={() => s.setOpen({ id: face.id, lane })}>
            <span>{ids.length ? `Seu principal em ${laneLabel(lane)}` : `Topo do meta em ${laneLabel(lane)}`}</span>
            <strong>{face.name}</strong>
            {face.title && <em>{face.title}</em>}
          </button>
        )}
      </section>

      <Panel
        className="dk-poolbox" icon="pool" i={1}
        title={ids.length ? `Seu pool · ${laneLabel(lane)}` : `Melhores picks · ${laneLabel(lane)}`}
        aside={offline
          ? <button className="link" onClick={store.retry}>Tentar de novo</button>
          : <button className="link" onClick={() => s.setEditing(lane)}>{ids.length ? 'Editar favoritos' : 'Escolher favoritos'}</button>}
      >
        {offline && <p className="notice">Não deu para carregar seus favoritos. Estes são os mais fortes do meta.</p>}
        {!ids.length && !offline && <p className="muted note">Você não tem favoritos em {laneLabel(lane)}. Estes são os mais fortes do meta.</p>}
        <ol className="dk-picks">
          {rows.map((p, i) => {
            const stat = p.champ.stats[lane]?.[rank];
            return (
              <li key={p.champ.id}>
                <button className={`dk-pick ${i === 0 ? 'dk-pick--best' : ''}`} onClick={() => s.setOpen({ id: p.champ.id, lane })}>
                  <span className="dk-pick__rank">{i + 1}</span>
                  <Face meta={meta} champ={p.champ} size={56} />
                  <span className="pick__body">
                    <PickName pick={p} />
                    <PickWhy pick={p} />
                    {stat && (
                      <span className="dk-pick__stats">
                        <span><b>{fmtPct(stat.wr)}</b> vitória</span>
                        <span><b>{fmtPct(stat.pr)}</b> pick</span>
                        <span><b>{fmtPct(stat.br)}</b> ban</span>
                      </span>
                    )}
                  </span>
                  <span className="pick__score">{Math.round(p.score)}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {!rows.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
        {bans.length > 0 && (
          <div className="dk-guard">
            <h3>{ids.length ? 'Bans que protegem o pool' : 'Bans do meta'}</h3>
            <ul>
              {bans.map((b) => (
                <li key={b.champ.id}>
                  <button onClick={() => s.setOpen({ id: b.champ.id, lane: b.lane })} title={`${b.champ.name}: ${b.reason}`}>
                    <span className="ban ban--hint"><Face meta={meta} champ={b.champ} size={40} /></span>
                    <span><strong>{b.champ.name}</strong><em>{b.reason}</em></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <Panel
        className="dk-pulse" icon="taxa-vitoria" title="Pulso do meta" i={2}
        aside={week && meta.deltaFrom ? <Span value={span} onChange={setSpan} day={short(meta.deltaFrom)} week={short(week.date)} /> : shift ? <span className="muted">desde {short(shift.from)}</span> : undefined}
      >
        {moved.up.length + moved.down.length > 0 ? (
          <>
          <div className="dk-movers" ref={pulse}>
            <div>
              <h3 className="up">Em alta</h3>
              <ul>{moved.up.map(mover)}</ul>
            </div>
            <div>
              <h3 className="down">Em queda</h3>
              <ul>{moved.down.map(mover)}</ul>
            </div>
          </div>
          {moved.fresh.length > 0 && (
              <p className="dk-fresh">
                <b>Novos na rota</b>
                {moved.fresh.slice(0, 3).map((m) => (
                  <button key={`${m.champ.id}:${m.lane}`} onClick={() => s.setOpen({ id: m.champ.id, lane: m.lane })} title={`${m.champ.name} passou a ter estatística em ${laneLabel(m.lane)}`}>
                    <Face meta={meta} champ={m.champ} size={22} fav={isFav(pool, m.champ.id, m.lane)} /> {m.champ.name} <LaneIcon lane={m.lane} size={13} />
                  </button>
                ))}
              </p>
            )}
          </>
        ) : (
          <p className="muted empty">A variação aparece quando houver um dia anterior guardado para comparar.</p>
        )}
      </Panel>

      <Panel className="dk-tops" icon="tier" title="Topo por rota" i={3} aside={<button className="link" onClick={() => s.go('meta')}>Ver o meta inteiro</button>}>
        <div className="dk-tops__grid" ref={topsBox}>
          {tops.map(({ lane: l, list }) => (
            <div key={l} className={l === lane ? 'on' : ''}>
              <h3><LaneIcon lane={l} size={16} /> {laneLabel(l)}</h3>
              <ul>
                {list.map((r) => (
                  <li key={r.champ.id}>
                    <button onClick={() => s.setOpen({ id: r.champ.id, lane: l })}>
                      <Face meta={meta} champ={r.champ} size={36} fav={isFav(pool, r.champ.id, l)} />
                      <span>
                        <strong>{r.champ.name}</strong>
                        <em><TierBadge tier={r.standing.tier} /> {fmtPct(r.standing.stat.wr)}</em>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="dk-banned" icon="ban" title="Mais banidos" i={4} aside={<span className="muted">{rankLabel}</span>}>
        <ul className="dk-banlist" ref={banBox}>
          {banned.map((b) => (
            <li key={b.champ.id}>
              <button onClick={() => s.setOpen({ id: b.champ.id, lane: b.lane })}>
                <Face meta={meta} champ={b.champ} size={34} fav={isFav(pool, b.champ.id)} />
                <span className="dk-banlist__name">{b.champ.name}</span>
                <Bar value={b.standing.stat.br} max={maxBan} tone="bad" />
                <span className="dk-num">{fmtPct(b.standing.stat.br)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
