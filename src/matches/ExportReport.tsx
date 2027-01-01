import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { IconClose } from '../components/Icons';
import { canShareFile, deliver } from '../share';
import type { Meta, Rank } from '../types';
import { fetchCatalog } from './insight';
import { dec, RESULT_PT } from './parts';
import { matchTitle } from './phrases';
import { matchReport, reportContents, type Report } from './report';
import type { Match } from './stats';

interface Props {
  meta: Meta;
  rank: Rank;
  match: Match;
  /** Todas as partidas do arquivo, para o histórico com o campeão. */
  matches: Match[];
  onClose: () => void;
}

type State = { step: 'building'; done: number; total: number } | { step: 'ready'; report: Report; thumb: string } | { step: 'failed' };

const fileSize = (bytes: number) => (bytes >= 1048576 ? `${dec(bytes / 1048576, 1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * A janela de exportar: monta o relatório em PDF no aparelho e entrega pela folha de compartilhar (ou como download).
 * O arquivo fica pronto antes do toque que o entrega, porque o iPad só abre a folha de compartilhar em resposta direta a um toque.
 */
export function ExportReport({ meta, rank, match, matches, onClose }: Props) {
  const uid = useId();
  const box = useRef<HTMLDivElement>(null);
  // O relatório é o da partida como ela estava quando a janela abriu: uma sincronização no meio não o refaz
  const input = useRef({ meta, rank, match, matches });
  // As folhas previstas pelos prints; o relatório pronto diz as que saíram (uma leitura longa rende folha de continuação)
  const planned = useMemo(() => reportContents(input.current.match), []);
  const [state, setState] = useState<State>({ step: 'building', done: 0, total: planned.length });
  const contents = state.step === 'ready' ? state.report.contents : planned;
  const [sent, setSent] = useState<'' | 'shared' | 'downloaded' | 'failed'>('');
  const [attempt, setAttempt] = useState(0);
  const sharing = useMemo(() => canShareFile('application/pdf'), []);
  const champ = match.champion ? meta.champions[match.champion] : null;

  useEffect(() => {
    let alive = true;
    let thumb = '';
    setState({ step: 'building', done: 0, total: planned.length });
    fetchCatalog()
      .then((catalog) => matchReport({ ...input.current, catalog }, (done, total) => alive && setState({ step: 'building', done, total })))
      .then(
        (report) => {
          if (!alive) return;
          thumb = URL.createObjectURL(report.pages[0]);
          setState({ step: 'ready', report, thumb });
        },
        () => alive && setState({ step: 'failed' }),
      );
    return () => {
      alive = false;
      if (thumb) URL.revokeObjectURL(thumb);
    };
  }, [attempt, planned.length]);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = () => {
    if (state.step !== 'ready') return;
    setSent('');
    deliver(state.report.pdf, state.report.name, `Análise de partida · ${state.report.title}`).then(
      (how) => setSent(how === 'cancelled' ? '' : how),
      () => setSent('failed'),
    );
  };

  const status =
    state.step === 'building' ? `Montando a folha ${Math.min(state.done + 1, state.total)} de ${state.total}…`
    : state.step === 'failed' ? 'Não deu para montar o relatório agora.'
    : sent === 'downloaded' ? `PDF salvo nos downloads: ${state.report.name}`
    : sent === 'shared' ? 'PDF entregue.'
    : sent === 'failed' ? 'Não deu para entregar o arquivo. Tente de novo.'
    : `PDF pronto: ${state.report.name}`;

  return (
    <div className="sheet mp-export" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} tabIndex={-1} ref={box}>
      <div className="sheet__bar">
        <h2 id={`${uid}-title`}>Exportar relatório</h2>
        <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
      </div>
      <div className="mp-export__body">
        <div className="mp-export__thumb">
          {state.step === 'ready' ? (
            <img src={state.thumb} alt="Primeira folha do relatório: o resumo da partida e a leitura" />
          ) : (
            <span className={state.step === 'building' ? 'plan__wait' : ''} aria-hidden="true">PDF</span>
          )}
        </div>
        <div className="mp-export__info">
          <p className="mp-export__title">{matchTitle(champ, match.lane)} · {RESULT_PT[match.result]}</p>
          <p className="mp-export__sub">
            PDF em A4 · {contents.length} folhas{state.step === 'ready' ? ` · ${fileSize(state.report.pdf.size)}` : ''}
          </p>
          <ol className="mp-export__pages">
            {contents.map((c, i) => <li key={i}><b>{i + 1}</b>{c}</li>)}
          </ol>
          <p className="mp-fine">Sem apelidos: o relatório mostra só campeões e rotas.</p>
        </div>
      </div>
      <div className="mp-export__foot">
        <p className={state.step === 'failed' || sent === 'failed' ? 'bad' : ''} role="status">{status}</p>
        {state.step === 'failed' ? (
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}><span>Tentar de novo</span></button>
        ) : (
          <button className="btn" onClick={send} disabled={state.step !== 'ready'}><span>{sharing ? 'Compartilhar ou salvar' : 'Baixar PDF'}</span></button>
        )}
        <button className="btn btn--ghost" onClick={onClose}><span>Fechar</span></button>
      </div>
    </div>
  );
}
