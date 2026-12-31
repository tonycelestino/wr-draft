import { SYNERGY_LABEL, THREAT_LABEL, type DraftScore, type Edge } from '../engine';
import { ReasonIcon } from './Icons';

const LEAD: Record<DraftScore['lead'], string> = { mine: 'Seu time sai na frente', theirs: 'Os inimigos saem na frente', even: 'Draft equilibrado' };

const line = (e: Edge) =>
  e.kind === 'counter' ? (
    <><strong>{e.from.name}</strong> countera <strong>{e.to.name}</strong> <span>· {THREAT_LABEL[e.grade]}</span></>
  ) : (
    <><strong>{e.from.name}</strong> + <strong>{e.to.name}</strong> <span>· sinergia {SYNERGY_LABEL[e.grade]}</span></>
  );

/** Os dois times lado a lado, fator por fator, com os pares que renderam pontos. */
export function Scoreboard({ score }: { score: DraftScore }) {
  const proof = [...score.edges.map((e, i) => ({ key: `e${i}`, side: e.side, body: line(e) })), ...score.notes.map((n, i) => ({ key: `n${i}`, side: n.side === 'mine' ? ('theirs' as const) : ('mine' as const), body: <>{n.side === 'mine' ? 'Seu time' : 'Inimigos'}: {n.text.toLowerCase()}</> }))];
  return (
    <section className="block board" aria-label="Placar do draft">
      <div className="block__head">
        <h2>Placar do draft</h2>
        {score.partial && <span className="muted">parcial: faltam picks</span>}
      </div>
      <div className={`board__total board__total--${score.lead}`}>
        <b className="ally" aria-label={`Seu time: ${score.mine} pontos`}>{score.mine}</b>
        <p>{LEAD[score.lead]}</p>
        <b className="enemy" aria-label={`Inimigos: ${score.theirs} pontos`}>{score.theirs}</b>
      </div>
      <ul className="board__rows">
        {score.factors.map((f) => (
          <li key={f.key} aria-label={`${f.label}: seu time ${Math.round(f.mine)}, inimigos ${Math.round(f.theirs)}, de ${f.max}`}>
            <span className="board__n">{Math.round(f.mine)}</span>
            <span className="board__bar board__bar--mine" aria-hidden="true"><i style={{ width: `${(f.mine / f.max) * 100}%` }} /></span>
            <span className="board__label">{f.label}</span>
            <span className="board__bar board__bar--theirs" aria-hidden="true"><i style={{ width: `${(f.theirs / f.max) * 100}%` }} /></span>
            <span className="board__n">{Math.round(f.theirs)}</span>
          </li>
        ))}
      </ul>
      {proof.length > 0 && (
        <details className="board__proof">
          <summary>Ver a conta ({proof.length})</summary>
          <ul>
            {proof.map((p) => (
              <li key={p.key} className={p.side === 'mine' ? 'good' : 'bad'}>
                <ReasonIcon kind={p.side === 'mine' ? 'good' : 'bad'} />
                <span>{p.body}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="muted hint">Força modelada pelos dados do app, não chance de vitória. Confronto ou sinergia sem registro conta como neutro.</p>
    </section>
  );
}
