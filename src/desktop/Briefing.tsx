import { useEffect, useMemo, useRef, useState } from 'react';
import { answers, NEED_THREAT } from '../answers';
import { assetIcon, champIcon, champSplash, laneLabel } from '../data';
import { draftScore } from '../engine';
import { draftKey, generate, isLevelLine, parse, powerCurve, StrategyError, summary, type Failure, type Level, type Section } from '../strategy';
import { IconClose } from '../components/Icons';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Champion, DraftState, Meta, Rank } from '../types';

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

const LEAD = /vitória/i;
/** As três fases da partida, na ordem em que a linha do tempo as mostra. */
const PHASES: [RegExp, IconName][] = [
  [/níveis|começo/i, 'early'],
  [/meio de jogo/i, 'mid'],
  [/fim de jogo/i, 'late'],
];
/** O ícone e o tom de cada cartão, pelo título (os da IA e os do resumo pelos dados). */
const CARDS: [RegExp, IconName, string?][] = [
  [/ameaças/i, 'inimigos', 'enemy'],
  [/lutas/i, 'luta'],
  [/item/i, 'itens'],
  [/confrontos/i, 'confronto'],
  [/seu time/i, 'aliados', 'ally'],
  [/de olho/i, 'visao'],
];

const LEVEL_LABEL: Record<Level, string> = { 1: 'Força baixa', 2: 'Força média', 3: 'Força alta' };
const join = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} e ${words[words.length - 1]}` : words[0]);

const VERDICT = { mine: 'Seu time sai na frente', theirs: 'Os inimigos saem na frente', even: 'Draft equilibrado' } as const;

/** Texto de uma seção. Um item que começa com o nome de um inimigo ganha o rosto dele ao lado. */
function Lines({ lines, faces }: { lines: string[]; faces: (name: string) => string | null }) {
  const bullets = lines.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
  // A linha "Força: …" de cada fase vira a curva, não texto
  const prose = lines.filter((l) => !l.startsWith('- ') && !isLevelLine(l));
  return (
    <>
      {prose.map((l, i) => <p key={i}>{l}</p>)}
      {bullets.length > 0 && (
        <ul>
          {bullets.map((l, i) => {
            const cut = l.indexOf(':');
            const face = cut > 0 ? faces(l.slice(0, cut).trim()) : null;
            return face ? (
              <li key={i} className="who"><img src={face} alt="" /><span><b>{l.slice(0, cut + 1)}</b>{l.slice(cut + 1)}</span></li>
            ) : (
              <li key={i}>{l}</li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * O plano de jogo no desktop: a ilustração de um lado e, do outro, a condição de vitória em destaque,
 * as três fases numa linha do tempo e os cartões de luta. Mesmo texto e mesmos dados da tela do celular.
 */
export function Briefing({ meta, rank, draft, onClose }: Props) {
  const me = meta.champions[draft.pick!];
  const key = draftKey(meta, rank, draft);
  const [text, setText] = useState('');
  const [state, setState] = useState<'loading' | 'done' | Failure>('loading');
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);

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
    box.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const failed = state !== 'loading' && state !== 'done';
  const written = useMemo(() => parse(text), [text]);
  const facts = useMemo(() => summary(meta, draft), [meta, draft]);
  const board = useMemo(() => draftScore(meta, rank, draft), [meta, rank, draft]);
  const enemies = draft.enemies.map((id) => (id ? meta.champions[id] : null)).filter((c): c is Champion => !!c);
  const build = me.builds.find((b) => b.lane === draft.lane) ?? me.builds[0];
  const keystone = build?.runes.find((r) => meta.runes[r]?.keystone) ?? build?.runes[0];

  // No resumo pelos dados, a build já aparece ao lado, sob o nome do campeão
  const sections: Section[] = failed ? facts.filter((s) => !/build/i.test(s.title)) : written;
  const lead = sections.find((s) => LEAD.test(s.title));
  const phases = PHASES.map(([re, icon]) => ({ icon, sec: sections.find((s) => re.test(s.title)) })).filter((p): p is { icon: IconName; sec: Section } => !!p.sec);
  const cards = sections.filter((s) => s !== lead && !phases.some((p) => p.sec === s));
  const row = (kind: 'items' | 'runes' | 'spells', slugs: string[], names: Record<string, { name: string } | undefined>) =>
    slugs.map((slug, i) => (
      <span key={i} className={`dk-brief__chip ${kind === 'runes' ? 'rune' : ''}`}><img src={assetIcon(kind, slug)} alt="" loading="lazy" />{names[slug]?.name ?? slug}</span>
    ));
  // Força por fase: só quando o plano traz as três linhas (plano antigo ou ainda chegando não desenha pela metade)
  const curve = useMemo(() => (failed ? null : powerCurve(written)), [failed, written]);
  // Itens de resposta: vêm dos dados do app, não da IA; entram quando o plano terminou de chegar
  const replies = useMemo(() => (state === 'loading' ? [] : answers(meta, rank, draft)), [state, meta, rank, draft]);
  const swaps = replies.filter((a) => a.swaps.length);
  const uncovered = replies.filter((a) => !a.swaps.length);
  const itemName = (slug: string) => meta.items[slug]?.name ?? slug;
  const replyBlock = replies.length > 0 && (
    <section className="dk-replies" aria-label="Itens de resposta">
      <p className="dk-replies__head">
        <b><Icon name="itens" size={16} />Itens de resposta</b>
        <span>
          {swaps.length ? 'trocas que o guia registra para este time inimigo' : 'pelos dados do app'}
          {uncovered.length > 0 && ` · ${swaps.length ? 'também ' : 'este time '}tem ${join(uncovered.map((a) => NEED_THREAT[a.need]))}, sem troca registrada`}
        </span>
      </p>
      {swaps.length > 0 && (
        <div className="dk-replies__row">
          {swaps.map((a) => a.swaps.map((sw, i) => (
            <p key={`${a.need}${i}`} className="dk-reply" title={`${a.label}: ${a.why} Troque ${itemName(sw.out)} por ${itemName(sw.in)}.`}>
              <img src={assetIcon('items', sw.in)} alt="" />
              <span><b>{itemName(sw.in)}</b><small>no lugar de {itemName(sw.out)} · {a.label.toLowerCase()}: {a.why}</small></span>
            </p>
          )))}
        </div>
      )}
    </section>
  );
  const face = (name: string) => {
    const c = enemies.find((e) => e.name.toLowerCase() === name.toLowerCase());
    return c ? champIcon(meta, c) : null;
  };

  return (
    <div className="dk-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dk-brief ${failed ? 'dk-brief--facts' : ''}`} role="dialog" aria-modal="true" aria-label={`Estratégia com ${me.name}`} tabIndex={-1} ref={box}>
        <div className="dk-brief__art">
          <div className="dk-brief__img" style={{ backgroundImage: `url(${champSplash(me)})` }} />
          <div className="dk-brief__name">
            <p className="eyebrow">Plano de jogo · {laneLabel(draft.lane)}</p>
            <h1>{me.name}</h1>
            {build && (
              <div className="dk-brief__kit" aria-label="Sua build">
                <span>Sua build</span>
                {build.core.map((slug) => <img key={slug} src={assetIcon('items', slug)} alt={meta.items[slug]?.name ?? slug} title={meta.items[slug]?.name ?? slug} />)}
                <i aria-hidden="true" />
                {build.spells.map((slug) => <img key={slug} src={assetIcon('spells', slug)} alt={meta.spells[slug]?.name ?? slug} title={meta.spells[slug]?.name ?? slug} />)}
                {keystone && <><i aria-hidden="true" /><img className="rune" src={assetIcon('runes', keystone)} alt={meta.runes[keystone]?.name ?? keystone} title={meta.runes[keystone]?.name ?? keystone} /></>}
              </div>
            )}
          </div>
        </div>
        <button className="icon dk-brief__close" onClick={onClose} aria-label="Fechar"><IconClose /></button>

        <div className="dk-brief__body" aria-live="polite" aria-busy={state === 'loading'}>
          {(enemies.length > 0 || board) && (
            <header className="dk-brief__top">
              {enemies.length > 0 && (
                <div className="dk-brief__vs">
                  <span>contra</span>
                  {enemies.map((e) => <img key={e.id} src={champIcon(meta, e)} alt={e.name} title={e.name} />)}
                </div>
              )}
              {board && (
                <p className="dk-brief__score" title="Placar do draft: força modelada pelos dados do app, não chance de vitória">
                  <b className="ally">{board.mine}</b><i>×</i><b className="enemy">{board.theirs}</b>
                  <span>{VERDICT[board.lead]}</span>
                </p>
              )}
            </header>
          )}

          {failed && (
            <p className="notice">
              {WHY[state]} Este é o resumo pelos dados do app.
              {(state === 'error' || state === 'offline') && <> <button className="link" onClick={() => setAttempt(attempt + 1)}>Tentar de novo</button></>}
            </p>
          )}

          {lead && (
            <section className="dk-brief__lead">
              <h3><Icon name="vitoria" size={22} />{lead.title}</h3>
              {lead.lines.filter((l) => !isLevelLine(l)).map((l, i) => <p key={i}>{l.replace(/^- /, '')}</p>)}
            </section>
          )}

          {phases.length > 0 && (
            <ol className="dk-phases" style={{ gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))` }}>
              {phases.map(({ icon, sec }) => {
                const level = curve?.find((p) => p.phase === icon)?.level;
                return (
                <li key={sec.title}>
                  <p className="dk-phases__head">
                    <span className="dk-phases__node"><Icon name={icon} size={24} /></span>
                    {level && (
                      <span className={`dk-phases__lvl dk-phases__lvl--${level}`}>
                        <span aria-hidden="true"><i /><i /><i /></span>{LEVEL_LABEL[level]}
                      </span>
                    )}
                  </p>
                  <h3>{sec.title}</h3>
                  <Lines lines={sec.lines} faces={face} />
                </li>
                );
              })}
            </ol>
          )}

          {cards.length > 0 && (
            <div className="dk-brief__cards">
              {cards.map((sec) => {
                const [, icon, tone] = CARDS.find(([re]) => re.test(sec.title)) ?? [];
                return (
                  <section key={sec.title} className={tone ?? ''}>
                    <h3>{icon && <Icon name={icon} size={22} accent={tone ? `var(--${tone})` : undefined} />}{sec.title}</h3>
                    <Lines lines={sec.lines} faces={face} />
                  </section>
                );
              })}
            </div>
          )}

          {replyBlock}

          {failed && build && (
            <section className="dk-brief__build">
              <h3><Icon name="build" size={22} />Build de {laneLabel(build.lane)}</h3>
              <div className="dk-brief__rows">
                <p><span>Início</span><span className="dk-brief__line">{row('items', [...build.start, ...build.boots], meta.items)}</span></p>
                <p><span>Core</span><span className="dk-brief__line">{row('items', build.core, meta.items)}</span></p>
                <p><span>Final</span><span className="dk-brief__line">{row('items', build.final, meta.items)}</span></p>
                <p><span>Runas</span><span className="dk-brief__line">{row('runes', build.runes, meta.runes)}</span></p>
                <p><span>Feitiços</span><span className="dk-brief__line">{row('spells', build.spells, meta.spells)}</span></p>
              </div>
            </section>
          )}

          {state === 'loading' && <p className="dk-brief__wait">{written.length ? 'Escrevendo…' : 'Lendo o draft e montando o plano…'}</p>}

          {state === 'done' && <p className="dk-brief__foot">Plano gerado por IA a partir do draft e dos dados do patch {meta.patch ?? '?'}. Adapte ao que acontecer na partida.</p>}
        </div>
      </div>
    </div>
  );
}
