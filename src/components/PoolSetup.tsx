import { useEffect, useRef, useState } from 'react';
import { champIcon, laneLabel, LANES, RANKS } from '../data';
import { MAX_POOL, type Lane, type Meta, type Pool, type Rank } from '../types';
import { IconBack, IconCheck, IconClose, IconPlus, LaneIcon } from './Icons';
import { Picker } from './Picker';

interface Props {
  meta: Meta;
  rank: Rank;
  onRank: (rank: Rank) => void;
  /** Cadastro: a rota principal escolhida. */
  onMain: (lane: Lane) => void;
  initial: Pool;
  /** Primeira vez: não dá para fechar sem salvar. */
  first: boolean;
  name?: string;
  /** Rota de onde a edição foi pedida: fica à vista e, se ainda não tem favoritos, já abre a busca. */
  focus?: Lane;
  onSave: (pool: Pool) => Promise<boolean>;
  onClose: () => void;
}

const ALL = LANES.map((l) => l.id);

/**
 * Favoritos por rota. Na primeira vez é um cadastro em dois passos (as rotas que a pessoa joga, depois
 * os campeões de cada uma); depois disso é uma tela só, com as cinco rotas abertas para pôr e tirar campeões.
 */
export function PoolSetup({ meta, rank, onRank, onMain, initial, first, name, focus, onSave, onClose }: Props) {
  // Salvar o primeiro pool muda `first` com a tela ainda aberta: o modo é o de quando ela abriu
  const [guided] = useState(first);
  const [step, setStep] = useState<'lanes' | 'champs'>('lanes');
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [picked, setPicked] = useState<Lane | null>(null);
  const [pool, setPool] = useState<Pool>(initial);
  const [target, setTarget] = useState<Lane | null>(!first && focus && !initial[focus]?.length ? focus : null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const focused = useRef<HTMLElement>(null);

  useEffect(() => {
    // entre chaves: nos navegadores novos scrollIntoView devolve uma promessa, e um efeito só pode devolver a limpeza
    focused.current?.scrollIntoView({ block: 'center' });
  }, []);

  const toggle = (lane: Lane) => setLanes(ALL.filter((l) => (l === lane) !== lanes.includes(l)));
  const of = (lane: Lane, from = pool) => (from[lane] ?? []).filter((id) => meta.champions[id]);
  const shown = guided ? lanes : ALL;
  // Sem escolha, a principal é a primeira das rotas marcadas
  const main = picked && lanes.includes(picked) ? picked : lanes[0];
  const missing = guided ? lanes.filter((l) => !of(l).length) : [];
  const thin = lanes.some((l) => of(l).length === 1);
  const empty = !ALL.some((l) => of(l).length);
  const dirty = ALL.some((l) => of(l).join() !== of(l, initial).join());

  const save = async () => {
    setBusy(true);
    if (guided && main) onMain(main);
    await onSave(Object.fromEntries(shown.map((l) => [l, of(l)])));
    setBusy(false);
    onClose();
  };

  const note = guided
    ? missing.length
      ? `Falta escolher pelo menos um campeão em ${missing.map(laneLabel).join(', ')}.`
      : thin
        ? 'Com 2 ou 3 favoritos por rota você tem alternativa quando um for banido.'
        : 'Tudo certo. O draft já vai abrir com eles.'
    : empty
      ? 'Deixe pelo menos um favorito em alguma rota.'
      : leaving
        ? 'Você tem alterações que ainda não foram salvas.'
        : dirty
          ? 'Alterações ainda não salvas.'
          : '';

  return (
    <div className="sheet setup" role="dialog" aria-modal="true" aria-label={guided ? 'Seus favoritos' : 'Editar favoritos'}>
      <div className="sheet__bar">
        {guided && step === 'champs' ? (
          <button className="icon" onClick={() => setStep('lanes')} aria-label="Voltar para as rotas"><IconBack /></button>
        ) : <span className="setup__gap" />}
        <span className="eyebrow">{guided ? `Passo ${step === 'lanes' ? 1 : 2} de 2` : 'Seu pool'}</span>
        {guided
          ? <span className="setup__gap" />
          : <button className="icon" onClick={() => (dirty ? setLeaving(true) : onClose())} aria-label="Fechar"><IconClose /></button>}
      </div>

      {guided && step === 'lanes' ? (
        <div className="setup__body">
          <header>
            <h1>Quais rotas você joga?</h1>
            <p className="muted">{name ? `Bem-vindo, ${name}. ` : ''}Marque todas e diga qual é a principal. Dá para mudar depois no perfil.</p>
          </header>
          <div className="setup__lanes">
            {LANES.map((l) => {
              const on = lanes.includes(l.id);
              return (
                <div key={l.id} className={`setup__pick ${on ? 'on' : ''}`}>
                  <button className="setup__check" role="checkbox" aria-checked={on} onClick={() => toggle(l.id)}>
                    <LaneIcon lane={l.id} size={26} />
                    <span>{l.label}</span>
                    <i>{on && <IconCheck />}</i>
                  </button>
                  {on && (
                    <button className={`setup__main ${main === l.id ? 'on' : ''}`} aria-pressed={main === l.id} aria-label={`${l.label} como rota principal`} onClick={() => setPicked(l.id)}>
                      {main === l.id ? 'Principal' : 'Tornar principal'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div>
            <h2 className="setup__ask">Estatísticas de qual elo?</h2>
            <div className="setup__elos" role="radiogroup" aria-label="Elo das estatísticas">
              {RANKS.map((r) => (
                <button key={r.id} role="radio" aria-checked={rank === r.id} className={rank === r.id ? 'on' : ''} onClick={() => onRank(r.id)}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="setup__foot">
            <button className="paint" disabled={!lanes.length} onClick={() => setStep('champs')}>Escolher campeões</button>
          </div>
        </div>
      ) : (
        <div className={`setup__body ${guided ? '' : 'setup__body--edit'}`}>
          <header>
            <h1>{guided ? 'Seus favoritos' : 'Editar favoritos'}</h1>
            <p className="muted">
              {guided
                ? `Até ${MAX_POOL} por rota, em ordem de preferência: o primeiro é o seu principal.`
                : `Toque no + para adicionar e no campeão para tirar. Até ${MAX_POOL} por rota; o primeiro é o seu principal.`}
            </p>
          </header>
          <div className="setup__list">
            {shown.map((lane) => {
              const ids = of(lane);
              return (
                <section key={lane} ref={lane === focus ? focused : undefined} className="setup__lane">
                  <h2>
                    <LaneIcon lane={lane} size={16} /> {laneLabel(lane)}
                    {!guided && <small>{ids.length ? `${ids.length} de ${MAX_POOL}` : 'sem favoritos'}</small>}
                  </h2>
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
          </div>
          <div className="setup__foot">
            {note && <p className="muted note" role="status">{note}</p>}
            {guided || dirty ? (
              <button className="paint" disabled={busy || empty || !!missing.length} onClick={save}>
                {busy ? 'Salvando…' : guided ? 'Salvar favoritos' : 'Salvar alterações'}
              </button>
            ) : (
              <button className="paint" onClick={onClose}>Concluir</button>
            )}
            {leaving && dirty && <button className="link link--center" onClick={onClose}>Sair sem salvar</button>}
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
