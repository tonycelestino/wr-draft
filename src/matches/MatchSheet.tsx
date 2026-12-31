import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmtClock, goldSources, me as mine, parseAnalysis, rival as rivalOf, swing, type Player, type Timeline } from '../../supabase/functions/matches/core';
import { laneLabel } from '../data';
import { Icon } from '../icons/Icon';
import { IconClose, LaneIcon } from '../components/Icons';
import { Picker } from '../components/Picker';
import type { Meta, Rank } from '../types';
import { analyze, FAILURE_TEXT, MatchError, quotaLine, useMatchQuota, type Failure } from './api';
import { Face, num, RESULT_PT, when } from './parts';
import type { Match, MatchData, Swing } from './stats';
import type { MatchStore } from './useMatches';
import { ChampArt } from '../components/ChampArt';

interface Props {
  meta: Meta;
  rank: Rank;
  match: Match;
  store: MatchStore;
  /** Acabou de ser importada: a análise começa sozinha. */
  auto: boolean;
  onClose: () => void;
}

/** Duas barras a partir do centro: o seu lado em Hextec, o outro em Cintila. */
function Versus({ label, a, b, unit = '', better = 'more' }: { label: string; a: number; b: number; unit?: string; better?: 'more' | 'less' | 'none' }) {
  const top = Math.max(a, b, 1);
  // O número em destaque é o do lado que foi melhor; onde mais não é melhor nem pior, nenhum
  const ahead = better === 'none' || a === b ? null : (better === 'more') === a > b ? 'a' : 'b';
  return (
    <div className="mt-vs">
      <b className={ahead === 'a' ? 'lead' : ''}>{num(a)}{unit}</b>
      <span className="mt-vs__mid">
        <span className="mt-vs__label">{label}</span>
        <span className="mt-vs__bars" aria-hidden="true">
          <i className="ally"><i style={{ width: `${(a / top) * 100}%` }} /></i>
          <i className="enemy"><i style={{ width: `${(b / top) * 100}%` }} /></i>
        </span>
      </span>
      <b className={ahead === 'b' ? 'lead' : ''}>{num(b)}{unit}</b>
    </div>
  );
}

/** A vantagem de ouro do seu time, minuto a minuto, com os abates e objetivos de cada lado embaixo. */
function LeadChart({ tl, duration, turn }: { tl: Timeline; duration: number | null; turn: Swing | null }) {
  const W = 320;
  const H = 132;
  const PAD = 6;
  const PLOT = 92;
  const end = Math.max(tl.lead.length, duration ? duration / 60 : 0, 1);
  const peak = Math.max(1, ...tl.lead.map(Math.abs));
  const x = (minute: number) => PAD + (minute / end) * (W - PAD * 2);
  const y = (lead: number) => PLOT / 2 - (lead / peak) * (PLOT / 2 - 6);
  const points = [[0, 0], ...tl.lead.map((v, i) => [i + 1, v])] as [number, number][];
  const line = points.map(([m, v], i) => `${i ? 'L' : 'M'}${x(m).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points[points.length - 1][0]).toFixed(1)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const last = tl.lead[tl.lead.length - 1] ?? 0;
  return (
    <figure className="mt-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Vantagem de ouro do seu time ao longo da partida. No fim: ${last > 0 ? '+' : ''}${last.toLocaleString('pt-BR')} mil.`}>
        <defs>
          <clipPath id="mt-up"><rect x="0" y="0" width={W} height={y(0)} /></clipPath>
          <clipPath id="mt-down"><rect x="0" y={y(0)} width={W} height={PLOT - y(0)} /></clipPath>
        </defs>
        {turn && <rect className="mt-chart__turn" x={x(turn.from)} y="0" width={x(turn.to) - x(turn.from)} height={PLOT} />}
        <line className="mt-chart__zero" x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} />
        {tl.lead.length > 0 && (
          <>
            <path className="mt-chart__area ally" d={area} clipPath="url(#mt-up)" />
            <path className="mt-chart__area enemy" d={area} clipPath="url(#mt-down)" />
            <path className="mt-chart__line ally" d={line} clipPath="url(#mt-up)" />
            <path className="mt-chart__line enemy" d={line} clipPath="url(#mt-down)" />
          </>
        )}
        {tl.allyKills.map((s, i) => <circle key={`ak${i}`} className="ally" cx={x(s / 60)} cy={PLOT + 12} r="2.6" />)}
        {tl.enemyKills.map((s, i) => <circle key={`ek${i}`} className="enemy" cx={x(s / 60)} cy={PLOT + 26} r="2.6" />)}
        {tl.allyObjectives.map((s, i) => <rect key={`ao${i}`} className="ally" x={x(s / 60) - 3.4} y={PLOT + 8.6} width="6.8" height="6.8" transform={`rotate(45 ${x(s / 60)} ${PLOT + 12})`} />)}
        {tl.enemyObjectives.map((s, i) => <rect key={`eo${i}`} className="enemy" x={x(s / 60) - 3.4} y={PLOT + 22.6} width="6.8" height="6.8" transform={`rotate(45 ${x(s / 60)} ${PLOT + 26})`} />)}
      </svg>
      <figcaption>
        <span><i className="dot ally" /> abates e <i className="gem ally" /> objetivos do seu time</span>
        <span><i className="dot enemy" /> abates e <i className="gem enemy" /> objetivos do inimigo</span>
      </figcaption>
    </figure>
  );
}

function Team({ meta, data, side, onFace }: { meta: Meta; data: MatchData; side: 'ally' | 'enemy'; onFace: (index: number) => void }) {
  return (
    <ul className={`mt-team mt-team--${side}`}>
      {data.players.map((p, i) => p.team === side && (
        <li key={i} className={p.me ? 'me' : ''}>
          <LaneIcon lane={p.lane} size={16} />
          <button className="mt-team__face" onClick={() => onFace(i)} aria-label={`Trocar o campeão: ${p.champion ? meta.champions[p.champion]?.name : 'não reconhecido'}`}>
            <Face meta={meta} id={p.champion} size={32} />
          </button>
          <span className="mt-team__kda">{p.kills}/{p.deaths}/{p.assists}{p.badge && <i className="mt-tag mt-tag--badge">{p.badge.toUpperCase()}</i>}</span>
          <span className="mt-team__gold">{num(p.gold)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Uma partida do arquivo: a análise, você contra a sua rota, de onde veio o ouro e como o jogo andou. */
export function MatchSheet({ meta, rank, match, store, auto, onClose }: Props) {
  const data = match.data;
  const you = data ? mine(data) : null;
  const foe = data ? rivalOf(data) : null;
  const champ = match.champion ? meta.champions[match.champion] : null;
  const quota = useMatchQuota();
  const [state, setState] = useState<'idle' | 'busy' | Failure>('idle');
  const [picking, setPicking] = useState<number | 'me' | null>(null);
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState('');
  const started = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && picking === null && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, picking]);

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
  const sources = useMemo(() => (data ? goldSources(data) : null), [data]);
  const turn = useMemo(() => (data ? swing(data) : null), [data]);
  const name = (p: Player | null) => (p?.champion && meta.champions[p.champion]?.name) || (p ? laneLabel(p.lane) : '');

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
  const erase = () => store.remove(match.id).then(onClose, () => setTrouble('Não deu para apagar agora. Confira a conexão e tente de novo.'));

  return (
    <>
      <div className="sheet mt-sheet" role="dialog" aria-modal="true" aria-label={`Partida: ${champ?.name ?? 'campeão não reconhecido'}, ${RESULT_PT[match.result]}`}>
        <div className="hero">
          {champ && <ChampArt className="hero__art" champ={champ} atY={0.36} zoom={1.28} />}
          <button className="icon hero__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>
          <div className="hero__text">
            <span className={`eyebrow mt-result mt-result--${match.result}`}>{RESULT_PT[match.result]}{data ? ` · ${data.allyKills} a ${data.enemyKills}` : ''}{data?.duration ? ` · ${fmtClock(data.duration)}` : ''}</span>
            <h1>{champ?.name ?? 'Partida'}</h1>
            <p>
              {match.lane ? `${laneLabel(match.lane)} · ` : ''}{match.kills}/{match.deaths}/{match.assists} · {num(match.gold)} de ouro{match.badge ? ` · ${match.badge.toUpperCase()}` : ''} · {when(match)}
            </p>
          </div>
        </div>

        <div className="sheet__body plan__body mt-body">
          {trouble && <p className="notice">{trouble}</p>}
          {!champ && (
            <p className="notice mt-fix">O campeão desta partida não foi reconhecido. <button className="link" onClick={() => setPicking(you ? 'me' : 0)}>Escolher campeão</button></p>
          )}

          {data ? (
            <section className="plan__sec mt-analysis">
              {analysis ? (
                <>
                  <h3><Icon name="visao" size={20} /> Observações</h3>
                  <ol>{analysis.notes.map((l, i) => <li key={i}>{l}</li>)}</ol>
                  <h3><Icon name="objetivo" size={20} /> Na próxima partida</h3>
                  <ol>{analysis.actions.map((l, i) => <li key={i}>{l}</li>)}</ol>
                  <p className="plan__foot muted">Análise escrita por IA a partir dos números desta partida. Ela não viu o jogo: confira com o que você lembra.</p>
                </>
              ) : match.analysis ? (
                <>
                  <h3><Icon name="estrategia" size={20} /> Análise</h3>
                  {match.analysis.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l.replace(/\*\*/g, '')}</p>)}
                </>
              ) : (
                <>
                  <h3><Icon name="estrategia" size={20} /> Análise</h3>
                  {state === 'busy' ? (
                    <p className="plan__wait">Analisando a partida… leva cerca de 15 segundos.</p>
                  ) : (
                    <>
                      {state !== 'idle' && <p className="notice">{state === 'error' ? 'A análise falhou. Tente de novo.' : FAILURE_TEXT[state]}</p>}
                      <p className="muted mt-small">Três observações com os números desta partida e duas ações para o próximo jogo.</p>
                      <button className="btn" onClick={run} disabled={!you || quota?.analysis.left === 0}><span>Analisar partida</span></button>
                      {quota && <p className={`quota ${quota.analysis.left ? '' : 'quota--out'}`}>{quotaLine(quota.analysis, ['análise', 'análises'])}</p>}
                    </>
                  )}
                </>
              )}
            </section>
          ) : (
            <p className="muted">
              Esta partida veio da lista de histórico, que só traz o seu placar. Para ver o placar completo e a análise, importe os prints de detalhe dela: o app junta os dois.
            </p>
          )}

          {data && you && foe && (
            <section>
              <h3>Você e a sua rota</h3>
              <div className="mt-vs mt-vs--head">
                <span><Face meta={meta} id={you.champion} size={28} /> {name(you)}</span>
                <span className="mt-vs__mid" />
                <span>{name(foe)} <Face meta={meta} id={foe.champion} size={28} /></span>
              </div>
              <Versus label="Ouro" a={you.gold} b={foe.gold} />
              {you.damage !== null && foe.damage !== null && <Versus label="Dano causado" a={you.damage} b={foe.damage} />}
              {you.taken !== null && foe.taken !== null && <Versus label="Dano sofrido" a={you.taken} b={foe.taken} better="none" />}
              {you.fight !== null && foe.fight !== null && <Versus label="Participação em lutas" a={you.fight} b={foe.fight} unit="%" />}
              <Versus label="Abates" a={you.kills} b={foe.kills} />
              <Versus label="Mortes" a={you.deaths} b={foe.deaths} better="less" />
            </section>
          )}

          {data?.timeline && (
            <section>
              <h3>Vantagem de ouro</h3>
              <LeadChart tl={data.timeline} duration={data.duration} turn={turn} />
              <p className="mt-small muted">
                Ouro final: {num(data.timeline.allyGold)} do seu time, {num(data.timeline.enemyGold)} do inimigo.
                {turn && ` A maior virada foi entre os minutos ${turn.from} e ${turn.to}: de ${turn.before.toLocaleString('pt-BR')} para ${turn.after.toLocaleString('pt-BR')} mil (faixa destacada).`}
              </p>
            </section>
          )}

          {sources && (
            <section>
              <h3>De onde veio o ouro</h3>
              <div className="mt-vs mt-vs--head"><span>Seu time</span><span className="mt-vs__mid" /><span>Inimigo</span></div>
              <Versus label="Abates" a={sources.kills.ally} b={sources.kills.enemy} />
              <Versus label="Tropas" a={sources.minions.ally} b={sources.minions.enemy} />
              <Versus label="Monstros" a={sources.monsters.ally} b={sources.monsters.enemy} />
              <Versus label="Torres" a={sources.turrets.ally} b={sources.turrets.enemy} />
            </section>
          )}

          {data && (
            <section>
              <h3>Placar</h3>
              <div className="mt-board">
                <Team meta={meta} data={data} side="ally" onFace={setPicking} />
                <Team meta={meta} data={data} side="enemy" onFace={setPicking} />
              </div>
              <p className="mt-small muted">Toque em um retrato para trocar o campeão.</p>
            </section>
          )}

          {!!data?.items.length && (
            <section>
              <h3>Seus itens</h3>
              <ul className="mt-items">
                {data.items.map((it, i) => <li key={i}><span>{it.name}</span>{it.cost !== null && <b>{num(it.cost)}</b>}</li>)}
              </ul>
            </section>
          )}

          <div className="mt-erase">
            {asking ? (
              <>
                <span>Apagar esta partida do arquivo?</span>
                <button className="link mt-danger" onClick={erase}>Apagar</button>
                <button className="link" onClick={() => setAsking(false)}>Manter</button>
              </>
            ) : (
              <button className="link" onClick={() => setAsking(true)}>Apagar partida</button>
            )}
          </div>
        </div>
      </div>

      {picking !== null && <Picker meta={meta} rank={rank} title="Qual campeão?" taken={NONE} onPick={setChampion} onClose={() => setPicking(null)} />}
    </>
  );
}

const NONE: string[] = [];
