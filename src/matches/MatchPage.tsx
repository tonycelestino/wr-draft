import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fmtClock, goldSources, me as mine, OBJECTIVE_PT, parseAnalysis, type Player, type Timeline } from '../../supabase/functions/matches/core';
import { ChampArt } from '../components/ChampArt';
import { IconBack, LaneIcon } from '../components/Icons';
import { Picker } from '../components/Picker';
import { assetIcon, fmtBar } from '../data';
import { forecastOf } from '../forecast';
import { useForecasts } from '../useForecasts';
import { PlanPart } from './PlanPart';
import { usePlan, type PlanState } from './usePlan';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Champion, Meta, Rank } from '../types';
import type { Claim } from '../../supabase/functions/matches/reading';
import { analyze, MatchError, quotaLine, useMatchQuota, type Failure, type Redo } from './api';
import { ExportReport } from './ExportReport';
import { buildView, chartFrame, draftView, fetchCatalog, focusPhase, hasKinds, headlines, lanePairs, objectives, PHASE_PT, phaseMarks, phases, series, signed, teamSum, topSources, type Catalog, type Phase } from './insight';
import { Face, num, RESULT_PT } from './parts';
import { Claims, ReadingTabs, ReadingView, readingFailure, type Part } from './Reading';
import {
  AI_NOTE, ASK_LEAD, buildFine, buildLead, buildRole, diffText, draftFine, draftLead, EVIDENCE_PT, goldFine, goldGap, goldLead, historyText, historyTitle, killMarksNote, LINK_PT, linkText, matchEyebrow, matchSub,
  matchTitle, metaRuns, metaTitle, minute, nameOf, NO_LINKS, objectivesNote, OLD_NOTE, pct, phaseText, phaseTitle, phaseWhen, READING_WAIT, rivalName, SOURCES, teamCards, wrClass, youLead, youRows,
} from './phrases';
import { retrospect, type Match, type MatchData } from './stats';
import type { MatchStore } from './useMatches';
import './match-page.css';

interface Props {
  meta: Meta;
  rank: Rank;
  match: Match;
  /** O dono da conta, para achar a previsão que a barra deu a este draft. */
  uid: string | null;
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
  { id: 'tempo', label: EVIDENCE_PT.tempo, icon: 'tempo' },
  { id: 'voce', label: EVIDENCE_PT.voce, icon: 'escolha' },
  { id: 'time', label: EVIDENCE_PT.time, icon: 'aliados' },
  { id: 'ouro', label: EVIDENCE_PT.ouro, icon: 'ouro' },
  { id: 'draft', label: EVIDENCE_PT.draft, icon: 'draft' },
  { id: 'build', label: EVIDENCE_PT.build, icon: 'itens' },
];

/** A diferença de um número a favor (verde) ou contra (vermelho); `tone` 'none' quando mais não é melhor nem pior. */
function Diff({ value, unit = '', tone = 'more' }: { value: number; unit?: string; tone?: 'more' | 'none' }) {
  const cls = tone === 'none' || value === 0 ? '' : value > 0 ? 'mp-good' : 'mp-bad';
  return <span className={cls}>{diffText(value, unit)}</span>;
}

// ---------- Linha do tempo ----------

/** `at`: o minuto da frase da leitura que o jogador tocou; o trecho que o contém abre selecionado. */
function TimelineTab({ data, tl, result, at }: { data: MatchData; tl: Timeline; result: Match['result']; at: { minute: number; n: number } | null }) {
  const clip = useId();
  const curve = useMemo(() => series(tl, data.duration), [tl, data.duration]);
  const marks = useMemo(() => objectives(tl), [tl]);
  const named = hasKinds(tl);
  const parts = useMemo(() => phases(tl, data.duration, result), [tl, data.duration, result]);
  const phaseAt = useCallback((m: number) => parts.findIndex((p, i) => m >= p.from && (m < p.to || i === parts.length - 1)), [parts]);
  const [picked, setPicked] = useState(() => {
    const asked = at ? phaseAt(at.minute) : -1;
    return asked >= 0 ? asked : focusPhase(parts, result);
  });
  useEffect(() => {
    const asked = at ? phaseAt(at.minute) : -1;
    if (asked >= 0) setPicked(asked);
  }, [at, phaseAt]);
  const frame = useMemo(() => (curve ? chartFrame(curve, data.duration) : null), [curve, data.duration]);
  if (!curve || !frame) return null;

  const { finish, top, bottom, grid, ticks, tags } = frame;
  const x = (t: number) => (t / finish) * 100;
  const y = (v: number) => ((top - v) / (top - bottom)) * 100;
  const path = curve.t.map((t, i) => `${i ? 'L' : 'M'}${(x(t) * 10).toFixed(1)} ${y(curve.v[i]).toFixed(2)}`).join(' ');
  const area = `${path} L${(x(curve.t[curve.t.length - 1]) * 10).toFixed(1)} ${y(0).toFixed(2)} L0 ${y(0).toFixed(2)} Z`;

  const phase: Phase | undefined = parts[picked];
  const last = picked === parts.length - 1;
  const inside = phase ? phaseMarks(phase, tl, last) : null;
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
              {marks.map((o, i) => (
                <i key={i} className={`mp-mk mp-mk--o ${named ? `mp-mk--${o.kind ?? 'none'}` : ''} ${o.side}`} style={{ left: `${x(o.s / 60)}%` }}
                  title={`${o.kind ? OBJECTIVE_PT[o.kind] : 'objetivo'} aos ${fmtClock(o.s)}`} />
              ))}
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
          <p className="mp-eyebrow">{PHASE_PT[phase.kind]} · {phaseWhen(phase, last)}</p>
          <p className="mp-phase__title">{phaseTitle(phase)}</p>
          <p className="mp-phase__text">{phaseText(inside, last, data.duration, result)}</p>
        </div>
      )}

      <p className="mp-fine">
        <span className="mp-legend">
          {named ? (
            <>
              <span><i className="mp-mk mp-mk--o mp-mk--dragon" /> dragão</span>
              <span><i className="mp-mk mp-mk--o mp-mk--herald" /> arauto</span>
              <span><i className="mp-mk mp-mk--o mp-mk--baron" /> barão</span>
              {marks.some((o) => !o.kind) && <span><i className="mp-mk mp-mk--o mp-mk--none" /> sem tipo</span>}
            </>
          ) : (
            <span><i className="mp-mk mp-mk--o ally" /><i className="mp-mk mp-mk--o enemy" /> objetivo</span>
          )}
          <span><i className="mp-mk mp-mk--k ally" /><i className="mp-mk mp-mk--k enemy" /> marca de abate</span>
          <span className="ally">seu time</span>
          <span className="enemy">inimigo</span>
        </span>
        {killMarksNote(tl, data)}
        {objectivesNote(tl)}
      </p>
    </div>
  );
}

// ---------- Você ----------

function YouTab({ meta, rank, match, data, store }: { meta: Meta; rank: Rank; match: Match; data: MatchData; store: MatchStore }) {
  const you = mine(data);
  const champ = match.champion ? meta.champions[match.champion] : null;
  const past = useMemo(() => retrospect(store.matches).champions.find((c) => c.champion === match.champion) ?? null, [store.matches, match.champion]);
  const rows = useMemo(() => youRows(data), [data]);
  if (!you) return <p className="mp-lead">{youLead(meta, data)}</p>;

  return (
    <>
      <p className="mp-lead">{youLead(meta, data)}</p>
      <div className="mp-split">
      {rows.length > 0 && (
        <div className="mp-scrollx">
          <table className="mp-t">
            <thead>
              <tr><th scope="col">Métrica</th><th scope="col" className="r ally">Você</th><th scope="col" className="r enemy">{rivalName(meta, data)}</th><th scope="col" className="r">Diferença</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th><td className="mp-num r">{r.a}</td><td className="mp-num r">{r.b}</td>
                  <td className="mp-num r">{r.diff !== null && <Diff value={r.diff} tone={r.tone} unit={r.unit} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mp-cards mp-cards--2">
        <div className="mp-card">
          <h3>{historyTitle(champ)}</h3>
          <p>{historyText(champ, past, you)}</p>
        </div>
        <div className="mp-card">
          <h3>{metaTitle(rank)}</h3>
          <p>{metaRuns(champ, you.lane, rank).map((r, i) => (typeof r === 'string' ? r : <b key={i} className={r.tone ? `mp-${r.tone}` : ''}>{r.t}</b>))}</p>
        </div>
      </div>
      </div>
    </>
  );
}

// ---------- Time ----------

function TeamTab({ meta, data, onFace }: { meta: Meta; data: MatchData; onFace: (index: number) => void }) {
  const pairs = useMemo(() => lanePairs(data), [data]);
  const name = (p: Player | null) => nameOf(meta, p);
  const cards = useMemo(() => teamCards(meta, data), [meta, data]);
  const ally = teamSum(data, 'ally');
  const enemy = teamSum(data, 'enemy');
  const damage = ally.damage !== null && enemy.damage !== null;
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
        {cards.map((c) => (
          <div key={c.title} className="mp-card">
            <h3>{c.title}</h3>
            <p>{c.text}</p>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Ouro ----------

function GoldTab({ meta, data }: { meta: Meta; data: MatchData }) {
  const sources = goldSources(data);
  const tops = topSources(data);
  if (!sources || !tops) return null;
  const peak = Math.max(1, ...SOURCES.flatMap(([k]) => [sources[k].ally, sources[k].enemy]));
  const { key: gapKey, diff: gap } = goldGap(sources);
  const name = (p: Player) => nameOf(meta, p);
  return (
    <>
      <p className="mp-lead">{goldLead(sources)}</p>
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
      <p className="mp-fine">{goldFine(data)}</p>
    </>
  );
}

// ---------- Draft ----------

function DraftTab({ meta, rank, match, data, uid, plan }: { meta: Meta; rank: Rank; match: Match; data: MatchData; uid: string | null; plan: PlanState }) {
  const forecasts = useForecasts(uid);
  const said = useMemo(() => forecastOf(match, forecasts), [match, forecasts]);
  const view = useMemo(() => draftView(meta, rank, data), [meta, rank, data]);
  const side = (c: Champion | null, team: 'ally' | 'enemy') => (
    <span className={`mp-who mp-who--${team}`}>
      <Face meta={meta} id={c?.id ?? null} size={28} />
      <span><b>{c?.name ?? 'Não reconhecido'}</b></span>
    </span>
  );
  const wr = (v: number | null) => (v === null ? <span className="mp-dim">sem número</span> : <span className={wrClass(v) ? `mp-${wrClass(v)}` : ''}>{pct(v)}</span>);
  return (
    <>
      <PlanPart meta={meta} match={match} data={data} plan={plan} />
      <h3 className="mp-h3">Os dez campeões no Meta</h3>
      <p className="mp-fine">{draftLead(view, rank)}</p>
      {said && <p className="mp-fine">Antes da partida, a barra marcava <b className="ally">{fmtBar(said.points)}</b> para o seu time e <b className="enemy">{fmtBar(Math.round((100 - said.points) * 10) / 10)}</b> para os inimigos.</p>}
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
              <p>{linkText(l)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mp-fine">{NO_LINKS}</p>
      )}
      <p className="mp-fine">{draftFine(meta)}</p>
    </>
  );
}

// ---------- Build ----------

function BuildTab({ meta, match, data, claims }: { meta: Meta; match: Match; data: MatchData; claims: Claim[] }) {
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
      <p className="mp-lead">{buildLead(champ, view, !!cat)}</p>
      {claims.length > 0 && <Claims claims={claims} label="O que a leitura diz do build" />}
      <ul className="mp-items">
        {view.lines.map((l, i) => (
          <li key={i} className={`mp-item mp-item--${l.role}`}>
            {l.slug && l.img ? <img src={assetIcon('items', l.slug)} alt="" width="42" height="42" loading="lazy" /> : <span className="mp-item__none" aria-hidden="true" />}
            <b>{l.name}</b>
            <span>{l.cost !== null ? `${num(l.cost)} de ouro` : ''}</span>
            {cat && <em>{buildRole(l, label)}</em>}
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
      <p className="mp-fine">{buildFine(view, cat === null)}</p>
    </>
  );
}

// ---------- A página ----------

/** Uma partida da Central: o resumo no topo, a leitura da IA e as evidências que o app calcula dos mesmos números. */
export function MatchPage({ meta, rank, match, uid: owner, store, auto, wide, wrap, onOverlay, onBack }: Props) {
  const data = match.data;
  const you = data ? mine(data) : null;
  const champ = match.champion ? meta.champions[match.champion] : null;
  const plan = usePlan(owner, match);
  const quota = useMatchQuota();
  const [state, setState] = useState<'idle' | 'busy' | Failure>('idle');
  const [picking, setPicking] = useState<number | 'me' | null>(null);
  const [asking, setAsking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportButton = useRef<HTMLButtonElement>(null);
  const [trouble, setTrouble] = useState('');
  /** A frase da leitura cuja evidência está aberta. */
  const [evidence, setEvidence] = useState<{ index: number; minute: number | null; n: number } | null>(null);
  /** A parte da leitura aberta no painel largo. */
  const [part, setPart] = useState<Part>('leitura');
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
    onOverlay(picking !== null || exporting);
    return () => onOverlay(false);
  }, [picking, exporting, onOverlay]);

  // Esc volta para a lista, a não ser que haja uma janela aberta por cima (escolher campeão, atalhos, perfil): aí ele é dela
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const run = useCallback(
    (redo?: Redo) => {
      setState('busy');
      analyze(match.id, rank, redo).then(
        (read) => {
          store.setAnalysis(match.id, read);
          setEvidence(null);
          if (read.reading) setPart('leitura');
          // Pediu a leitura nova e voltou só o texto antigo: o servidor ainda não tem a leitura nova
          setState(redo && !read.reading ? 'error' : 'idle');
        },
        (err) => setState(err instanceof MatchError ? err.reason : 'error'),
      );
    },
    [match.id, rank, store],
  );

  // Partida recém-importada: a análise é o motivo de ela estar aqui
  useEffect(() => {
    if (auto && data && !match.analysis && !started.current) {
      started.current = true;
      run();
    }
  }, [auto, data, match.analysis, run]);

  const reading = data ? match.reading : null;
  const analysis = useMemo(() => (match.analysis ? parseAnalysis(match.analysis) : null), [match.analysis]);
  const tabNames = useMemo(() => Object.fromEntries(tabs.map((t) => [t.id, t.label])), [tabs]);
  const failure = state !== 'idle' && state !== 'busy' ? state : null;

  // Tocar numa frase leva à evidência dela: a aba ao lado no painel, a seção mais abaixo no celular
  const showEvidence = useCallback(
    (claim: Claim, index: number) => {
      if (!claim.at) return;
      setEvidence((e) => ({ index, minute: claim.minute, n: (e?.n ?? 0) + 1 }));
      setTab(claim.at);
      if (!wide) {
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById(`${uid}-${claim.at}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [wide, uid],
  );
  const at = evidence && evidence.minute !== null ? { minute: evidence.minute, n: evidence.n } : null;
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
  const closeExport = useCallback(() => {
    setExporting(false);
    // O foco volta para o botão que abriu a janela
    requestAnimationFrame(() => exportButton.current?.focus());
  }, []);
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
    : id === 'tempo' ? (data.timeline && <TimelineTab data={data} tl={data.timeline} result={match.result} at={at} />)
    : id === 'voce' ? <YouTab meta={meta} rank={rank} match={match} data={data} store={store} />
    : id === 'time' ? <TeamTab meta={meta} data={data} onFace={setPicking} />
    : id === 'ouro' ? <GoldTab meta={meta} data={data} />
    : id === 'draft' ? <DraftTab meta={meta} rank={rank} match={match} data={data} uid={owner} plan={plan} />
    : <BuildTab meta={meta} match={match} data={data} claims={reading?.build ?? NO_CLAIMS} />;

  const title = matchTitle(champ, match.lane);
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
          <p className={`mp-eyebrow mt-result--${match.result}`}>{matchEyebrow(match)}</p>
          <h1>{title}</h1>
          <p className="mp-hero__sub">{matchSub(match)}</p>
        </div>
        {data && (
          <div className="mp-hero__side">
            <div className="mp-hero__row">
              <div className="mp-lineup" aria-label="Os dois times">
                {data.players.map((p, i) => p.team === 'ally' && <span key={i} className={p.me ? 'me' : ''}><Face meta={meta} id={p.champion} size={30} /></span>)}
                <em>VS</em>
                {data.players.map((p, i) => p.team === 'enemy' && <span key={i} className="enemy"><Face meta={meta} id={p.champion} size={30} /></span>)}
              </div>
              <button ref={exportButton} type="button" className="mp-exp" aria-haspopup="dialog" aria-label="Exportar a análise como relatório em PDF" onClick={() => setExporting(true)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                  <path d="M7 3h7l4 4v14H7Z" /><path d="M14 3v4h4" /><path d="M12.5 10.5v6M10 14l2.5 2.5L15 14" />
                </svg>
                <span>Exportar</span><b>PDF</b>
              </button>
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
        <section className="mp-panel mp-read" aria-label="Leitura">
          {reading && wide ? (
            <ReadingTabs uid={uid} part={part} onPart={setPart} />
          ) : (
            <div className="mp-panel__head">
              <h2><Icon name="visao" size={18} /> Leitura</h2>
              {data && (reading || analysis) && <span className="muted">escrita por IA</span>}
            </div>
          )}
          <div className="mp-scroll" {...(reading && wide ? { role: 'tabpanel', id: `${uid}-read-panel`, 'aria-labelledby': `${uid}-part-${part}` } : {})}>
            {trouble && <p className="notice">{trouble}</p>}
            {!champ && (
              <p className="notice">O campeão desta partida não foi reconhecido. <button className="link" onClick={() => setPicking(you ? 'me' : 0)}>Escolher campeão</button></p>
            )}
            {!data ? (
              <p className="mp-lead">
                Esta partida veio da lista de histórico, que só traz o seu placar. Para ver o placar completo, as evidências e a análise, importe os prints de detalhe dela: o app junta os dois.
              </p>
            ) : reading ? (
              <ReadingView
                match={match} data={data} reading={reading} tabs={tabNames} wide={wide} part={part} onPart={setPart} busy={state === 'busy'} failure={failure}
                quota={quota?.analysis ?? null} focus={evidence?.index ?? null} onEvidence={showEvidence} onRedo={run}
              />
            ) : match.analysis ? (
              <>
                {/* Análise do formato anterior: a leitura nova só é escrita a pedido */}
                <div className="mp-ask mp-upgrade">
                  {failure && <p className="notice">{readingFailure(failure)}</p>}
                  <p className="mp-fine">{OLD_NOTE}</p>
                  {state === 'busy' ? (
                    <p className="plan__wait mp-lead" role="status">{READING_WAIT}</p>
                  ) : (
                    <button className="btn btn--ghost" onClick={() => run({})} disabled={!you || quota?.analysis.left === 0}><span>Atualizar leitura</span></button>
                  )}
                  {quota && <p className={`quota ${quota.analysis.left ? '' : 'quota--out'}`}>{quotaLine(quota.analysis, ['leitura', 'leituras'])}</p>}
                </div>
                {analysis ? (
                  <>
                    <h3 className="mp-h3">Observações</h3>
                    <ol className="mp-notes">{analysis.notes.map((l, i) => <li key={i}><b>{i + 1}</b><p>{l}</p></li>)}</ol>
                    <h3 className="mp-h3"><Icon name="objetivo" size={16} /> Na próxima partida</h3>
                    <ol className="mp-notes mp-notes--plan">{analysis.actions.map((l, i) => <li key={i}><b>{i + 1}</b><p>{l}</p></li>)}</ol>
                    <p className="mp-fine">{AI_NOTE}</p>
                  </>
                ) : (
                  <div className="mp-raw">{match.analysis.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l.replace(/\*\*/g, '')}</p>)}</div>
                )}
              </>
            ) : state === 'busy' ? (
              <p className="plan__wait mp-lead" role="status">{READING_WAIT}</p>
            ) : (
              <div className="mp-ask">
                {failure && <p className="notice">{readingFailure(failure)}</p>}
                <p className="mp-lead">{ASK_LEAD}</p>
                <button className="btn" onClick={() => run()} disabled={!you || quota?.analysis.left === 0}><span>Analisar partida</span></button>
                {quota && <p className={`quota ${quota.analysis.left ? '' : 'quota--out'}`}>{quotaLine(quota.analysis, ['leitura', 'leituras'])}</p>}
              </div>
            )}
            {(wide || !data) && eraser}
          </div>
        </section>

        {data && wide && current && (
          <section className="mp-panel mp-proof" aria-label="Evidências">
            <div className="mp-tabs" role="tablist" aria-label="Evidências" onKeyDown={onTabKey}>
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" id={`${uid}-${t.id}`} aria-selected={t.id === current.id} aria-controls={`${uid}-panel`} tabIndex={t.id === current.id ? 0 : -1} onClick={() => { setTab(t.id); setEvidence(null); }}>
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

      {exporting && wrap(<ExportReport meta={meta} rank={rank} match={match} matches={store.matches} onClose={closeExport} />)}
      {picking !== null && wrap(<Picker meta={meta} rank={rank} title="Qual campeão?" taken={NONE} onPick={setChampion} onClose={() => setPicking(null)} />)}
    </article>
  );
}

const NONE: string[] = [];
const NO_CLAIMS: Claim[] = [];
