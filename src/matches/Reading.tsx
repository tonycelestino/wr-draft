import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { isStale, KIND_PT, LIMITS, tidyReport, type Claim, type Reading } from '../../supabase/functions/matches/reading';
import { Icon } from '../icons/Icon';
import { FAILURE_TEXT, quotaLine, type Failure, type Redo } from './api';
import { EVIDENCE_HINT, evidenceLabel, READING_WAIT, readingMode, readingNote, STALE_NOTE, TOLD_CTA, TOLD_HINT } from './phrases';
import type { Match, MatchData } from './stats';
import type { Quota } from '../quota';

/** O aviso quando a leitura não saiu. */
export const readingFailure = (state: Failure): string => (state === 'error' ? 'A leitura falhou. Tente de novo.' : FAILURE_TEXT[state]);

interface ClaimsProps {
  claims: Claim[];
  /** O nome da aba de cada evidência; sem ele a frase não aponta para lugar nenhum. */
  tabs?: Partial<Record<NonNullable<Claim['at']>, string>>;
  /** A frase cuja evidência está aberta. */
  focus?: number | null;
  onEvidence?: (claim: Claim, index: number) => void;
  label: string;
}

/** As frases da leitura, cada uma com a etiqueta de onde veio. Com evidência, a frase inteira é o botão que leva até ela. */
export function Claims({ claims, tabs, focus, onEvidence, label }: ClaimsProps) {
  return (
    <ol className="mp-claims" aria-label={label}>
      {claims.map((c, i) => {
        const tab = c.at && tabs?.[c.at];
        const inner = (
          <>
            <span className="mp-claim__top">
              <span className={`mp-tag mp-tag--${c.kind}`}>{KIND_PT[c.kind]}</span>
              {tab && <span className="mp-claim__at">{evidenceLabel(c, tab)}</span>}
            </span>
            <span className="mp-claim__text">{c.text}</span>
          </>
        );
        return (
          <li key={i}>
            {tab && onEvidence ? (
              <button type="button" className="mp-claim" aria-pressed={focus === i} onClick={() => onEvidence(c, i)}>{inner}</button>
            ) : (
              <div className="mp-claim">{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** As partes da leitura. No painel largo cada uma é uma aba; no celular, vêm uma depois da outra. */
export type Part = 'leitura' | 'plano' | 'relato';
const PARTS: { id: Part; label: string }[] = [
  { id: 'leitura', label: 'Leitura' },
  { id: 'plano', label: 'Plano' },
  { id: 'relato', label: 'Seu relato' },
];

/** As abas da leitura, no lugar do título do painel. `uid` liga cada aba ao seu conteúdo. */
export function ReadingTabs({ uid, part, onPart }: { uid: string; part: Part; onPart: (part: Part) => void }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = PARTS[(PARTS.findIndex((p) => p.id === part) + step + PARTS.length) % PARTS.length];
    onPart(next.id);
    document.getElementById(`${uid}-part-${next.id}`)?.focus();
  };
  return (
    <div className="mp-tabs" role="tablist" aria-label="Leitura da partida" onKeyDown={onKey}>
      {PARTS.map((p) => (
        <button key={p.id} type="button" role="tab" id={`${uid}-part-${p.id}`} aria-selected={p.id === part} aria-controls={`${uid}-read-panel`} tabIndex={p.id === part ? 0 : -1} onClick={() => onPart(p.id)}>
          {p.label}
        </button>
      ))}
    </div>
  );
}

interface Props {
  match: Match;
  data: MatchData;
  reading: Reading;
  tabs: ClaimsProps['tabs'];
  /** Painel largo: só a parte escolhida aparece. Sem isso, todas, uma depois da outra. */
  wide: boolean;
  part: Part;
  onPart: (part: Part) => void;
  busy: boolean;
  failure: Failure | null;
  quota: Quota | null;
  focus: number | null;
  onEvidence: (claim: Claim, index: number) => void;
  /** Pede a leitura de novo, com o relato ou a resposta. */
  onRedo: (redo: Redo) => void;
}

/** A leitura rica de uma partida: o título, as frases, o plano, o relato do jogador e a pergunta do treinador. */
export function ReadingView({ match, data, reading, tabs, wide, part, onPart, busy, failure, quota, focus, onEvidence, onRedo }: Props) {
  const uid = useId();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(match.report ?? '');
  const [answer, setAnswer] = useState<number | null>(null);
  const out = quota?.left === 0;
  const stale = isStale(reading, data);
  const told = tidyReport(draft);
  const changed = (told ?? '') !== (match.report ?? '');
  const show = (p: Part) => !wide || part === p;

  // Uma leitura nova chegou: o editor fecha e a resposta marcada era da pergunta anterior
  useEffect(() => {
    setWriting(false);
    setAnswer(null);
    setDraft(match.report ?? '');
  }, [reading.key, match.report]);

  const write = () => {
    setWriting(true);
    onPart('relato');
  };
  const redoLine = quota && <p className={`quota ${quota.left ? '' : 'quota--out'}`}>{quotaLine(quota, ['leitura', 'leituras'])}</p>;
  const picked = answer !== null ? reading.question?.options[answer] : undefined;
  const build = reading.build[0];

  return (
    <>
      {busy && <p className="plan__wait mp-lead" role="status">{READING_WAIT}</p>}
      {failure && <p className="notice">{readingFailure(failure)}</p>}
      {stale && !busy && (
        <p className="notice mp-stale">{STALE_NOTE} <button className="link" disabled={out} onClick={() => onRedo({})}>Atualizar leitura</button></p>
      )}

      {show('leitura') && (
        <>
          <p className="mp-headline">{reading.headline}</p>
          <p className="mp-fine">{readingMode(reading)} {EVIDENCE_HINT[wide ? 'wide' : 'narrow']}</p>
          <Claims claims={reading.claims} tabs={tabs} focus={focus} onEvidence={onEvidence} label="O que a leitura diz" />
          {build && tabs?.build && (
            <button type="button" className="mp-more" onClick={() => onEvidence(build, -1)}>A crítica dos seus itens está em {tabs.build}</button>
          )}
          {wide && !match.report && <button type="button" className="mp-more" disabled={busy} onClick={write}>{TOLD_CTA} Conte o que você viu</button>}
        </>
      )}

      {show('plano') && (
        <section aria-labelledby={`${uid}-plan`}>
          <h3 className="mp-h3" id={`${uid}-plan`}><Icon name="objetivo" size={16} /> Na próxima partida</h3>
          <ol className="mp-notes mp-notes--plan mp-goals">
            {reading.plan.map((g, i) => (
              <li key={i}>
                <b>{i + 1}</b>
                <div>
                  <p className="mp-goal">{g.title}</p>
                  <div className="mp-goal__line"><span>Evidência</span> {g.evidence}</div>
                  <div className="mp-goal__line"><span>Como conferir</span> {g.check}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {show('relato') && (
        <section className="mp-told" aria-labelledby={`${uid}-told`}>
          <h3 className="mp-h3" id={`${uid}-told`}><Icon name="editar" size={16} /> O que você viu</h3>
          {writing ? (
            <>
              <textarea
                id={`${uid}-report`} value={draft} maxLength={LIMITS.report} rows={5} aria-labelledby={`${uid}-told`} aria-describedby={`${uid}-hint`}
                placeholder="Ex.: nosso caçador ficou farmando e chegou atrasado nos dois últimos dragões."
                onChange={(e) => setDraft(e.target.value)}
              />
              <p className="mp-fine" id={`${uid}-hint`}>{TOLD_HINT} <span className="mp-count">{draft.length}/{LIMITS.report}</span></p>
              <div className="mp-actions">
                <button className="btn" disabled={busy || out || !changed} onClick={() => onRedo({ report: told ?? '' })}>
                  <span>{told || !match.report ? 'Reanalisar com o relato' : 'Reanalisar sem o relato'}</span>
                </button>
                <button className="link" onClick={() => { setWriting(false); setDraft(match.report ?? ''); }}>Voltar</button>
              </div>
              {redoLine}
            </>
          ) : match.report ? (
            <>
              <blockquote className="mp-report">{match.report}</blockquote>
              <button className="link" disabled={busy} onClick={write}>Editar relato</button>
            </>
          ) : (
            <>
              <p className="mp-lead">{TOLD_CTA} O que você contar entra na leitura, marcado como seu relato.</p>
              <button className="link" disabled={busy} onClick={write}>Conte o que você viu</button>
            </>
          )}
        </section>
      )}

      {show('relato') && reading.question && (
        <section className="mp-coach" aria-labelledby={`${uid}-coach`}>
          <h3 className="mp-h3" id={`${uid}-coach`}><Icon name="estrategia" size={16} /> O treinador pergunta</h3>
          <p className="mp-lead">{reading.question.text}</p>
          <div className="mp-options" role="group" aria-labelledby={`${uid}-coach`}>
            {reading.question.options.map((o, i) => (
              <button key={i} type="button" className="mp-option" aria-pressed={answer === i} disabled={busy} onClick={() => setAnswer(answer === i ? null : i)}>{o.label}</button>
            ))}
          </div>
          {picked && (
            <>
              <p className="mp-noted"><b>Anotado.</b> {picked.note}</p>
              <div className="mp-actions">
                <button className="btn" disabled={busy || out} onClick={() => onRedo({ answer: answer! })}><span>Reanalisar com a resposta</span></button>
              </div>
              {redoLine}
            </>
          )}
        </section>
      )}

      {(show('plano') || show('leitura')) && <p className="mp-fine">{readingNote(reading)}</p>}
    </>
  );
}
