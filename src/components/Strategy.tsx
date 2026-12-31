import { useEffect, useMemo, useState } from 'react';
import { champIcon, champSplash, laneLabel } from '../data';
import { draftKey, generate, parse, StrategyError, summary, type Failure, type Section } from '../strategy';
import type { DraftState, Meta, Rank } from '../types';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import { IconClose } from './Icons';

interface Props {
  meta: Meta;
  rank: Rank;
  draft: DraftState;
  onClose: () => void;
}

const WHY: Record<Failure, string> = {
  offline: 'Sem conexão para gerar a estratégia.',
  not_configured: 'A estratégia por IA ainda não foi ativada neste app.',
  limit: 'Você atingiu o limite de estratégias de hoje.',
  auth: 'Sua sessão expirou. Saia da conta e entre de novo para gerar a estratégia.',
  error: 'Não deu para gerar a estratégia agora.',
};

/** O ícone de cada seção do plano, pelo título (os da IA e os do resumo offline). Ameaças levam o acento dos inimigos. */
const SECTION_ICON: [RegExp, IconName, string?][] = [
  [/vitória/i, 'vitoria'],
  [/níveis|começo/i, 'early'],
  [/meio de jogo/i, 'mid'],
  [/fim de jogo/i, 'late'],
  [/ameaças/i, 'inimigos', 'var(--enemy)'],
  [/lutas/i, 'luta'],
  [/item/i, 'itens'],
  [/confrontos/i, 'confronto'],
  [/seu time/i, 'aliados', 'var(--ally)'],
  [/build/i, 'build'],
  [/de olho/i, 'visao'],
];

function Sections({ list }: { list: Section[] }) {
  return (
    <>
      {list.map((s, i) => {
        const bullets = s.lines.filter((l) => l.startsWith('- '));
        const prose = s.lines.filter((l) => !l.startsWith('- '));
        const [, icon, accent] = SECTION_ICON.find(([re]) => re.test(s.title)) ?? [];
        return (
          <section key={i} className="plan__sec">
            <h3>{icon && <Icon name={icon} size={22} accent={accent} />}{s.title}</h3>
            {prose.map((l, k) => <p key={k}>{l}</p>)}
            {bullets.length > 0 && <ul>{bullets.map((l, k) => <li key={k}>{l.slice(2)}</li>)}</ul>}
          </section>
        );
      })}
    </>
  );
}

/** Tela para ler durante o carregamento da partida: letra grande, uma coluna, sem nada para tocar. */
export function Strategy({ meta, rank, draft, onClose }: Props) {
  const me = meta.champions[draft.pick!];
  const key = draftKey(meta, rank, draft);
  const [text, setText] = useState('');
  const [state, setState] = useState<'loading' | 'done' | Failure>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setText('');
    setState('loading');
    generate(meta, rank, draft, setText, abort.signal).then(
      () => setState('done'),
      (err) => {
        if (!abort.signal.aborted) setState(err instanceof StrategyError ? err.reason : 'error');
      },
    );
    return () => abort.abort();
    // A chave já resume o draft; o objeto muda de identidade a cada render do pai
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sections = useMemo(() => parse(text), [text]);
  const facts = useMemo(() => summary(meta, draft), [meta, draft]);
  const failed = state !== 'loading' && state !== 'done';
  const enemies = draft.enemies.filter((id): id is string => !!id && !!meta.champions[id]);

  return (
    <div className="sheet plan" role="dialog" aria-modal="true" aria-label={`Estratégia com ${me.name}`}>
      <div className="hero">
        <div className="hero__art" style={{ backgroundImage: `url(${champSplash(me)})` }} />
        <button className="icon hero__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        <div className="hero__text">
          <p className="eyebrow">Estratégia · {laneLabel(draft.lane)}</p>
          <h1>{me.name}</h1>
        </div>
      </div>

      <div className="sheet__body plan__body" aria-live="polite" aria-busy={state === 'loading'}>
        {enemies.length > 0 && (
          <div className="plan__vs">
            <span>contra</span>
            {enemies.map((id) => <img key={id} src={champIcon(meta, meta.champions[id])} alt={meta.champions[id].name} title={meta.champions[id].name} />)}
          </div>
        )}

        {!failed && <Sections list={sections} />}
        {state === 'loading' && <p className="plan__wait">{sections.length ? 'Escrevendo…' : 'Lendo o draft e montando o plano…'}</p>}

        {failed && (
          <>
            <p className="notice">
              {WHY[state]} Este é o resumo pelos dados do app.
              {(state === 'error' || state === 'offline') && <> <button className="link" onClick={() => setAttempt(attempt + 1)}>Tentar de novo</button></>}
            </p>
            <Sections list={facts} />
          </>
        )}

        {state === 'done' && <p className="plan__foot muted">Plano gerado por IA a partir do draft e dos dados do patch {meta.patch ?? '?'}. Adapte ao que acontecer na partida.</p>}
      </div>
    </div>
  );
}
