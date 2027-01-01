import { useEffect, useMemo, useState } from 'react';
import { assetIcon, laneLabel } from '../data';
import { Icon } from '../icons/Icon';
import type { Meta } from '../types';
import { fetchCatalog, signed, type Catalog } from './insight';
import { Face, num } from './parts';
import { phaseText, phaseWhen } from './phrases';
import { planView, STAGE_CUTS, type StageLine } from './plan';
import type { Match, MatchData } from './stats';
import type { PlanState } from './usePlan';

const LEVEL_PT = { 1: 'força baixa', 2: 'força média', 3: 'força alta' } as const;

function Seen({ line, match, data }: { line: StageLine; match: Match; data: MatchData }) {
  if (line.never) return <p className="mp-dimtext">A partida acabou antes desta fase.</p>;
  if (!line.seen) return <p className="mp-dimtext">Sem o gráfico de ouro deste trecho.</p>;
  const { phase, marks, last } = line.seen;
  const tone = phase.trend === 'up' ? 'mp-good' : phase.trend === 'down' ? 'mp-bad' : '';
  return (
    <>
      <p><b className={tone}>{signed(phase.start)} → {signed(phase.end)} mil</b> de vantagem do seu time, {phaseWhen(phase, last)}.</p>
      <p>{phaseText(marks, last, data.duration, match.result)}</p>
    </>
  );
}

/** O plano que a Estratégia deu para este draft, ao lado do que os prints registraram. */
export function PlanPart({ meta, match, data, plan }: { meta: Meta; match: Match; data: MatchData; plan: PlanState }) {
  const [cat, setCat] = useState<Catalog | null>(null);
  useEffect(() => {
    let alive = true;
    fetchCatalog().then((c) => alive && setCat(c));
    return () => {
      alive = false;
    };
  }, []);
  const view = useMemo(() => (plan && plan !== 'offline' ? planView(meta, plan, data, cat) : null), [meta, plan, data, cat]);
  const title = <h3 className="mp-h3"><Icon name="estrategia" size={16} /> O plano e a partida</h3>;
  if (!view) {
    return (
      <>
        {title}
        <p className="mp-fine">
          {plan === undefined ? 'Procurando o plano deste draft…'
            : plan === 'offline' ? 'Não deu para buscar o plano agora. Confira a conexão e abra a partida de novo.'
            : 'Nenhuma Estratégia sua bate com os campeões desta partida. Gere a Estratégia no draft antes do jogo para comparar o plano aqui.'}
        </p>
      </>
    );
  }
  return (
    <div className="mp-plan">
      {title}
      {view.win.map((l, i) => <p key={i} className="mp-lead">{l}</p>)}
      {view.missing.length > 0 && (
        <p className="notice">
          No draft havia {view.missing.map((m) => `${meta.champions[m.id]?.name ?? m.id} (${m.team === 'ally' ? 'seu time' : 'inimigo'})`).join(', ')}, que não {view.missing.length > 1 ? 'estão' : 'está'} nesta partida. Se um retrato foi lido errado, toque nele em Time para trocar.
        </p>
      )}
      {view.stages.map((s) => (
        <section key={s.stage} className="mp-vs" aria-label={s.title}>
          <h4><Icon name={s.stage} size={18} /> {s.title}{s.level && <span className={`mp-force mp-force--${s.level}`}>{LEVEL_PT[s.level]}</span>}</h4>
          <div>
            <div><span className="mp-vs__k">O plano</span>{s.plan.map((l, i) => <p key={i}>{l}</p>)}</div>
            <div><span className="mp-vs__k">A partida</span><Seen line={s} match={match} data={data} /></div>
          </div>
        </section>
      ))}
      {view.threats.length > 0 && (
        <section className="mp-vs" aria-label="Ameaças">
          <h4><Icon name="inimigos" size={18} accent="var(--enemy)" /> Ameaças</h4>
          {view.threats.map((t, i) => (
            <div key={i}>
              <div>{i === 0 && <span className="mp-vs__k">O plano</span>}<p>{t.text}</p></div>
              <div>
                {i === 0 && <span className="mp-vs__k">A partida</span>}
                {t.players.length ? t.players.map((p) => (
                  <p key={p.champion} className="mp-vs__who">
                    <Face meta={meta} id={p.champion} size={26} />
                    <span><b>{meta.champions[p.champion!].name}</b> ({laneLabel(p.lane)}) terminou {p.kills}/{p.deaths}/{p.assists}, com {num(p.gold)} de ouro.</span>
                  </p>
                )) : <p className="mp-dimtext">Sem esse campeão entre os inimigos lidos.</p>}
              </div>
            </div>
          ))}
        </section>
      )}
      {view.item && (
        <section className="mp-vs" aria-label="Ajuste de item">
          <h4><Icon name="itens" size={18} /> Ajuste de item</h4>
          <div>
            <div><span className="mp-vs__k">O plano</span>{view.item.text.map((l, i) => <p key={i}>{l}</p>)}</div>
            <div>
              <span className="mp-vs__k">A partida</span>
              {!data.items.length ? <p className="mp-dimtext">Sem o print dos itens.</p>
                : view.item.named.length ? view.item.named.map((n) => (
                  <p key={n.slug} className="mp-vs__who">
                    <img src={assetIcon('items', n.slug)} alt="" width="26" height="26" loading="lazy" />
                    <span><b>{n.name}</b> {n.had ? 'estava no seu inventário no fim.' : 'não estava no seu inventário no fim.'}</span>
                  </p>
                )) : <p className="mp-dimtext">O plano não citou um item do catálogo.</p>}
            </div>
          </div>
        </section>
      )}
      {view.role.length > 0 && (
        <section className="mp-vs" aria-label="Seu papel nas lutas">
          <h4><Icon name="luta" size={18} /> Seu papel nas lutas</h4>
          <div>
            <div><span className="mp-vs__k">O plano</span>{view.role.map((l, i) => <p key={i}>{l}</p>)}</div>
            <div><span className="mp-vs__k">A partida</span><p className="mp-dimtext">Os prints não mostram quem você focou ou protegeu. Essa parte só você sabe.</p></div>
          </div>
        </section>
      )}
      <p className="mp-fine">
        O plano foi escrito por IA antes do jogo; os números vêm dos prints. A vantagem de ouro é do time inteiro e não diz se você seguiu o plano. O app corta as fases aos {STAGE_CUTS[0]} e aos {STAGE_CUTS[1]} minutos.
      </p>
    </div>
  );
}
