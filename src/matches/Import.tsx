import { useEffect, useMemo, useRef, useState } from 'react';
import { checks, LANES, listDates, missing, SCREEN_PT, SCREENS, type ListRow, type MatchData } from '../../supabase/functions/matches/core';
import { laneLabel } from '../data';
import { Icon } from '../icons/Icon';
import { IconBack, IconClose, LaneIcon } from '../components/Icons';
import { Picker } from '../components/Picker';
import type { Meta, Rank } from '../types';
import { FAILURE_TEXT, LIST_BATCH, MatchError, quotaLine, readList, readMatch, readNames, useMatchQuota, type Failure } from './api';
import { NAMES_WIDTH, shrink } from './image';
import { look } from './look';
import { Face, num, RESULT_PT } from './parts';
import { missingFrom, type PlayedDraft } from './plan';
import { fromDetail, fromRow, type Match } from './stats';
import type { MatchStore } from './useMatches';
import { toTimeline } from './vision';

interface Props {
  meta: Meta;
  rank: Rank;
  store: MatchStore;
  /** O draft desta partida, quando o pedido veio dele. */
  played?: PlayedDraft | null;
  onClose: () => void;
  /** Salvou. Com uma partida de detalhe, o id dela, para abrir a análise, e o seu campeão. */
  onSaved: (id: string | null, champion?: string | null) => void;
}

type Mode = 'detail' | 'list';
interface Pick {
  file: File;
  url: string;
}

const MAX = { detail: 6, list: 12 };
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const newId = () => crypto.randomUUID();

/** Importar prints: escolher, ler, conferir e salvar. Nada entra no arquivo sem passar pela conferência. */
export function Import({ meta, rank, store, played = null, onClose, onSaved }: Props) {
  const [mode, setMode] = useState<Mode | null>(played ? 'detail' : null);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [step, setStep] = useState<'pick' | 'reading' | 'review' | 'saving'>('pick');
  const [progress, setProgress] = useState('');
  const [failure, setFailure] = useState<Failure | 'save' | null>(null);
  // Revisão de uma partida
  const [match, setMatch] = useState<MatchData | null>(null);
  const [naming, setNaming] = useState(false);
  /** Os jogadores cujo campeão veio da IA, não dos retratos: é palpite, e a revisão marca com "?". */
  const [guesses, setGuesses] = useState<number[]>([]);
  /** Os retratos que a pessoa já escolheu à mão nesta revisão: o palpite que chegar depois não vale para eles. */
  const chosen = useRef(new Set<number>());
  const [editing, setEditing] = useState<number | null>(null);
  // Revisão da lista de histórico
  const [rows, setRows] = useState<ListRow[]>([]);
  const [picking, setPicking] = useState<number | null>(null);
  /** O último campeão escolhido à mão numa linha sem campeão: o mesmo retrato costuma se repetir na lista. */
  const [filled, setFilled] = useState<string | null>(null);
  const quota = useMatchQuota();
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => {
    abort.current?.abort();
    urls.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && picking === null && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, picking]);

  const choose = (files: FileList | null) => {
    if (!files || !mode) return;
    const added = [...files].filter((f) => f.type.startsWith('image/')).map((file) => ({ file, url: URL.createObjectURL(file) }));
    urls.current.push(...added.map((a) => a.url));
    setPicks((p) => [...p, ...added].slice(0, MAX[mode]));
    setFailure(null);
  };
  const fail = (err: unknown) => {
    if (abort.current?.signal.aborted) return;
    setFailure(err instanceof MatchError ? err.reason : 'error');
    setStep('pick');
  };

  const read = async () => {
    if (!mode || !picks.length) return;
    const ctl = new AbortController();
    abort.current = ctl;
    setFailure(null);
    setStep('reading');
    try {
      setProgress('Preparando os prints…');
      const shots = await Promise.all(picks.map((p) => shrink(p.file))).catch(() => {
        throw new MatchError('image');
      });
      if (mode === 'list') {
        const out: ListRow[] = [];
        for (let i = 0; i < shots.length; i += LIST_BATCH) {
          const total = Math.ceil(shots.length / LIST_BATCH);
          setProgress(total > 1 ? `Lendo o histórico: parte ${i / LIST_BATCH + 1} de ${total}…` : 'Lendo o histórico…');
          out.push(...(await readList(shots.slice(i, i + LIST_BATCH), ctl.signal)));
        }
        if (!out.length) throw new MatchError('unreadable');
        setRows(out);
        setStep('review');
        return;
      }
      // Os campeões e o gráfico saem dos pixels, no aparelho; a IA fica com os números das outras telas
      const seen = await look(picks.map((p) => p.file), ctl.signal);
      if (ctl.signal.aborted) return;
      setProgress(`Lendo os números da partida… leva cerca de ${seen.graph ? 20 : 40} segundos.`);
      let sent = picks.filter((_, i) => i !== seen.graphAt);
      let res = await readMatch(shots.filter((_, i) => i !== seen.graphAt), ctl.signal);
      const timeline = seen.graph && toTimeline(seen.graph, res.match);
      if (seen.graph && !timeline) {
        // O gráfico não combinou com as outras telas: a leitura é refeita com todos os prints
        setProgress('Conferindo o gráfico de ouro… leva mais alguns segundos.');
        sent = picks;
        res = await readMatch(shots, ctl.signal);
      }
      const read = res.match;
      const match: MatchData = {
        ...read,
        players: read.players.map((p, i) => ({ ...p, champion: seen.faces?.[i] ?? p.champion })),
        ...(timeline && { timeline, screens: SCREENS.filter((s) => s === 'graph' || read.screens.includes(s)) }),
      };
      setMatch(match);
      setGuesses([]);
      chosen.current.clear();
      setStep('review');
      // Os campeões que os retratos não deram chegam em seguida, pela IA, enquanto a pessoa confere os números
      const board = res.scoreboard !== null && match.players.some((p) => !p.champion) ? sent[res.scoreboard] : null;
      if (board) {
        const open = match.players.flatMap((p, i) => (p.champion ? [] : [i]));
        setNaming(true);
        shrink(board.file, NAMES_WIDTH)
          .then((shot) => readNames(shot, ctl.signal))
          .then((names) => {
            setMatch((m) => m && { ...m, players: m.players.map((p, i) => (p.champion ? p : { ...p, champion: names[i] ?? null })) });
            setGuesses(open.filter((i) => names[i] && !chosen.current.has(i)));
          })
          .catch(() => undefined)
          .finally(() => setNaming(false));
      }
    } catch (err) {
      fail(err);
    }
  };

  // ---- Uma partida ----
  const patch = (index: number, change: Partial<MatchData['players'][number]>) =>
    setMatch((m) => m && { ...m, players: m.players.map((p, i) => (i === index ? { ...p, ...change } : p)) });
  const setMe = (index: number) => setMatch((m) => m && { ...m, players: m.players.map((p, i) => ({ ...p, me: i === index })) });
  const gaps = match ? missing(match) : [];
  const warnings = useMemo(() => (match ? checks(match).filter((w) => !/campeões não reconhecidos/.test(w)) : []), [match]);
  const you = match?.players.find((p) => p.me) ?? null;
  const unknown = match ? match.players.filter((p) => !p.champion).length : 0;
  // Veio do draft: quem estava lá e não está na partida lida, para achar retrato mal lido ou os prints de outro jogo
  const strangers = match && played && !naming ? missingFrom(played, match) : [];
  const ready = !!match && !gaps.length && !!you?.champion && !naming;

  // ---- Lista de histórico ----
  const listed = useMemo<Match[]>(() => {
    const dates = listDates(rows, today());
    const now = new Date().toISOString();
    return rows.map((r, i) => fromRow(r, dates[i], newId(), now));
  }, [rows]);
  const plan = useMemo(() => store.preview(listed), [store, listed]);
  const blank = rows.filter((r) => !r.champion).length;
  const guessed = rows.filter((r) => r.unsure).length;

  const save = async () => {
    setFailure(null);
    setStep('saving');
    try {
      if (mode === 'list') {
        await store.add(listed);
        onSaved(null);
        return;
      }
      const made = match && fromDetail(match, newId(), new Date().toISOString());
      if (!made) throw new Error('sem jogador');
      const done = await store.add([made]);
      onSaved(done.add[0]?.id ?? done.update[0]?.id ?? store.matches.find((m) => m.fingerprint === made.fingerprint)?.id ?? null, made.champion);
    } catch {
      setFailure('save');
      setStep('review');
    }
  };

  const back = () => {
    abort.current?.abort();
    setStep('pick');
    setMatch(null);
    setRows([]);
    setFailure(null);
    if (step === 'pick') {
      setMode(null);
      setPicks([]);
    }
  };
  const left = quota ? (mode === 'list' ? quota.list : quota.read) : null;
  const title = !mode ? 'Importar prints' : mode === 'detail' ? 'Uma partida' : 'Histórico de partidas';

  return (
    <>
      <div className="sheet mt-import-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet__bar">
          {mode && step !== 'saving' ? <button className="icon" onClick={back} aria-label="Voltar"><IconBack /></button> : <span />}
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        </div>

        <div className="sheet__body mt-body">
          {!mode && (
            <>
              <button className="mt-choice" onClick={() => setMode('detail')}>
                <Icon name="luta" size={28} accent="var(--gold-hi)" />
                <span>
                  <b>Uma partida, com análise</b>
                  <small>4 prints do fim do jogo: o placar e, em Stats, as telas Data (General), Item e Graph (Gold). A tela Data (Gold) é opcional e deixa a análise mais precisa.</small>
                </span>
              </button>
              <button className="mt-choice" onClick={() => setMode('list')}>
                <Icon name="tempo" size={28} accent="var(--gold-hi)" />
                <span>
                  <b>Histórico de partidas</b>
                  <small>Prints da lista do seu histórico. Cada um traz várias partidas com resultado, campeão, placar e data: é o que alimenta o retrospecto.</small>
                </span>
              </button>
              <p className="mt-small muted">Os prints são lidos por IA e descartados. O app guarda só os números e os campeões, nunca os apelidos dos jogadores.</p>
            </>
          )}

          {mode && step === 'pick' && (
            <>
              {failure && failure !== 'save' && <p className="notice">{FAILURE_TEXT[failure]}</p>}
              {played && mode === 'detail' && <p className="mt-small muted">Partida do seu draft com {meta.champions[played.pick]?.name ?? 'o seu campeão'}. O plano da Estratégia, se você gerou um, aparece na aba Draft dela.</p>}
              {mode === 'detail' ? (
                <ul className="mt-need">
                  <li><b>Placar</b> a tela final, com os dois times</li>
                  <li><b>Stats · Data</b> na página General</li>
                  <li><b>Stats · Item</b> os seus itens</li>
                  <li><b>Stats · Graph</b> na aba Gold</li>
                  <li className="opt"><b>Stats · Data</b> na página Gold <i>opcional</i></li>
                </ul>
              ) : (
                <p className="muted">Abra o seu perfil no jogo, vá ao histórico de partidas e tire um print de cada trecho da lista. Pode repetir partidas entre os prints: o app não duplica.</p>
              )}
              <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { choose(e.target.files); e.target.value = ''; }} />
              {!!picks.length && (
                <ul className="mt-thumbs">
                  {picks.map((p, i) => (
                    <li key={p.url}>
                      <img src={p.url} alt={`Print ${i + 1}`} />
                      <button className="icon" onClick={() => setPicks(picks.filter((x) => x !== p))} aria-label={`Tirar o print ${i + 1}`}><IconClose /></button>
                    </li>
                  ))}
                </ul>
              )}
              {picks.length < MAX[mode] && (
                <button className="btn btn--ghost btn--wide" onClick={() => input.current?.click()}><span>{picks.length ? 'Adicionar mais prints' : 'Escolher prints'}</span></button>
              )}
              <button className="paint" onClick={read} disabled={picks.length < (mode === 'detail' ? 4 : 1) || left?.left === 0}>
                {mode === 'detail' ? 'Ler a partida' : `Ler ${picks.length > 1 ? `os ${picks.length} prints` : 'o print'}`}
              </button>
              {mode === 'detail' && picks.length > 0 && picks.length < 4 && <p className="quota">Faltam {4 - picks.length} dos 4 prints obrigatórios.</p>}
              {left && <p className={`quota ${left.left ? '' : 'quota--out'}`}>{quotaLine(left, ['leitura', 'leituras'])}{mode === 'list' && picks.length > LIST_BATCH ? ` Cada ${LIST_BATCH} prints gastam uma.` : ''}</p>}
            </>
          )}

          {step === 'reading' && <p className="plan__wait mt-wait">{progress}</p>}

          {mode === 'detail' && match && (step === 'review' || step === 'saving') && (
            <>
              <div className="mt-review-head">
                <div className="mt-seg" role="radiogroup" aria-label="Resultado">
                  {(['win', 'loss'] as const).map((r) => (
                    <button key={r} role="radio" aria-checked={match.result === r} className={match.result === r ? `on mt-result--${r}` : ''} onClick={() => setMatch({ ...match, result: r })}>{RESULT_PT[r]}</button>
                  ))}
                </div>
                <span className="mt-score"><b className="ally">{match.allyKills}</b> a <b className="enemy">{match.enemyKills}</b></span>
              </div>
              <p className="mt-small muted">Confira antes de salvar. Marque a sua linha, toque em um retrato para trocar o campeão e no placar de um jogador para corrigir os números.</p>

              {(['ally', 'enemy'] as const).map((side) => (
                <section key={side} className="mt-review">
                  <h3 className={side}>{side === 'ally' ? 'Seu time' : 'Time inimigo'}</h3>
                  <ul>
                    {match.players.map((p, i) => p.team === side && (
                      <li key={i} className={p.me ? 'me' : ''}>
                        <span className="mt-review__lane" title={laneLabel(p.lane)}><LaneIcon lane={p.lane} size={18} /></span>
                        <button className={`mt-review__face${guesses.includes(i) ? ' mt-review__face--guess' : ''}`} onClick={() => setPicking(i)} aria-label={`${laneLabel(p.lane)}: ${p.champion ? `${meta.champions[p.champion]?.name}${guesses.includes(i) ? ' (palpite da leitura)' : ''}` : naming ? 'reconhecendo o campeão' : 'campeão não reconhecido'}. Trocar`}>
                          <Face meta={meta} id={p.champion} size={40} />
                        </button>
                        {editing === i ? (
                          <span className="mt-review__edit">
                            {(['kills', 'deaths', 'assists', 'gold'] as const).map((k) => (
                              <label key={k}>
                                <span>{{ kills: 'A', deaths: 'M', assists: 'As', gold: 'Ouro' }[k]}</span>
                                <input
                                  type="number" inputMode="numeric" min={0} max={k === 'gold' ? 200000 : 99} value={p[k]}
                                  onChange={(e) => patch(i, { [k]: Math.max(0, Math.min(k === 'gold' ? 200000 : 99, Math.round(Number(e.target.value) || 0))) })}
                                />
                              </label>
                            ))}
                            <button className="link" onClick={() => setEditing(null)}>Pronto</button>
                          </span>
                        ) : (
                          <button className="mt-review__nums" onClick={() => setEditing(i)} aria-label={`Corrigir os números de ${laneLabel(p.lane)}`}>
                            <b>{p.champion ? meta.champions[p.champion]?.name : naming ? 'Reconhecendo…' : 'Escolha o campeão'}</b>
                            <small>{p.kills}/{p.deaths}/{p.assists} · {num(p.gold)} de ouro</small>
                          </button>
                        )}
                        {side === 'ally' && (
                          <label className="mt-review__me">
                            <input type="radio" name="mt-me" checked={p.me} onChange={() => setMe(i)} />
                            <span>Eu</span>
                          </label>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <ul className="mt-screens">
                {(['scoreboard', 'general', 'item', 'graph', 'gold'] as const).map((s) => (
                  <li key={s} className={match.screens.includes(s) ? 'on' : gaps.includes(s) ? 'off' : ''}>{SCREEN_PT[s]}</li>
                ))}
              </ul>
              {!!gaps.length && (
                <p className="notice">Faltou ler: {gaps.map((s) => SCREEN_PT[s]).join(', ')}. Sem {gaps.length > 1 ? 'essas telas' : 'essa tela'} a partida não é salva. <button className="link" onClick={back}>Escolher os prints de novo</button></p>
              )}
              {strangers.length > 0 && (
                <p className="notice mt-warn">
                  {strangers.length > 3 || strangers.some((x) => x.id === played!.pick)
                    ? 'Estes prints não parecem ser da partida deste draft'
                    : 'O draft não bate com os retratos'}: {strangers.length === 1 ? 'falta' : 'faltam'} {strangers.map((x) => `${meta.champions[x.id]?.name ?? x.id} (${x.team === 'ally' ? 'seu time' : 'inimigo'})`).join(', ')}. Confira antes de salvar.
                </p>
              )}
              {warnings.map((w) => <p key={w} className="notice mt-warn">{w}</p>)}
              {guesses.length > 0 && (
                <p className="notice mt-warn">
                  {guesses.length === 1 ? 'Um campeão é um palpite da leitura' : `${guesses.length} campeões são palpites da leitura`}: confira {guesses.length === 1 ? 'o retrato marcado' : 'os retratos marcados'} com “?” e toque para trocar.{' '}
                  <button className="link" onClick={() => setGuesses([])}>Estão certos</button>
                </p>
              )}
              {!naming && unknown > 0 && you?.champion && <p className="mt-small muted">{unknown === 1 ? 'Um campeão não foi reconhecido' : `${unknown} campeões não foram reconhecidos`}. Dá para salvar assim e escolher depois; a análise chama esses jogadores pela rota.</p>}
              {failure === 'save' && <p className="notice">Não deu para salvar. Confira a conexão e tente de novo: a leitura não se perde.</p>}
              <button className="paint" onClick={save} disabled={!ready || step === 'saving'}>
                {step === 'saving' ? 'Salvando…' : !you ? 'Marque a sua linha' : !you.champion ? (naming ? 'Reconhecendo campeões…' : 'Escolha o seu campeão') : 'Salvar e analisar'}
              </button>
            </>
          )}

          {mode === 'list' && (step === 'review' || step === 'saving') && (
            <>
              <p className="mt-small muted">
                {rows.length} {rows.length === 1 ? 'partida lida' : 'partidas lidas'}: {plan.add.length} {plan.add.length === 1 ? 'nova' : 'novas'}
                {plan.update.length ? `, ${plan.update.length} ${plan.update.length === 1 ? 'completa' : 'completam'} partida já detalhada` : ''}
                {plan.repeated ? `, ${plan.repeated} já no arquivo ou repetida${plan.repeated > 1 ? 's' : ''}` : ''}. Toque em um retrato para trocar o campeão.
              </p>
              {guessed > 0 && (
                <p className="notice mt-warn">
                  {guessed === 1 ? 'Em uma partida o campeão é um palpite da leitura' : `Em ${guessed} partidas o campeão é um palpite da leitura`}: confira {guessed === 1 ? 'o retrato marcado' : 'os retratos marcados'} com “?” e toque para trocar.{' '}
                  <button className="link" onClick={() => setRows(rows.map((r) => (r.unsure ? { ...r, unsure: false } : r)))}>Estão certos</button>
                </p>
              )}
              {filled && blank > 0 && (
                <p className="mt-small">
                  <button className="link" onClick={() => { setRows(rows.map((r) => (r.champion ? r : { ...r, champion: filled }))); setFilled(null); }}>
                    Usar {meta.champions[filled]?.name} {blank === 1 ? 'na outra partida' : `nas outras ${blank} partidas`} sem campeão
                  </button>
                </p>
              )}
              <ul className="mt-list mt-list--review">
                {rows.map((r, i) => (
                  <li key={i} className={`mt-row mt-row--${r.result}`}>
                    <button className={`mt-review__face${r.unsure ? ' mt-review__face--guess' : ''}`} onClick={() => setPicking(i)} aria-label={`Partida ${i + 1}: ${r.champion ? `${meta.champions[r.champion]?.name}${r.unsure ? ', palpite' : ''}` : 'campeão não reconhecido'}. Trocar`}>
                      <Face meta={meta} id={r.champion} />
                    </button>
                    <span className="mt-row__main">
                      <span className="mt-row__name">{r.champion ? meta.champions[r.champion]?.name : 'Escolha o campeão'}</span>
                      <span className="mt-row__meta">{listed[i]?.playedAt ? `${listed[i].playedAt!.slice(8, 10)}/${listed[i].playedAt!.slice(5, 7)} · ${listed[i].playedAt!.slice(11, 16)}` : 'sem data'}</span>
                    </span>
                    <span className="mt-row__kda"><b>{r.kills}/{r.deaths}/{r.assists}</b><small>{num(r.gold)} de ouro</small></span>
                    <span className="mt-row__end"><b>{RESULT_PT[r.result]}</b><small>{r.badge && <i className="mt-tag mt-tag--badge">{r.badge.toUpperCase()}</i>}</small></span>
                    <button className="icon mt-row__drop" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Tirar a partida ${i + 1}`}><IconClose /></button>
                  </li>
                ))}
              </ul>
              {failure === 'save' && <p className="notice">Não deu para salvar. Confira a conexão e tente de novo: a leitura não se perde.</p>}
              <button className="paint" onClick={save} disabled={step === 'saving' || !(plan.add.length + plan.update.length)}>
                {step === 'saving' ? 'Salvando…' : plan.add.length + plan.update.length ? `Salvar ${plan.add.length + plan.update.length} ${plan.add.length + plan.update.length === 1 ? 'partida' : 'partidas'}` : 'Nada novo para salvar'}
              </button>
            </>
          )}
        </div>
      </div>

      {picking !== null && (
        <Picker
          meta={meta} rank={rank} title="Qual campeão?" taken={NONE}
          lane={mode === 'detail' && match ? LANES[picking % 5] : undefined}
          onPick={(id) => {
            if (mode === 'detail') {
              patch(picking, { champion: id });
              chosen.current.add(picking);
              setGuesses((g) => g.filter((i) => i !== picking));
            } else {
              setFilled(rows[picking].champion ? null : id);
              // Corrigir um palpite corrige as outras linhas com o mesmo palpite: são o mesmo retrato
              const guess = rows[picking].unsure ? rows[picking].champion : null;
              setRows(rows.map((r, i) => (i === picking || (guess && r.unsure && r.champion === guess) ? { ...r, champion: id, unsure: false } : r)));
            }
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

const NONE: string[] = [];
