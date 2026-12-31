import { useEffect, useMemo, useRef, useState } from 'react';
import { assetIcon, champIcon, champSplash, fmtDate, fmtPct, laneLabel, RANKS, standings } from '../data';
import { labelPt, stylePt } from '../answers';
import { linksFor, strongAgainst } from '../engine';
import { Delta } from '../components/Delta';
import { FavBox, FavNote } from '../components/Fav';
import { IconClose, LaneIcon } from '../components/Icons';
import { isFav } from '../pool/favorites';
import { cycle, useDialog, useKeys } from './keys';
import type { Champion, Lane, Link, Meta, Pool, Rank } from '../types';
import { series, type Day } from '../history';
import { Spark, TierBadge, WinBar } from './parts';

interface Props {
  meta: Meta;
  rank: Rank;
  champ: Champion;
  lane?: Lane;
  /** Favoritos do usuário: a ficha avisa quando o campeão (ou alguém dos confrontos) é um deles. */
  pool: Pool;
  days: Day[];
  /** Troca o elo do app inteiro, sem sair da ficha. */
  onRank: (rank: Rank) => void;
  onClose: () => void;
  onOpen: (id: string) => void;
}

const CLASS: Record<string, string> = { Fighter: 'Lutador', Tank: 'Tanque', Mage: 'Mago', Assassin: 'Assassino', Marksman: 'Atirador', Support: 'Suporte' };
const day = (iso: string) => fmtDate(iso).replace(/\.$/, '');

/** A ficha do campeão no desktop: a ilustração de um lado, e do outro tudo o que no celular exige rolar. */
export function Dossier({ meta, rank, champ, lane: wanted, pool, days, onRank, onClose, onOpen }: Props) {
  const lanes = useMemo(() => [...new Set<Lane>([...champ.builds.map((b) => b.lane), ...(Object.keys(champ.stats) as Lane[])])], [champ]);
  const [lane, setLane] = useState<Lane>(wanted && lanes.includes(wanted) ? wanted : lanes[0]);
  const body = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLane(wanted && lanes.includes(wanted) ? wanted : lanes[0]);
    body.current?.scrollTo(0, 0);
  }, [champ, wanted, lanes]);
  useDialog(box, body, onClose);
  useKeys(true, (key, e) => {
    if (key === 'r') setLane(cycle(lanes, lane, e.shiftKey));
    else if (key === 'e') onRank(cycle(RANKS.map((r) => r.id), rank, e.shiftKey));
  });

  // Sem guia para a rota, mostra o guia principal do campeão
  const build = champ.builds.find((b) => b.lane === lane) ?? champ.builds[0];
  const standing = standings(meta, lane, rank).get(champ.id);
  const delta = meta.deltaFrom ? standing?.stat.d : undefined;
  // Confrontos e sinergias valem para a rota selecionada; sem guia para ela, mostra o que há nas outras
  const weak = useMemo(() => linksFor(champ, lane, 'counters'), [champ, lane]);
  const pals = useMemo(() => linksFor(champ, lane, 'synergies'), [champ, lane]);
  const beats = useMemo(() => strongAgainst(meta, champ.id, lane), [meta, champ.id, lane]);
  const history = useMemo(() => series(days, rank, lane, champ.id), [days, rank, lane, champ.id]);
  const byRank = RANKS.map((r) => ({ ...r, stat: champ.stats[lane]?.[r.id] })).filter((r) => r.stat);

  const items = (slugs: string[]) => (
    <div className="items">
      {slugs.map((slug, i) => (
        <figure key={i}>
          <img src={assetIcon('items', slug)} alt="" loading="lazy" />
          <figcaption>{meta.items[slug]?.name ?? slug}</figcaption>
        </figure>
      ))}
    </div>
  );
  /** `where` mostra a rota do outro campeão quando ela não é a mesma desta ficha. */
  const faces = (links: Link[], where = false) => (
    <div className="faces">
      {links.map(({ id, lane: theirs }) => {
        const c = meta.champions[id];
        return c ? (
          <button key={`${id}:${theirs ?? ''}`} onClick={() => onOpen(id)}>
            <FavBox fav={isFav(pool, id, theirs)}><img src={champIcon(meta, c)} alt="" loading="lazy" /></FavBox>
            <span>{c.name}</span>
            {where && theirs && theirs !== lane && <small>{laneLabel(theirs)}</small>}
          </button>
        ) : null;
      })}
    </div>
  );

  return (
    <div className="dk-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dk-dos" role="dialog" aria-modal="true" aria-label={champ.name} ref={box} tabIndex={-1}>
        <div className="dk-dos__art">
          <div className="dk-dos__img" key={champ.id} style={{ backgroundImage: `url(${champSplash(champ)})` }} />
          <div className="dk-dos__name">
            <p className="eyebrow">{champ.tags.map((t) => CLASS[t] ?? t).join(' · ')}</p>
            <h1>{champ.name}</h1>
            {champ.title && <p>{champ.title}</p>}
            <FavNote pool={pool} id={champ.id} />
            {lanes.length > 1 && (
              <div className="seg">
                {lanes.map((l) => (
                  <button key={l} className={l === lane ? 'on' : ''} onClick={() => setLane(l)}><LaneIcon lane={l} size={16} />{laneLabel(l)}</button>
                ))}
              </div>
            )}
            <div className="seg dk-dos__rank" role="radiogroup" aria-label="Elo">
              {RANKS.map((r) => (
                <button key={r.id} role="radio" aria-checked={r.id === rank} className={r.id === rank ? 'on' : ''} onClick={() => onRank(r.id)}>{r.label}</button>
              ))}
            </div>
          </div>
        </div>

        <button className="icon dk-dos__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>

        <div className="dk-dos__body" ref={body}>
          {standing ? (
            <div className="dk-dos__nums">
              <div className="stats">
                <div>
                  <b><TierBadge tier={standing.tier} /></b><span>Tier · {laneLabel(lane)}</span>
                  {standing.stat.pos && <small>{standing.stat.pos}º oficial</small>}
                </div>
                <div><b>{fmtPct(standing.stat.wr)}</b><span>Vitória</span>{delta && <Delta value={delta[0]} tone what="Vitória" />}</div>
                <div><b>{fmtPct(standing.stat.pr)}</b><span>Pick</span>{delta && <Delta value={delta[1]} what="Pick" />}</div>
                <div><b>{fmtPct(standing.stat.br)}</b><span>Ban</span>{delta && <Delta value={delta[2]} what="Ban" />}</div>
              </div>
              <div className="dk-dos__side">
                {byRank.length > 1 && (
                  <div className="dk-elos">
                    <h4>Vitória por elo</h4>
                    {byRank.map((r) => (
                      <p key={r.id} className={r.id === rank ? 'on' : ''}>
                        <span>{r.label}</span>
                        <WinBar value={r.stat!.wr} />
                        <b>{fmtPct(r.stat!.wr)}</b>
                      </p>
                    ))}
                  </div>
                )}
                {history.length >= 2 && (
                  <div className="dk-trend">
                    <h4>Tendência da vitória</h4>
                    <Spark points={history} pick={(p) => p.wr} width={220} height={64} label={`Taxa de vitória de ${day(history[0].date)} a ${day(history[history.length - 1].date)}`} />
                    <p><span>{day(history[0].date)} · {fmtPct(history[0].wr)}</span><span>{day(history[history.length - 1].date)} · {fmtPct(history[history.length - 1].wr)}</span></p>
                  </div>
                )}
              </div>
              {(delta || standing.stat.pos) && (
                <p className="muted hint">
                  {delta && `Setas: variação desde ${day(meta.deltaFrom!)}. `}
                  {standing.stat.pos && 'Oficial: posição no ranking de força da rota publicado pelo jogo.'}
                </p>
              )}
            </div>
          ) : (
            <p className="muted note">Sem estatísticas oficiais em {laneLabel(lane)} neste elo.</p>
          )}

          {build ? (
            <div className="dk-dos__cols">
              {build.lane !== lane && <p className="muted note dk-dos__wide">Sem guia para {laneLabel(lane)}: mostrando a build de {laneLabel(build.lane)}.</p>}
              <section>
                <h3>Build</h3>
                {build.tags.length > 0 && <p className="muted dk-dos__style">Estilo: {stylePt(build.tags).join(' · ')}</p>}
                <ol className="dk-steps">
                  <li className="buildrow buildrow--stack"><span><b>1</b>Início</span>{items(build.start)}</li>
                  {build.boots.length > 0 && <li className="buildrow buildrow--stack"><span><b>2</b>Botas</span>{items(build.boots)}</li>}
                  <li className="buildrow buildrow--stack wide"><span><b>{build.boots.length ? 3 : 2}</b>Núcleo</span>{items(build.core)}</li>
                  <li className="buildrow buildrow--stack wide"><span><b>{build.boots.length ? 4 : 3}</b>Build completa</span>{items(build.final)}</li>
                </ol>
              </section>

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
                    {build.spells.map((sp) => (
                      <figure key={sp} className="spell">
                        <img src={assetIcon('spells', sp)} alt="" loading="lazy" />
                        <figcaption>{meta.spells[sp]?.name ?? sp}</figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
                {build.skillOrder.length > 0 && (
                  <>
                    <h3 className="dk-dos__gap">Ordem de habilidades</h3>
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
                  </>
                )}
              </section>

              {build.situational.length > 0 && (
                <section className="dk-dos__wide">
                  <h3>Trocas por situação</h3>
                  <div className="dk-swaps">
                    {build.situational.map((sw, i) => (
                      <div className="buildrow" key={i}><span>{labelPt(sw.label)}</span>
                        <div className="items items--swap">
                          {sw.items.map((slug, k) => (
                            <figure key={k}>
                              <img src={assetIcon('items', slug)} alt="" loading="lazy" />
                              <figcaption>{meta.items[slug]?.name ?? slug}</figcaption>
                            </figure>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="muted hint">Quando o time inimigo tiver isso, troque o primeiro item pelo segundo.</p>
                </section>
              )}
            </div>
          ) : (
            <p className="muted note">Ainda não há guia de build para este campeão.</p>
          )}

          <div className="dk-dos__match">
            {weak.links.length > 0 && (
              <section>
                <h3 className="enemy">Fraco contra</h3>
                {!weak.exact && <p className="muted note">Sem registro para {laneLabel(lane)}: estes valem para outras rotas do campeão.</p>}
                {faces(weak.links, !weak.exact)}
              </section>
            )}
            {beats.length > 0 && (<section><h3 className="ally">Forte contra</h3>{faces(beats.map((c) => ({ id: c.id, lane: null })))}</section>)}
            {pals.links.length > 0 && (<section><h3>Combina com</h3>{faces(pals.links, true)}</section>)}
          </div>

          {champ.source && (
            <p className="muted src">Build e matchups: <a href={champ.source} target="_blank" rel="noreferrer">guia completo no WildRiftFire</a></p>
          )}
        </div>
      </div>
    </div>
  );
}
