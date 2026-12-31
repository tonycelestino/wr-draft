import { useEffect, useMemo, useRef, useState } from 'react';
import { assetIcon, champIcon, champSplash, fmtDate, fmtPct, laneLabel, standings } from '../data';
import { strongAgainst } from '../engine';
import type { Champion, Lane, Meta, Rank } from '../types';
import { Delta } from './Delta';
import { IconClose, LaneIcon } from './Icons';

interface Props {
  meta: Meta;
  rank: Rank;
  champ: Champion;
  lane?: Lane;
  onClose: () => void;
  onOpen: (id: string) => void;
}

export function ChampionSheet({ meta, rank, champ, lane: wanted, onClose, onOpen }: Props) {
  const lanes = useMemo(() => {
    const set = new Set<Lane>([...champ.builds.map((b) => b.lane), ...(Object.keys(champ.stats) as Lane[])]);
    return [...set];
  }, [champ]);
  const [lane, setLane] = useState<Lane>(wanted && lanes.includes(wanted) ? wanted : lanes[0]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLane(wanted && lanes.includes(wanted) ? wanted : lanes[0]);
    ref.current?.scrollTo(0, 0);
  }, [champ, wanted, lanes]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Sem guia para a rota, mostra o guia principal do campeão
  const build = champ.builds.find((b) => b.lane === lane) ?? champ.builds[0];
  const standing = standings(meta, lane, rank).get(champ.id);
  const delta = meta.deltaFrom ? standing?.stat.d : undefined;
  const beats = useMemo(() => strongAgainst(meta, champ.id), [meta, champ.id]);

  const items = (slugs: string[]) => (
    <div className="items">
      {slugs.map((s, i) => (
        <figure key={i}>
          <img src={assetIcon('items', s)} alt="" loading="lazy" />
          <figcaption>{meta.items[s]?.name ?? s}</figcaption>
        </figure>
      ))}
    </div>
  );
  const champs = (ids: string[]) => (
    <div className="faces">
      {ids.map((id) => {
        const c = meta.champions[id];
        return c ? (
          <button key={id} onClick={() => onOpen(id)}>
            <img src={champIcon(meta, c)} alt="" loading="lazy" />
            <span>{c.name}</span>
          </button>
        ) : null;
      })}
    </div>
  );

  return (
    <div className="sheet sheet--champ" role="dialog" aria-modal="true" aria-label={champ.name} ref={ref}>
      <div className="hero">
        <div className="hero__art" style={{ backgroundImage: `url(${champSplash(champ)})` }} />
        <button className="icon hero__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        <div className="hero__text">
          <h1>{champ.name}</h1>
          {champ.title && <p>{champ.title}</p>}
        </div>
      </div>

      <div className="sheet__body">
        {lanes.length > 1 && (
          <div className="seg">
            {lanes.map((l) => (
              <button key={l} className={l === lane ? 'on' : ''} onClick={() => setLane(l)}><LaneIcon lane={l} size={16} />{laneLabel(l)}</button>
            ))}
          </div>
        )}

        {standing ? (
          <div className="statbox">
            <div className="stats">
              <div>
                <b className={`tier tier--${standing.tier.replace('+', 'p')}`}>{standing.tier}</b><span>Tier</span>
                {standing.stat.pos && <small>{standing.stat.pos}º oficial</small>}
              </div>
              <div><b>{fmtPct(standing.stat.wr)}</b><span>Vitória</span>{delta && <Delta value={delta[0]} tone what="Vitória" />}</div>
              <div><b>{fmtPct(standing.stat.pr)}</b><span>Pick</span>{delta && <Delta value={delta[1]} what="Pick" />}</div>
              <div><b>{fmtPct(standing.stat.br)}</b><span>Ban</span>{delta && <Delta value={delta[2]} what="Ban" />}</div>
            </div>
            {(delta || standing.stat.pos) && (
              <p className="muted hint">
                {delta && `Setas: variação desde ${fmtDate(meta.deltaFrom!).replace(/\.$/, '')}. `}
                {standing.stat.pos && 'Oficial: posição no ranking de força da rota publicado pelo jogo.'}
              </p>
            )}
          </div>
        ) : (
          <p className="muted note">Sem estatísticas oficiais em {laneLabel(lane)} neste elo.</p>
        )}

        {build ? (
          <>
            {build.lane !== lane && <p className="muted note">Sem guia para {laneLabel(lane)}: mostrando a build de {laneLabel(build.lane)}.</p>}
            <section>
              <h3>Build</h3>
              <div className="buildrow buildrow--stack"><span>Início</span>{items([...build.start, ...build.boots])}</div>
              <div className="buildrow buildrow--stack"><span>Core</span>{items(build.core)}</div>
              <div className="buildrow buildrow--stack"><span>Final</span>{items(build.final)}</div>
            </section>

            {build.situational.length > 0 && (
              <section>
                <h3>Situacionais</h3>
                {build.situational.map((s, i) => (
                  <div className="buildrow" key={i}><span>{s.label}</span>
                    <div className="items items--swap">
                      {s.items.map((slug, k) => (
                        <figure key={k}>
                          <img src={assetIcon('items', slug)} alt="" loading="lazy" />
                          <figcaption>{meta.items[slug]?.name ?? slug}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="muted hint">Troque o primeiro item pelo segundo nessa situação.</p>
              </section>
            )}

            <section>
              <h3>Runas e feitiços</h3>
              <div className="buildrow buildrow--stack"><span>Runas</span>
                <div className="runes">
                  {build.runes.map((r) => (
                    <figure key={r} className={meta.runes[r]?.keystone ? 'key' : ''}>
                      <img src={assetIcon('runes', r)} alt="" loading="lazy" />
                      <figcaption>{meta.runes[r]?.name ?? r}</figcaption>
                    </figure>
                  ))}
                </div>
              </div>
              <div className="buildrow buildrow--stack"><span>Feitiços</span>
                <div className="runes">
                  {build.spells.map((s) => (
                    <figure key={s} className="spell">
                      <img src={assetIcon('spells', s)} alt="" loading="lazy" />
                      <figcaption>{meta.spells[s]?.name ?? s}</figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            </section>

            {build.skillOrder.length > 0 && (
              <section>
                <h3>Ordem de habilidades</h3>
                <p className="prio">
                  {build.skillPriority.map((n, i) => (
                    <span key={n}>{i > 0 && <i>›</i>}<b>{n}</b> {build.abilities[n - 1]}</span>
                  ))}
                </p>
                <div className="skills">
                  {build.abilities.map((name, row) => (
                    <div key={name} className="skills__row">
                      <span>{row === 3 ? 'Ult' : row + 1}</span>
                      {build.skillOrder.map((n, lvl) => <i key={lvl} className={n === row + 1 ? 'on' : ''}>{n === row + 1 ? lvl + 1 : ''}</i>)}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <p className="muted note">Ainda não há guia de build para este campeão.</p>
        )}

        {champ.counters.length > 0 && (<section><h3 className="enemy">Fraco contra</h3>{champs(champ.counters)}</section>)}
        {beats.length > 0 && (<section><h3 className="ally">Forte contra</h3>{champs(beats.map((c) => c.id))}</section>)}
        {champ.synergies.length > 0 && (<section><h3>Combina com</h3>{champs(champ.synergies)}</section>)}

        {champ.source && (
          <p className="muted src">Build e matchups: <a href={champ.source} target="_blank" rel="noreferrer">guia completo no WildRiftFire</a></p>
        )}
      </div>
    </div>
  );
}
