import { useEffect, useMemo, useState } from 'react';
import { answers, NEED_THREAT } from '../answers';
import { assetIcon, champIcon, laneLabel } from '../data';
import { quotaText, useQuota } from '../quota';
import { draftKey, generate, isLevelLine, parse, powerCurve, StrategyError, summary, type Failure, type Level, type Phase, type Section } from '../strategy';
import type { DraftState, Meta, Rank } from '../types';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import { IconClose } from './Icons';
import { QuotaLine } from './QuotaLine';
import { ChampArt } from './ChampArt';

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
        const prose = s.lines.filter((l) => !l.startsWith('- ') && !isLevelLine(l));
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

const PHASE_LABEL: Record<Phase, string> = { early: 'Início', mid: 'Meio', late: 'Fim' };
const LEVEL_LABEL: Record<Level, string> = { 1: 'Baixa', 2: 'Média', 3: 'Alta' };

/** Onde o campeão pesa mais nesta partida: três fases, três degraus. A estimativa é da IA, junto com o plano. */
function Curve({ points }: { points: { phase: Phase; level: Level }[] }) {
  return (
    <section className="curve" aria-label="Sua força por fase">
      <h3>Sua força por fase</h3>
      <ol>
        {points.map((p) => (
          <li key={p.phase} className={`curve__p curve__p--${p.level}`} aria-label={`${PHASE_LABEL[p.phase]}: força ${LEVEL_LABEL[p.level].toLowerCase()}`}>
            <span className="curve__bar" aria-hidden="true"><i /><i /><i /></span>
            <Icon name={p.phase} size={22} />
            <span className="curve__phase">{PHASE_LABEL[p.phase]}</span>
            <b>{LEVEL_LABEL[p.level]}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** O que o time inimigo pede de item, com a troca que o guia do campeão registra. Vem dos dados, não da IA. */
function Answers({ meta, rank, draft }: { meta: Meta; rank: Rank; draft: DraftState }) {
  const all = useMemo(() => answers(meta, rank, draft), [meta, rank, draft]);
  const swaps = all.filter((a) => a.swaps.length);
  const rest = all.filter((a) => !a.swaps.length);
  const item = (slug: string) => meta.items[slug]?.name ?? slug;
  if (!all.length) {
    const none = !draft.enemies.some(Boolean);
    return (
      <section className="plan__sec answers">
        <h3><Icon name="itens" size={22} />Itens de resposta</h3>
        <p className="muted answers__rest">
          {none ? 'Registre os inimigos no draft para ver o que o time deles pede de item.' : 'Pelos dados do app, este time inimigo não pede troca de item: siga a build do guia.'}
        </p>
      </section>
    );
  }
  const join = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} e ${words[words.length - 1]}` : words[0]);
  return (
    <section className="plan__sec answers">
      <h3><Icon name="itens" size={22} />Itens de resposta</h3>
      {swaps.map((a) => (
        <div key={a.need} className="answer">
          <strong>{a.label}</strong>
          <p>{a.why}</p>
          {a.swaps.map((s, i) => (
            <p key={i} className="answer__swap">
              <img src={assetIcon('items', s.in)} alt="" />
              <span><b>{item(s.in)}</b> no lugar de {item(s.out)}</span>
            </p>
          ))}
        </div>
      ))}
      {rest.length > 0 && (
        <p className="muted answers__rest">
          Este time {swaps.length ? 'também ' : ''}tem {join(rest.map((a) => NEED_THREAT[a.need]))}; o guia não registra troca para isso.
        </p>
      )}
      <p className="muted answers__src">Pelos dados do app: kits e builds dos inimigos, trocas do guia de {meta.champions[draft.pick!]?.name}.</p>
    </section>
  );
}

/** Tela para ler durante o carregamento da partida: letra grande, uma coluna, sem nada para tocar. */
export function Strategy({ meta, rank, draft, onClose }: Props) {
  const me = meta.champions[draft.pick!];
  const key = draftKey(meta, rank, draft);
  const [text, setText] = useState('');
  const [state, setState] = useState<'loading' | 'done' | Failure>('loading');
  const [attempt, setAttempt] = useState(0);
  const quota = useQuota();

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
  const curve = useMemo(() => powerCurve(sections), [sections]);
  const facts = useMemo(() => summary(meta, rank, draft), [meta, rank, draft]);
  const failed = state !== 'loading' && state !== 'done';
  const enemies = draft.enemies.filter((id): id is string => !!id && !!meta.champions[id]);

  return (
    <div className="sheet plan" role="dialog" aria-modal="true" aria-label={`Estratégia com ${me.name}`}>
      <div className="hero">
        <ChampArt className="hero__art" champ={me} atY={0.36} zoom={1.28} />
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

        {!failed && curve && <Curve points={curve} />}
        {!failed && <Sections list={sections} />}
        {state === 'loading' && <p className="plan__wait">{sections.length ? 'Escrevendo…' : 'Lendo o draft e montando o plano…'}</p>}
        {state === 'done' && <Answers meta={meta} rank={rank} draft={draft} />}

        {failed && (
          <>
            <p className="notice">
              {state === 'limit' && quota && !quota.left ? quotaText(quota) : WHY[state]} Este é o resumo pelos dados do app.
              {(state === 'error' || state === 'offline') && <> <button className="link" onClick={() => setAttempt(attempt + 1)}>Tentar de novo</button></>}
            </p>
            <Sections list={facts} />
            <Answers meta={meta} rank={rank} draft={draft} />
          </>
        )}

        {state === 'done' && !curve && <p className="plan__foot muted">Este plano veio sem a força por fase, então a curva não aparece.</p>}
        {state === 'done' && <p className="plan__foot muted">Plano gerado por IA a partir do draft e dos dados do patch {meta.patch ?? '?'}. Adapte ao que acontecer na partida.</p>}
        {state === 'done' && <QuotaLine quota={quota} />}
      </div>
    </div>
  );
}
