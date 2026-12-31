import { useEffect, useMemo, useRef, useState } from 'react';
import { labelPt, stylePt } from '../answers';
import { assetIcon, champIcon, fmtDate, fmtPct, laneLabel, RANKS, standings } from '../data';
import { linksFor, strongAgainst } from '../engine';
import { series, useHistoryDays } from '../history';
import { isFav } from '../pool/favorites';
import type { Champion, Lane, Link, Meta, Pool, Rank } from '../types';
import { Delta } from './Delta';
import { FavBox, FavNote } from './Fav';
import { IconClose, LaneIcon } from './Icons';
import { Trend } from './Trend';
import { ChampArt } from './ChampArt';

interface Props {
  meta: Meta;
  rank: Rank;
  champ: Champion;
  lane?: Lane;
  /** Favoritos do usuário: a ficha avisa quando o campeão (ou alguém dos confrontos) é um deles. */
  pool: Pool;
  /** Troca o elo do app inteiro, sem sair da ficha. */
  onRank: (rank: Rank) => void;
  onClose: () => void;
  onOpen: (id: string) => void;
}

export function ChampionSheet({ meta, rank, champ, lane: wanted, pool, onRank, onClose, onOpen }: Props) {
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
  // Confrontos e sinergias valem para a rota selecionada; sem guia para ela, mostra o que há nas outras
  const weak = useMemo(() => linksFor(champ, lane, 'counters'), [champ, lane]);
  const pals = useMemo(() => linksFor(champ, lane, 'synergies'), [champ, lane]);
  const beats = useMemo(() => strongAgainst(meta, champ.id, lane), [meta, champ.id, lane]);
  // Duas semanas de histórico, baixadas só quando uma ficha abre
  const days = useHistoryDays(14);
  const trend = useMemo(() => (days ? series(days, rank, lane, champ.id).map((p) => ({ date: p.date, value: p.wr })) : []), [days, rank, lane, champ.id]);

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
  /** `where` mostra a rota do outro campeão quando ela não é a mesma desta ficha. */
  const champs = (links: Link[], where = false) => (
    <div className="faces">
      {links.map(({ id, lane: theirs }) => {
        const c = meta.champions[id];
        return c ? (
          <button key={id} onClick={() => onOpen(id)}>
            <FavBox fav={isFav(pool, id, theirs)}><img src={champIcon(meta, c)} alt="" loading="lazy" /></FavBox>
            <span>{c.name}</span>
            {where && theirs && theirs !== lane && <small>{laneLabel(theirs)}</small>}
          </button>
        ) : null;
      })}
    </div>
  );

  return (
    <div className="sheet sheet--champ" role="dialog" aria-modal="true" aria-label={champ.name} ref={ref}>
      <div className="hero">
        <ChampArt className="hero__art" champ={champ} atY={0.36} zoom={1.28} />
        <button className="icon hero__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        <div className="hero__text">
          <h1>{champ.name}</h1>
          {champ.title && <p>{champ.title}</p>}
          <FavNote pool={pool} id={champ.id} />
        </div>
      </div>

      <div className="sheet__body">
        <div className="sheet__filters">
          {lanes.length > 1 && (
            <div className="seg">
              {lanes.map((l) => (
                <button key={l} className={l === lane ? 'on' : ''} onClick={() => setLane(l)}><LaneIcon lane={l} size={16} />{laneLabel(l)}</button>
              ))}
            </div>
          )}
          <label className="rank">
            <span className="sr">Elo</span>
            <select value={rank} onChange={(e) => onRank(e.target.value as Rank)}>
              {RANKS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        </div>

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

        {standing && (
          <section>
            <h3>Tendência da vitória</h3>
            {trend.length >= 2 ? (
              <Trend points={trend} label={`Taxa de vitória de ${champ.name} em ${laneLabel(lane)}, dia a dia`} />
            ) : (
              <p className="muted note">
                {days === null ? 'Carregando o histórico…' : trend.length === 1 ? 'Só há um dia guardado para esta rota e elo. A linha aparece a partir do segundo.' : 'Ainda não há histórico guardado para esta rota e elo.'}
              </p>
            )}
          </section>
        )}

        {build ? (
          <>
            {build.lane !== lane && <p className="muted note">Sem guia para {laneLabel(lane)}: mostrando a build de {laneLabel(build.lane)}.</p>}
            <section>
              <h3>Build</h3>
              {build.tags.length > 0 && <p className="muted buildstyle">Estilo: {stylePt(build.tags).join(' · ')}</p>}
              <ol className="steps">
                <li className="buildrow buildrow--stack"><span><b>1</b>Início</span>{items(build.start)}</li>
                {build.boots.length > 0 && <li className="buildrow buildrow--stack"><span><b>2</b>Botas</span>{items(build.boots)}</li>}
                <li className="buildrow buildrow--stack"><span><b>{build.boots.length ? 3 : 2}</b>Núcleo</span>{items(build.core)}</li>
                <li className="buildrow buildrow--stack"><span><b>{build.boots.length ? 4 : 3}</b>Build completa</span>{items(build.final)}</li>
              </ol>
            </section>

            {build.situational.length > 0 ? (
              <section>
                <h3>Trocas por situação</h3>
                {build.situational.map((s, i) => (
                  <div className="buildrow" key={i}><span>{labelPt(s.label)}</span>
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
                <p className="muted hint">Quando o time inimigo tiver isso, troque o primeiro item pelo segundo.</p>
              </section>
            ) : (
              <section>
                <h3>Trocas por situação</h3>
                <p className="muted note">O guia não registra trocas por situação para esta build.</p>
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

            {build.skillOrder.length > 0 ? (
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
            ) : (
              <section>
                <h3>Ordem de habilidades</h3>
                <p className="muted note">O guia não traz a ordem de habilidades deste campeão.</p>
              </section>
            )}
          </>
        ) : (
          <p className="muted note">Ainda não há guia de build para este campeão.</p>
        )}

        <section>
          <h3 className="enemy">Fraco contra</h3>
          {weak.links.length > 0 && !weak.exact && <p className="muted note">Sem registro para {laneLabel(lane)}: estes valem para outras rotas do campeão.</p>}
          {weak.links.length > 0 ? champs(weak.links, !weak.exact) : <p className="muted note">Nenhum counter registrado para {champ.name}.</p>}
        </section>
        <section>
          <h3 className="ally">Forte contra</h3>
          {beats.length > 0 ? champs(beats.map((c) => ({ id: c.id, lane: null }))) : <p className="muted note">Nenhum guia registra {champ.name} como counter em {laneLabel(lane)}.</p>}
        </section>
        <section>
          <h3>Combina com</h3>
          {pals.links.length > 0 ? champs(pals.links, true) : <p className="muted note">Nenhuma sinergia registrada para {champ.name}.</p>}
        </section>

        {champ.source && (
          <p className="muted src">Build e matchups: <a href={champ.source} target="_blank" rel="noreferrer">guia completo no WildRiftFire</a></p>
        )}
      </div>
    </div>
  );
}
