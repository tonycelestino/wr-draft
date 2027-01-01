import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fmtClock, goldSources, me as mine, parseAnalysis, rival as rivalOf, type GoldFrom, type Player, type Timeline } from '../../supabase/functions/matches/core';
import { ChampArt } from '../components/ChampArt';
import { IconBack, LaneIcon } from '../components/Icons';
import { Picker } from '../components/Picker';
import { assetIcon, fmtDate, laneLabel, RANKS, wrTone } from '../data';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Champion, Meta, Rank } from '../types';
import { analyze, FAILURE_TEXT, MatchError, quotaLine, useMatchQuota, type Failure } from './api';
import {
  atLane, BUILD_PT, buildView, draftView, fetchCatalog, focusPhase, headlines, lanePairs, PHASE_PT, phaseMarks, phases, series, signed, teamSum, topDamage, topSources,
  type Catalog, type DraftLink, type Phase,
} from './insight';
import { dec, Face, num, RESULT_PT, when } from './parts';
import { retrospect, type Match, type MatchData } from './stats';
import type { MatchStore } from './useMatches';
import './match-page.css';

interface Props {
  meta: Meta;
  rank: Rank;
  match: Match;
  store: MatchStore;
  /** Acabou de ser importada: a análise começa sozinha. */
  auto: boolean;
  /** Painel de tela grande: leitura de um lado, evidências em abas do outro. Sem isso, uma coluna que rola. */
  wide: boolean;
  /** Onde desenhar a janela de escolher campeão (no painel, sobre o véu). */
  wrap: (node: ReactNode) => ReactNode;
  /** Avisa quando essa janela abre ou fecha, para os atalhos do painel se calarem. */
  onOverlay: (open: boolean) => void;
  onBack: () => void;
}

type TabId = 'tempo' | 'voce' | 'time' | 'ouro' | 'draft' | 'build';
const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'tempo', label: 'Linha do tempo', icon: 'tempo' },
  { id: 'voce', label: 'Você', icon: 'escolha' },
  { id: 'time', label: 'Time', icon: 'aliados' },
  { id: 'ouro', label: 'Ouro', icon: 'ouro' },
  { id: 'draft', label: 'Draft', icon: 'draft' },
  { id: 'build', label: 'Build', icon: 'itens' },
];

const round = (v: number) => num(Math.round(v));
const minute = (t: number) => fmtClock(Math.round(t * 60));
const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : (parts[0] ?? ''));
const marks = (n: number) => (n === 0 ? 'nenhuma marca' : n === 1 ? '1 marca' : `${n} marcas`);
/** Porcentagem do Meta com vírgula, como os outros números desta página. */
const pct = (n: number) => `${dec(n, 1)}%`;

/** A diferença de um número a favor (verde) ou contra (vermelho); `tone` 'none' quando mais não é melhor nem pior. */
function Diff({ value, unit = '', tone = 'more' }: { value: number; unit?: string; tone?: 'more' | 'none' }) {
  const cls = tone === 'none' || value === 0 ? '' : value > 0 ? 'mp-good' : 'mp-bad';
  return <span className={cls}>{value > 0 ? '+' : value < 0 ? '−' : ''}{round(Math.abs(value))}{unit}</span>;
}

// ---------- Linha do tempo ----------

/** Os degraus do eixo da vantagem: redondos, no máximo cinco linhas. */
function gridStep(range: number): number {
  return [0.5, 1, 2, 2.5, 5, 10, 20].find((s) => range / s <= 5) ?? 50;
}

function TimelineTab({ data, tl, result }: { data: MatchData; tl: Timeline; result: Match['result'] }) {
  const clip = useId();
  const curve = useMemo(() => series(tl, data.duration), [tl, data.duration]);
  const parts = useMemo(() => phases(tl, data.duration, result), [tl, data.duration, result]);
  const [picked, setPicked] = useState(() => focusPhase(parts, result));
  if (!curve) return null;

  const finish = Math.max(curve.t[curve.t.length - 1], data.duration ? data.duration / 60 : 0, 1);
  const high = Math.max(0, ...curve.v);
  const low = Math.min(0, ...curve.v);
  // Folga para o número do pico caber em cima da curva e o do fundo, embaixo
  const room = (on: boolean) => Math.max(0.5, (high - low) * (on ? 0.24 : 0.1));
  const top = high + room(high > 0);
  const bottom = low - room(low < 0);
  const x = (t: number) => (t / finish) * 100;
  const y = (v: number) => ((top - v) / (top - bottom)) * 100;
  const path = curve.t.map((t, i) => `${i ? 'L' : 'M'}${(x(t) * 10).toFixed(1)} ${y(curve.v[i]).toFixed(2)}`).join(' ');
  const area = `${path} L${(x(curve.t[curve.t.length - 1]) * 10).toFixed(1)} ${y(0).toFixed(2)} L0 ${y(0).toFixed(2)} Z`;
  const step = gridStep(top - bottom);
  const grid: number[] = [];
  for (let v = Math.ceil(bottom / step) * step; v <= top; v += step) if (Math.abs(v) > 1e-9 && y(v) > 12 && y(v) < 97) grid.push(Math.round(v * 10) / 10);
  const every = finish > 12 ? 5 : 2;
  const ticks: number[] = [];
  // O último degrau some quando encosta no fim da partida, que já tem o seu rótulo
  for (let t = every; t < finish * 0.93; t += every) ticks.push(t);

  // Os dois pontos com número escrito: o mais distante do zero e o fim
  let far = 1;
  curve.v.forEach((v, i) => {
    if (i && Math.abs(v) > Math.abs(curve.v[far])) far = i;
  });
  const end = curve.v.length - 1;
  const tags = far === end ? [end] : [far, end];

  const phase: Phase | undefined = parts[picked];
  const inside = phase ? phaseMarks(phase, tl, picked === parts.length - 1) : null;
  const ends = phase ? (picked === parts.length - 1 ? 'ao fim' : `a ${minute(phase.to)}`) : '';
  const summary = `Vantagem de ouro do seu time por minuto. ${parts.map((p) => `${PHASE_PT[p.kind]} de ${minute(p.from)} a ${minute(p.to)}: de ${signed(p.start)} para ${signed(p.end)} mil`).join('. ')}.`;

  return (
    <div className="mp-tempo">
      <div className="mp-tl">
        <div className="mp-tl__gut" aria-hidden="true">
          <div>Vantagem<br />de ouro</div>
          <div>Objetivos</div>
          <div>Abates</div>
        </div>
        <div className="mp-tl__main">
          <div className="mp-tl__stage" role="img" aria-label={summary}>
            <div className="mp-tl__plot">
              {ticks.map((t) => <i key={t} className="mp-tl__v" style={{ left: `${x(t)}%` }} />)}
              {grid.map((v) => (
                <i key={v} className="mp-tl__grid" style={{ top: `${y(v)}%` }}><span>{signed(v)} mil</span></i>
              ))}
              <i className="mp-tl__zero" style={{ top: `${y(0)}%` }} />
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <clipPath id={`${clip}u`}><rect x="0" y="0" width="1000" height={y(0)} /></clipPath>
                  <clipPath id={`${clip}d`}><rect x="0" y={y(0)} width="1000" height={100 - y(0)} /></clipPath>
                </defs>
                <path className="mp-tl__area ally" d={area} clipPath={`url(#${clip}u)`} />
                <path className="mp-tl__area enemy" d={area} clipPath={`url(#${clip}d)`} />
                <path className="mp-tl__line ally" d={path} clipPath={`url(#${clip}u)`} />
                <path className="mp-tl__line enemy" d={path} clipPath={`url(#${clip}d)`} />
              </svg>
              {tags.map((i) => (
                <span key={i} className={`mp-tl__tag ${curve.v[i] < 0 ? 'enemy under' : 'ally'} ${x(curve.t[i]) > 88 ? 'left' : ''}`} style={{ left: `${x(curve.t[i])}%`, top: `${y(curve.v[i])}%` }}>
                  <i />
                  <b>{signed(curve.v[i])}</b>
                </span>
              ))}
            </div>
            <div className="mp-tl__lane">
              {tl.allyObjectives.map((s, i) => <i key={`a${i}`} className="mp-mk mp-mk--o ally" style={{ left: `${x(s / 60)}%` }} />)}
              {tl.enemyObjectives.map((s, i) => <i key={`e${i}`} className="mp-mk mp-mk--o enemy" style={{ left: `${x(s / 60)}%` }} />)}
            </div>
            <div className="mp-tl__lane">
              {tl.allyKills.map((s, i) => <i key={`a${i}`} className="mp-mk mp-mk--k ally" style={{ left: `${x(s / 60)}%` }} />)}
              {tl.enemyKills.map((s, i) => <i key={`e${i}`} className="mp-mk mp-mk--k enemy" style={{ left: `${x(s / 60)}%` }} />)}
            </div>
            {phase && <i className="mp-tl__band" style={{ left: `${x(phase.from)}%`, width: `${x(phase.to) - x(phase.from)}%` }} />}
          </div>
          <div className="mp-tl__axis" aria-hidden="true">
            <span style={{ left: 0 }}>0</span>
            {ticks.map((t) => <span key={t} style={{ left: `${x(t)}%` }}>{t}</span>)}
            <span className="end">{data.duration ? fmtClock(data.duration) : `${Math.round(finish)} min`}</span>
          </div>
          {parts.length > 0 && (
            <div className="mp-tl__segs" role="group" aria-label="Trechos da partida">
              {parts.map((p, i) => (
                <button key={i} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)} style={{ flex: `${Math.max(p.to - p.from, finish * 0.13)} 1 0%` }}>
                  <b>{PHASE_PT[p.kind]}</b>
                  <span>{minute(p.from)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {phase && inside && (
        <div className="mp-phase" aria-live="polite">
          <p className="mp-eyebrow">{PHASE_PT[phase.kind]} · de {minute(phase.from)} {ends}</p>
          <p className="mp-phase__title">
            {phase.trend === 'flat' ? `Entre ${signed(phase.low)} e ${signed(phase.high)} mil de vantagem` : `De ${signed(phase.start)} para ${signed(phase.end)} mil de vantagem`}
          </p>
          <p className="mp-phase__text">
            {inside.allyKills + inside.enemyKills ? `No gráfico, ${marks(inside.allyKills)} de abate do seu time e ${marks(inside.enemyKills).replace(/ marcas?$/, '')} do inimigo. ` : 'Nenhuma marca de abate neste trecho. '}
            {inside.allyObjectives.length + inside.enemyObjectives.length
              ? `Objetivos: ${[
                  inside.allyObjectives.length ? `seu time aos ${list(inside.allyObjectives.map(fmtClock))}` : '',
                  inside.enemyObjectives.length ? `inimigo aos ${list(inside.enemyObjectives.map(fmtClock))}` : '',
                ].filter(Boolean).join('; ')}.`
              : 'Nenhum objetivo neste trecho.'}
            {picked === parts.length - 1 && data.duration ? ` A partida terminou aos ${fmtClock(data.duration)}, em ${RESULT_PT[result].toLowerCase()}.` : ''}
          </p>
        </div>
      )}

      <p className="mp-fine">
        <span className="mp-legend">
          <span><i className="mp-mk mp-mk--o ally" /><i className="mp-mk mp-mk--o enemy" /> objetivo</span>
          <span><i className="mp-mk mp-mk--k ally" /><i className="mp-mk mp-mk--k enemy" /> marca de abate</span>
          <span className="ally">seu time</span>
          <span className="enemy">inimigo</span>
        </span>
        {(tl.allyKills.length !== data.allyKills || tl.enemyKills.length !== data.enemyKills) &&
          `O gráfico traz ${tl.allyKills.length} e ${tl.enemyKills.length} marcas de abate; o placar, ${data.allyKills} e ${data.enemyKills} abates. As marcas não contam cada abate. `}
        Os objetivos vêm do print sem o tipo (dragão, arauto ou barão).
      </p>
    </div>
  );
}

// ---------- Você ----------

function YouTab({ meta, rank, match, data, store }: { meta: Meta; rank: Rank; match: Match; data: MatchData; store: MatchStore }) {
  const you = mine(data);
  const foe = rivalOf(data);
  const champ = match.champion ? meta.champions[match.champion] : null;
  const past = useMemo(() => retrospect(store.matches).champions.find((c) => c.champion === match.champion) ?? null, [store.matches, match.champion]);
  if (!you) return <p className="mp-lead">A leitura não marcou qual dos dez jogadores é você nesta partida.</p>;

  const foeName = (foe?.champion && meta.champions[foe.champion]?.name) || 'a sua rota';
  const jungle = you.lane === 'jungle';
  const rows: { label: string; a: ReactNode; b: ReactNode; diff: ReactNode }[] = [];
  const add = (label: string, a: number | null | undefined, b: number | null | undefined, opt: { unit?: string; tone?: 'more' | 'none'; points?: boolean } = {}) => {
    if (a === null || a === undefined || !foe || b === null || b === undefined) return;
    rows.push({ label, a: `${round(a)}${opt.unit ?? ''}`, b: `${round(b)}${opt.unit ?? ''}`, diff: <Diff value={a - b} tone={opt.tone} unit={opt.points ? ' pontos' : ''} /> });
  };
  if (foe) rows.push({ label: 'KDA', a: `${you.kills} / ${you.deaths} / ${you.assists}`, b: `${foe.kills} / ${foe.deaths} / ${foe.assists}`, diff: '' });
  add('Ouro total', you.gold, foe?.gold);
  const source: [keyof GoldFrom, string][] = jungle ? [['monsters', 'Ouro de monstros'], ['turrets', 'Ouro de torres']] : [['minions', 'Ouro de tropas'], ['turrets', 'Ouro de torres']];
  for (const [key, label] of source) add(label, you.from?.[key], foe?.from?.[key]);
  add('Dano causado', you.damage, foe?.damage);
  add('Dano recebido', you.taken, foe?.taken, { tone: 'none' });
  add('Cura e escudos', you.heal, foe?.heal);
  add('Participação em lutas', you.fight, foe?.fight, { unit: '%', points: true });

  const stat = champ && champ.stats[you.lane]?.[rank];
  const tier = champ?.builds.find((b) => b.lane === you.lane)?.tier;
  const kda = (you.kills + you.assists) / Math.max(1, you.deaths);
  return (
    <>
      <p className="mp-lead">
        {foe ? `Você contra ${foeName}, quem jogou do outro lado da sua rota.` : 'Sem um jogador do outro lado na sua rota para comparar.'}
        {you.goldPct !== null && you.damagePct !== null && ` Você ficou com ${round(you.goldPct)}% do ouro e fez ${round(you.damagePct)}% do dano do seu time.`}
      </p>
      <div className="mp-split">
      {rows.length > 0 && (
        <div className="mp-scrollx">
          <table className="mp-t">
            <thead>
              <tr><th scope="col">Métrica</th><th scope="col" className="r ally">Você</th><th scope="col" className="r enemy">{foeName}</th><th scope="col" className="r">Diferença</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}><th scope="row">{r.label}</th><td className="mp-num r">{r.a}</td><td className="mp-num r">{r.b}</td><td className="mp-num r">{r.diff}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mp-cards mp-cards--2">
        <div className="mp-card">
          <h3>Seu histórico{champ ? ` com ${champ.name}` : ''}</h3>
          {past && past.games > 1 ? (
            <p>
              {past.games} partidas no arquivo: {past.wins} {past.wins === 1 ? 'vitória' : 'vitórias'} e KDA médio de {dec(past.kda, 2)}. Nesta partida o seu KDA foi {dec(kda, 2)} e o ouro, {num(you.gold)} (média de {num(past.gold)}).
            </p>
          ) : (
            <p>{champ ? `Esta é a única partida com ${champ.name} no seu arquivo. Com mais partidas, a comparação aparece aqui.` : 'Escolha o campeão desta partida para comparar com as outras do arquivo.'}</p>
          )}
        </div>
        <div className="mp-card">
          <h3>No Meta · {RANKS.find((r) => r.id === rank)?.label}</h3>
          {champ && stat ? (
            <p>
              {champ.name} {atLane(you.lane)}: <b className={wrTone(stat.wr) === 'up' ? 'mp-good' : wrTone(stat.wr) === 'down' ? 'mp-bad' : ''}>{pct(stat.wr)}</b> de vitória, {pct(stat.pr)} de escolha e {pct(stat.br)} de ban{tier ? `. Tier ${tier} no guia.` : '.'}
            </p>
          ) : (
            <p>{champ ? `O Meta de hoje não traz números de ${champ.name} ${atLane(you.lane)}.` : 'Sem campeão reconhecido, não há o que buscar no Meta.'}</p>
          )}
        </div>
      </div>
      </div>
    </>
  );
}

// ---------- Time ----------

function TeamTab({ meta, data, onFace }: { meta: Meta; data: MatchData; onFace: (index: number) => void }) {
  const pairs = useMemo(() => lanePairs(data), [data]);
  const name = (p: Player | null) => (p?.champion && meta.champions[p.champion]?.name) || (p ? laneLabel(p.lane) : '');
  const ally = teamSum(data, 'ally');
  const enemy = teamSum(data, 'enemy');
  const damage = ally.damage !== null && enemy.damage !== null;
  const known = pairs.filter((p) => p.goldDiff !== null);
  const best = known.length ? known.reduce((a, b) => (b.goldDiff! > a.goldDiff! ? b : a)) : null;
  const worst = known.length ? known.reduce((a, b) => (b.goldDiff! < a.goldDiff! ? b : a)) : null;
  const mostA = topDamage(data, 'ally');
  const mostE = topDamage(data, 'enemy');
  const cell = (p: Player | null, index: number, side: 'ally' | 'enemy') =>
    p ? (
      <span className={`mp-who mp-who--${side} ${p.me ? 'me' : ''}`}>
        <button type="button" className="mp-who__face" onClick={() => onFace(index)} aria-label={`Trocar o campeão: ${p.champion ? meta.champions[p.champion]?.name : 'não reconhecido'}`}>
          <Face meta={meta} id={p.champion} size={32} />
        </button>
        <span>
          <b>{name(p)}{p.badge && <i className="mt-tag mt-tag--badge">{p.badge.toUpperCase()}</i>}</b>
          <small>{p.kills} / {p.deaths} / {p.assists}</small>
        </span>
      </span>
    ) : null;
  return (
    <>
      <div className="mp-scrollx">
        <table className="mp-t mp-t--two">
          <thead>
            <tr>
              <th scope="col" className="ally">Seu time</th><th scope="col" className="r">Ouro</th>{damage && <th scope="col" className="r mp-x">Dano</th>}
              <th scope="col" className="c">Rota</th>
              {damage && <th scope="col" className="mp-x">Dano</th>}<th scope="col">Ouro</th><th scope="col" className="r enemy">Inimigo</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map((p) => (
              <tr key={p.lane} className={p.ally?.me ? 'me' : ''}>
                <td>{cell(p.ally, p.allyIndex, 'ally')}</td>
                <td className="mp-num r">{p.ally ? num(p.ally.gold) : ''}</td>
                {damage && <td className="mp-num r mp-x">{p.ally?.damage != null ? num(p.ally.damage) : ''}</td>}
                <td className="c mp-lane">
                  <LaneIcon lane={p.lane} size={18} />
                  {p.goldDiff !== null && <small><Diff value={p.goldDiff} /></small>}
                </td>
                {damage && <td className="mp-num mp-x">{p.enemy?.damage != null ? num(p.enemy.damage) : ''}</td>}
                <td className="mp-num">{p.enemy ? num(p.enemy.gold) : ''}</td>
                <td>{cell(p.enemy, p.enemyIndex, 'enemy')}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{ally.kills} / {ally.deaths} / {ally.assists}</th>
              <td className="mp-num r">{num(ally.gold)}</td>
              {damage && <td className="mp-num r mp-x">{num(ally.damage ?? 0)}</td>}
              <td className="c"><small><Diff value={ally.gold - enemy.gold} /></small></td>
              {damage && <td className="mp-num mp-x">{num(enemy.damage ?? 0)}</td>}
              <td className="mp-num">{num(enemy.gold)}</td>
              <th scope="row" className="r">{enemy.kills} / {enemy.deaths} / {enemy.assists}</th>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mp-fine">No meio, a diferença de ouro de cada rota. Toque em um retrato para trocar o campeão.</p>
      <div className="mp-cards mp-cards--3">
        {best && best.goldDiff! > 0 && (
          <div className="mp-card">
            <h3>Rota que mais rendeu</h3>
            <p>{laneLabel(best.lane)}: {name(best.ally)} terminou com {num(best.goldDiff!)} de ouro a mais que {name(best.enemy)}.</p>
          </div>
        )}
        {worst && worst.goldDiff! < 0 && (
          <div className="mp-card">
            <h3>Rota que mais cedeu</h3>
            <p>{laneLabel(worst.lane)}: {name(worst.ally)} terminou com {num(-worst.goldDiff!)} de ouro a menos que {name(worst.enemy)}.</p>
          </div>
        )}
        {mostA && mostE && (
          <div className="mp-card">
            <h3>Quem fez o dano</h3>
            <p>{name(mostA.player)} fez {Math.round(mostA.share)}% do dano do seu time. Do outro lado, {name(mostE.player)} fez {Math.round(mostE.share)}%.</p>
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Ouro ----------

const SOURCES: [keyof GoldFrom, string][] = [['kills', 'Abates'], ['minions', 'Tropas'], ['monsters', 'Monstros'], ['turrets', 'Torres']];

function GoldTab({ meta, data }: { meta: Meta; data: MatchData }) {
  const sources = goldSources(data);
  const tops = topSources(data);
  if (!sources || !tops) return null;
  const peak = Math.max(1, ...SOURCES.flatMap(([k]) => [sources[k].ally, sources[k].enemy]));
  const [gapKey, gapLabel] = SOURCES.reduce((a, b) => (Math.abs(sources[b[0]].diff) > Math.abs(sources[a[0]].diff) ? b : a));
  const gap = sources[gapKey].diff;
  const name = (p: Player) => (p.champion && meta.champions[p.champion]?.name) || laneLabel(p.lane);
  return (
    <>
      <p className="mp-lead">
        De onde veio o ouro de cada time.
        {gap !== 0 && ` A maior diferença está em ${gapLabel.toLowerCase()}: ${num(Math.abs(gap))} a mais para o ${gap > 0 ? 'seu time' : 'inimigo'}.`}
      </p>
      <div className="mp-srcs">
        {SOURCES.map(([key, label]) => (
          <div key={key} className={`mp-src ${key === gapKey && gap !== 0 ? 'on' : ''}`}>
            <span className="mp-src__label">{label}</span>
            <span className="mp-src__bars">
              <span className="ally"><i style={{ width: `${(sources[key].ally / peak) * 100}%` }} /><b className="mp-num">{num(sources[key].ally)}</b></span>
              <span className="enemy"><i style={{ width: `${(sources[key].enemy / peak) * 100}%` }} /><b className="mp-num">{num(sources[key].enemy)}</b></span>
            </span>
            <span className="mp-src__top">
              <span><Face meta={meta} id={tops[key].ally.champion} size={22} /> {name(tops[key].ally)} <b className="mp-num">{num(tops[key].ally.from?.[key] ?? 0)}</b></span>
              <span><Face meta={meta} id={tops[key].enemy.champion} size={22} /> {name(tops[key].enemy)} <b className="mp-num">{num(tops[key].enemy.from?.[key] ?? 0)}</b></span>
            </span>
          </div>
        ))}
      </div>
      <p className="mp-fine">
        Junto de cada fonte, o jogador de cada time que mais tirou ouro dela.
        {data.timeline && ` Ouro final: ${num(data.timeline.allyGold)} do seu time e ${num(data.timeline.enemyGold)} do inimigo.`}
      </p>
    </>
  );
}

// ---------- Draft ----------

const LINK_PT: Record<DraftLink['kind'], string> = { synergy: 'sinergia', edge: 'vantagem', threat: 'risco' };

function DraftTab({ meta, rank, data }: { meta: Meta; rank: Rank; data: MatchData }) {
  const view = useMemo(() => draftView(meta, rank, data), [meta, rank, data]);
  const elo = RANKS.find((r) => r.id === rank)?.label ?? '';
  const side = (c: Champion | null, team: 'ally' | 'enemy') => (
    <span className={`mp-who mp-who--${team}`}>
      <Face meta={meta} id={c?.id ?? null} size={28} />
      <span><b>{c?.name ?? 'Não reconhecido'}</b></span>
    </span>
  );
  const wr = (v: number | null) => (v === null ? <span className="mp-dim">sem número</span> : <span className={wrTone(v) === 'up' ? 'mp-good' : wrTone(v) === 'down' ? 'mp-bad' : ''}>{pct(v)}</span>);
  return (
    <>
      <p className="mp-lead">
        A taxa de vitória de cada campeão na rota em que jogou, no elo {elo}.
        {view.allyWr !== null && view.enemyWr !== null && ` Média de quem tem número: ${pct(view.allyWr)} no seu time (${view.allyKnown} de 5) e ${pct(view.enemyWr)} no inimigo (${view.enemyKnown} de 5).`}
      </p>
      <div className="mp-scrollx">
        <table className="mp-t mp-t--two mp-t--draft">
          <thead>
            <tr>
              <th scope="col" className="ally">Seu time</th><th scope="col" className="r">Vitória</th><th scope="col" className="c">Tier</th>
              <th scope="col" className="c">Rota</th>
              <th scope="col" className="c">Tier</th><th scope="col">Vitória</th><th scope="col" className="r enemy">Inimigo</th>
            </tr>
          </thead>
          <tbody>
            {view.lines.map((l) => (
              <tr key={l.lane} className={l.me ? 'me' : ''}>
                <td>{side(l.ally.champion, 'ally')}</td>
                <td className="mp-num r">{wr(l.ally.wr)}</td>
                <td className="mp-num c">{l.ally.tier ?? ''}</td>
                <td className="c mp-lane"><LaneIcon lane={l.lane} size={18} /></td>
                <td className="mp-num c">{l.enemy.tier ?? ''}</td>
                <td className="mp-num">{wr(l.enemy.wr)}</td>
                <td>{side(l.enemy.champion, 'enemy')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="mp-h3">O que o Meta registra entre estes campeões</h3>
      {view.links.length ? (
        <ul className="mp-links">
          {view.links.map((l, i) => (
            <li key={i}>
              <span className={`mp-tag mp-tag--${l.kind}`}>{LINK_PT[l.kind]}</span>
              <p>
                {l.kind === 'synergy'
                  ? `${l.a.name} e ${l.b.name} combinam (${laneLabel(l.aLane)} e ${laneLabel(l.bLane)}).`
                  : l.kind === 'edge'
                    ? `${l.a.name}, do seu time, é counter de ${l.b.name} (${laneLabel(l.bLane)}).`
                    : `${l.a.name}, do inimigo, é counter de ${l.b.name} (${laneLabel(l.bLane)}).`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mp-fine">Nenhuma sinergia e nenhum counter registrado entre estes dez campeões nas rotas em que jogaram.</p>
      )}
      <p className="mp-fine">Os números são do Meta de hoje ({fmtDate(meta.statsDate)}), não do dia da partida.</p>
    </>
  );
}

// ---------- Build ----------

function BuildTab({ meta, match, data }: { meta: Meta; match: Match; data: MatchData }) {
  const [cat, setCat] = useState<Catalog | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetchCatalog().then((c) => alive && setCat(c));
    return () => {
      alive = false;
    };
  }, []);
  const you = mine(data);
  const lane = you?.lane ?? match.lane;
  const view = useMemo(() => buildView(meta, cat ?? null, data.items, match.champion, lane), [meta, cat, data.items, match.champion, lane]);
  const champ = match.champion ? meta.champions[match.champion] : null;
  const label = (slug: string) => cat?.[slug]?.name ?? meta.items[slug]?.name ?? slug;
  return (
    <>
      <p className="mp-lead">
        {champ && view.guideLane
          ? `Seu inventário no fim da partida contra o guia de ${champ.name} ${atLane(view.guideLane)}${view.tier ? `, tier ${view.tier} no Meta` : ''}.${view.exact ? '' : ` O Meta não tem guia de ${champ.name} para a rota em que você jogou.`}`
          : 'Seu inventário no fim da partida. Sem guia do Meta para comparar.'}
        {view.coreSize > 0 && cat && ` Você fechou ${view.coreHave} de ${view.coreSize} itens do núcleo.`}
      </p>
      <ul className="mp-items">
        {view.lines.map((l, i) => (
          <li key={i} className={`mp-item mp-item--${l.role}`}>
            {l.slug && l.img ? <img src={assetIcon('items', l.slug)} alt="" width="42" height="42" loading="lazy" /> : <span className="mp-item__none" aria-hidden="true" />}
            <b>{l.name}</b>
            <span>{l.cost !== null ? `${num(l.cost)} de ouro` : ''}</span>
            {cat && <em>{BUILD_PT[l.role]}{l.towards ? ` de ${label(l.towards)}` : ''}</em>}
          </li>
        ))}
      </ul>
      {view.missing.length > 0 && (
        <>
          <h3 className="mp-h3">Do núcleo do guia, não apareceu</h3>
          <ul className="mp-items mp-items--miss">
            {view.missing.map((slug) => (
              <li key={slug} className="mp-item">
                {cat?.[slug]?.img ? <img src={assetIcon('items', slug)} alt="" width="42" height="42" loading="lazy" /> : <span className="mp-item__none" aria-hidden="true" />}
                <b>{label(slug)}</b>
                <span>{cat?.[slug]?.cost ? `${num(cat[slug].cost!)} de ouro` : ''}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mp-fine">
        {cat === null && 'Não deu para abrir o catálogo de itens agora: os itens ficam sem ícone e sem comparação. '}
        {view.total > 0 && `${num(view.total)} de ouro em itens no fim. `}
        O print mostra o inventário do fim da partida, não a ordem de compra. O guia é o do Meta de hoje.
      </p>
    </>
  );
}

// ---------- A página ----------

/** Uma partida da Central: o resumo no topo, a leitura da IA e as evidências que o app calcula dos mesmos números. */
export function MatchPage({ meta, rank, match, store, auto, wide, wrap, onOverlay, onBack }: Props) {
  const data = match.data;
  const you = data ? mine(data) : null;
  const champ = match.champion ? meta.champions[match.champion] : null;
  const quota = useMatchQuota();
  const [state, setState] = useState<'idle' | 'busy' | Failure>('idle');
  const [picking, setPicking] = useState<number | 'me' | null>(null);
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState('');
  const started = useRef(false);
  const tabs = useMemo(
    () => TABS.filter((t) => (t.id === 'tempo' ? !!data?.timeline?.lead.length : t.id === 'ouro' ? !!data && !!goldSources(data) : t.id === 'build' ? !!data?.items.length : !!data)),
    [data],
  );
  const [tab, setTab] = useState<TabId>(() => tabs[0]?.id ?? 'voce');
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const uid = useId();

  // Antes de a janela aparecer na tela: senão, um atalho apertado nesse intervalo troca de sala com ela aberta
  useLayoutEffect(() => {
    onOverlay(picking !== null);
    return () => onOverlay(false);
  }, [picking, onOverlay]);

  // Esc volta para a lista, a não ser que haja uma janela aberta por cima (escolher campeão, atalhos, perfil): aí ele é dela
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const run = useCallback(() => {
    setState('busy');
    analyze(match.id).then(
      (text) => {
        store.setAnalysis(match.id, text);
        setState('idle');
      },
      (err) => setState(err instanceof MatchError ? err.reason : 'error'),
    );
  }, [match.id, store]);

  // Partida recém-importada: a análise é o motivo de ela estar aqui
  useEffect(() => {
    if (auto && data && !match.analysis && !started.current) {
      started.current = true;
      run();
    }
  }, [auto, data, match.analysis, run]);

  const analysis = useMemo(() => (match.analysis ? parseAnalysis(match.analysis) : null), [match.analysis]);
  const heads = useMemo(() => (data ? headlines(data) : []), [data]);

  const setChampion = (id: string) => {
    const target = picking;
    setPicking(null);
    if (target === null) return;
    const players = data?.players.map((p, i) => ((target === 'me' ? p.me : i === target) ? { ...p, champion: id } : p));
    const isMe = !data || target === 'me' || !!data.players[target]?.me;
    store.update({ ...match, champion: isMe ? id : match.champion, data: data && players ? { ...data, players } : data }).then(
      () => setTrouble(''),
      () => setTrouble('Não deu para salvar a troca. Confira a conexão e tente de novo.'),
    );
  };
  const erase = () => store.remove(match.id).then(onBack, () => setTrouble('Não deu para apagar agora. Confira a conexão e tente de novo.'));

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || !current) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(current) + step + tabs.length) % tabs.length];
    setTab(next.id);
    document.getElementById(`${uid}-${next.id}`)?.focus();
  };

  const body = (id: TabId) =>
    !data ? null
    : id === 'tempo' ? (data.timeline && <TimelineTab data={data} tl={data.timeline} result={match.result} />)
    : id === 'voce' ? <YouTab meta={meta} rank={rank} match={match} data={data} store={store} />
    : id === 'time' ? <TeamTab meta={meta} data={data} onFace={setPicking} />
    : id === 'ouro' ? <GoldTab meta={meta} data={data} />
    : id === 'draft' ? <DraftTab meta={meta} rank={rank} data={data} />
    : <BuildTab meta={meta} match={match} data={data} />;

  const title = champ ? (match.lane ? `${champ.name} ${atLane(match.lane)}` : champ.name) : 'Partida';
  const eraser = (
    <div className="mp-erase">
      {asking ? (
        <>
          <span>Apagar esta partida da Central?</span>
          <button className="link mt-danger" onClick={erase}>Apagar</button>
          <button className="link" onClick={() => setAsking(false)}>Manter</button>
        </>
      ) : (
        <button className="link" onClick={() => setAsking(true)}>Apagar partida</button>
      )}
    </div>
  );

  return (
    <article className={`mp ${wide ? 'mp--wide' : ''}`} aria-label={`Partida: ${champ?.name ?? 'campeão não reconhecido'}, ${RESULT_PT[match.result]}`}>
      <header className="mp-hero">
        {champ && <ChampArt className="mp-hero__art" champ={champ} atX={wide ? 0.62 : 0.5} atY={wide ? 0.42 : 0.3} />}
        <button className="mp-back" onClick={onBack} aria-label="Voltar para a Central de Partidas"><IconBack /></button>
        <div className="mp-hero__text">
          <p className={`mp-eyebrow mt-result--${match.result}`}>
            {RESULT_PT[match.result]}{data?.mode && /rank/i.test(data.mode) ? ' · Ranqueada' : ''}{data?.duration ? ` · ${fmtClock(data.duration)}` : ''}
          </p>
          <h1>{title}</h1>
          <p className="mp-hero__sub">
            {match.kills} / {match.deaths} / {match.assists} · {num(match.gold)} de ouro{match.badge ? ` · ${match.badge.toUpperCase()}` : ''} · {when(match)}
          </p>
        </div>
        {data && (
          <div className="mp-hero__side">
            <div className="mp-lineup" aria-label="Os dois times">
              {data.players.map((p, i) => p.team === 'ally' && <span key={i} className={p.me ? 'me' : ''}><Face meta={meta} id={p.champion} size={30} /></span>)}
              <em>VS</em>
              {data.players.map((p, i) => p.team === 'enemy' && <span key={i} className="enemy"><Face meta={meta} id={p.champion} size={30} /></span>)}
            </div>
            <dl className="mp-stats">
              {heads.map((h) => (
                <div key={h.label}>
                  <dt>{h.label}</dt>
                  <dd className={h.tone ? `mp-${h.tone}` : ''}>{h.pair ? <><span className="ally">{h.pair[0]}</span> a <span className="enemy">{h.pair[1]}</span></> : h.value}</dd>
                  <dd className="note">{h.note}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </header>

      <div className={`mp-cols ${data ? '' : 'mp-cols--solo'}`}>
        <section className="mp-panel mp-read" aria-labelledby={`${uid}-read`}>
          <div className="mp-panel__head">
            <h2 id={`${uid}-read`}><Icon name="visao" size={18} /> Leitura</h2>
            {data && analysis && <span className="muted">escrita por IA</span>}
          </div>
          <div className="mp-scroll">
            {trouble && <p className="notice">{trouble}</p>}
            {!champ && (
              <p className="notice">O campeão desta partida não foi reconhecido. <button className="link" onClick={() => setPicking(you ? 'me' : 0)}>Escolher campeão</button></p>
            )}
            {!data ? (
              <p className="mp-lead">
                Esta partida veio da lista de histórico, que só traz o seu placar. Para ver o placar completo, as evidências e a análise, importe os prints de detalhe dela: o app junta os dois.
              </p>
            ) : analysis ? (
              <>
                <h3 className="mp-h3">Observações</h3>
                <ol className="mp-notes">{analysis.notes.map((l, i) => <li key={i}><b>{i + 1}</b><p>{l}</p></li>)}</ol>
                <h3 className="mp-h3"><Icon name="objetivo" size={16} /> Na próxima partida</h3>
                <ol className="mp-notes mp-notes--plan">{analysis.actions.map((l, i) => <li key={i}><b>{i + 1}</b><p>{l}</p></li>)}</ol>
                <p className="mp-fine">Análise escrita por IA a partir dos números desta partida. Ela não viu o jogo: confira com o que você lembra.</p>
              </>
            ) : match.analysis ? (
              <div className="mp-raw">{match.analysis.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l.replace(/\*\*/g, '')}</p>)}</div>
            ) : state === 'busy' ? (
              <p className="plan__wait mp-lead">Analisando a partida… leva cerca de 15 segundos.</p>
            ) : (
              <div className="mp-ask">
                {state !== 'idle' && <p className="notice">{state === 'error' ? 'A análise falhou. Tente de novo.' : FAILURE_TEXT[state]}</p>}
                <p className="mp-lead">Três observações com os números desta partida e duas ações para o próximo jogo.</p>
                <button className="btn" onClick={run} disabled={!you || quota?.analysis.left === 0}><span>Analisar partida</span></button>
                {quota && <p className={`quota ${quota.analysis.left ? '' : 'quota--out'}`}>{quotaLine(quota.analysis, ['análise', 'análises'])}</p>}
              </div>
            )}
            {(wide || !data) && eraser}
          </div>
        </section>

        {data && wide && current && (
          <section className="mp-panel mp-proof" aria-label="Evidências">
            <div className="mp-tabs" role="tablist" aria-label="Evidências" onKeyDown={onTabKey}>
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" id={`${uid}-${t.id}`} aria-selected={t.id === current.id} aria-controls={`${uid}-panel`} tabIndex={t.id === current.id ? 0 : -1} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mp-scroll" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${current.id}`} key={current.id}>
              {body(current.id)}
            </div>
          </section>
        )}

        {data && !wide && tabs.map((t) => (
          <section key={t.id} className="mp-panel" aria-labelledby={`${uid}-${t.id}`}>
            <div className="mp-panel__head"><h2 id={`${uid}-${t.id}`}><Icon name={t.icon} size={18} /> {t.label}</h2></div>
            {body(t.id)}
          </section>
        ))}
        {data && !wide && eraser}
      </div>

      {picking !== null && wrap(<Picker meta={meta} rank={rank} title="Qual campeão?" taken={NONE} onPick={setChampion} onClose={() => setPicking(null)} />)}
    </article>
  );
}

const NONE: string[] = [];
