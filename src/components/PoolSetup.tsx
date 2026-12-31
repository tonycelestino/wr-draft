import { useState } from 'react';
import { champIcon, laneLabel, LANES } from '../data';
import { MAX_POOL, type Lane, type Meta, type Pool, type Rank } from '../types';
import { IconBack, IconCheck, IconClose, IconPlus, LaneIcon } from './Icons';
import { Picker } from './Picker';

interface Props {
  meta: Meta;
  rank: Rank;
  initial: Pool;
  /** Primeira vez: não dá para fechar sem salvar. */
  first: boolean;
  name?: string;
  onSave: (pool: Pool) => Promise<boolean>;
  onClose: () => void;
}

/** Cadastro do pool: primeiro as rotas que a pessoa joga, depois até três favoritos em cada uma. */
export function PoolSetup({ meta, rank, initial, first, name, onSave, onClose }: Props) {
  const started = Object.keys(initial).length > 0;
  const [step, setStep] = useState<'lanes' | 'champs'>(started ? 'champs' : 'lanes');
  const [lanes, setLanes] = useState<Lane[]>(() => LANES.map((l) => l.id).filter((l) => initial[l]));
  const [pool, setPool] = useState<Pool>(initial);
  const [target, setTarget] = useState<Lane | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (lane: Lane) => setLanes(lanes.includes(lane) ? lanes.filter((l) => l !== lane) : LANES.map((l) => l.id).filter((l) => l === lane || lanes.includes(l)));
  const of = (lane: Lane) => (pool[lane] ?? []).filter((id) => meta.champions[id]);
  const missing = lanes.filter((l) => !of(l).length);
  const thin = lanes.some((l) => of(l).length === 1);

  const save = async () => {
    setBusy(true);
    await onSave(Object.fromEntries(lanes.map((l) => [l, of(l)])));
    setBusy(false);
    onClose();
  };

  return (
    <div className="sheet setup" role="dialog" aria-modal="true" aria-label="Seus favoritos">
      <div className="sheet__bar">
        {step === 'champs' ? (
          <button className="icon" onClick={() => setStep('lanes')} aria-label="Voltar para as rotas"><IconBack /></button>
        ) : <span />}
        <span className="eyebrow">Passo {step === 'lanes' ? 1 : 2} de 2</span>
        {first ? <span className="setup__gap" /> : <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>}
      </div>

      {step === 'lanes' ? (
        <div className="setup__body">
          <header>
            <h1>Quais rotas você joga?</h1>
            <p className="muted">{first && name ? `Bem-vindo, ${name}. ` : ''}Marque todas as que você costuma pegar. Dá para mudar depois.</p>
          </header>
          <div className="setup__lanes">
            {LANES.map((l) => {
              const on = lanes.includes(l.id);
              return (
                <button key={l.id} className={on ? 'on' : ''} role="checkbox" aria-checked={on} onClick={() => toggle(l.id)}>
                  <LaneIcon lane={l.id} size={26} />
                  <span>{l.label}</span>
                  <i>{on && <IconCheck />}</i>
                </button>
              );
            })}
          </div>
          <div className="setup__foot">
            <button className="btn btn--wide" disabled={!lanes.length} onClick={() => setStep('champs')}><span>Continuar</span></button>
          </div>
        </div>
      ) : (
        <div className="setup__body">
          <header>
            <h1>Seus favoritos</h1>
            <p className="muted">Até {MAX_POOL} por rota, em ordem de preferência: o primeiro é o seu principal.</p>
          </header>
          {lanes.map((lane) => {
            const ids = of(lane);
            return (
              <section key={lane} className="setup__lane">
                <h2><LaneIcon lane={lane} size={16} /> {laneLabel(lane)}</h2>
                <div className="slots slots--pool">
                  {Array.from({ length: MAX_POOL }, (_, i) => {
                    const c = ids[i] ? meta.champions[ids[i]] : null;
                    return c ? (
                      <button key={i} className="slot slot--full" onClick={() => setPool({ ...pool, [lane]: ids.filter((id) => id !== c.id) })} aria-label={`Remover ${c.name} de ${laneLabel(lane)}`}>
                        <img src={champIcon(meta, c)} alt="" />
                        <span className="slot__x"><IconClose /></span>
                        <span className="slot__name">{c.name}</span>
                      </button>
                    ) : (
                      <button key={i} className="slot" disabled={i > ids.length} onClick={() => setTarget(lane)} aria-label={`Adicionar favorito em ${laneLabel(lane)}`}>
                        <IconPlus />
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <div className="setup__foot">
            <p className="muted note">
              {missing.length
                ? `Falta escolher pelo menos um campeão em ${missing.map(laneLabel).join(', ')}.`
                : thin
                  ? 'Com 2 ou 3 favoritos por rota você tem alternativa quando um for banido.'
                  : 'Tudo certo. O draft já vai abrir com eles.'}
            </p>
            <button className="btn btn--wide" disabled={busy || !!missing.length} onClick={save}><span>{busy ? 'Salvando…' : 'Salvar favoritos'}</span></button>
          </div>
        </div>
      )}

      {target && (
        <Picker meta={meta} rank={rank} title={`Favorito em ${laneLabel(target)}`} lane={target} taken={of(target)} onClose={() => setTarget(null)}
          onPick={(id) => { setPool({ ...pool, [target]: [...of(target), id].slice(0, MAX_POOL) }); setTarget(null); }} />
      )}
    </div>
  );
}
