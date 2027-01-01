import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fmtBar, fmtMove, laneLabel } from '../data';
import { lastMove, verdict, type DraftScore, type Factor } from '../engine';
import { LaneIcon } from './Icons';

/** Pontos da barra que enchem a linha de um fator. */
const FACTOR_SPAN = 6;
/** A escala da barra: vai de 35 a 65, onde quase todo draft cai, com as marcas que dizem isso. */
export const TICKS = [40, 45, 50, 55, 60];
export const along = (points: number) => Math.max(0, Math.min(100, ((points - 35) / 30) * 100));

/** O que a última mudança do draft fez com a barra. Mudança que não mexe em pick nem em rota (um ban) não apaga o aviso. */
export function useMove(score: DraftScore) {
  const prev = useRef(score);
  const [move, setMove] = useState<ReturnType<typeof lastMove>>(null);
  useEffect(() => {
    const seats = (s: DraftScore) => s.seats.map((x) => x.side + x.champ.id + x.lane).join();
    if (seats(prev.current) !== seats(score) || prev.current.mine !== score.mine) setMove(lastMove(prev.current, score));
    prev.current = score;
  }, [score]);
  return move;
}

/** De que lado um fator pesa, com o tamanho da linha de 0 a 100. */
export const factorSide = (f: Factor) => {
  const v = Math.round(f.points * 10) / 10;
  return { side: v > 0 ? ('mine' as const) : v < 0 ? ('theirs' as const) : null, size: Math.min(100, (Math.abs(f.points) / FACTOR_SPAN) * 100), text: fmtMove(Math.abs(f.points)).replace('+', '') };
};

/** A barra de 100 pontos no celular: os dois lados, a escala, o último movimento, os fatores e a conta por campeão. */
export function Scoreboard({ score }: { score: DraftScore }) {
  const move = useMove(score);
  const started = score.seats.length > 0;
  return (
    <section className="block board" aria-label="Previsão do draft">
      <div className="block__head">
        <h2>Previsão do draft</h2>
        {started && score.partial && <span className="muted">parcial: faltam picks</span>}
      </div>
      <div className={`board__total board__total--${score.lead}`}>
        <b className="ally" aria-label={`Seu time: ${fmtBar(score.mine)} pontos`}>{fmtBar(score.mine)}</b>
        <p>{started ? verdict(score) : 'Começa meio a meio'}</p>
        <b className="enemy" aria-label={`Inimigos: ${fmtBar(score.theirs)} pontos`}>{fmtBar(score.theirs)}</b>
        <div className="board__gauge" aria-hidden="true" style={{ '--at': `${along(score.mine)}%` } as CSSProperties}>
          <i />
          {TICKS.map((t) => <span key={t} style={{ left: `${along(t)}%` }}>{t}</span>)}
        </div>
      </div>
      {move && <p className="board__move" role="status">{move.text}: <b className={move.points > 0 ? 'ally' : move.points < 0 ? 'enemy' : ''}>{fmtMove(move.points)}</b></p>}
      {started ? (
        <>
          <ul className="board__rows">
            {score.factors.map((f) => {
              const { side, size, text } = factorSide(f);
              return (
                <li key={f.key} aria-label={`${f.label}: ${fmtMove(f.points)} para o seu time`}>
                  <span className="board__n ally">{side === 'mine' && text}</span>
                  <span className="board__bar board__bar--mine" aria-hidden="true">{side === 'mine' && <i style={{ width: `${size}%` }} />}</span>
                  <span className="board__label">{f.label}</span>
                  <span className="board__bar board__bar--theirs" aria-hidden="true">{side === 'theirs' && <i style={{ width: `${size}%` }} />}</span>
                  <span className="board__n enemy">{side === 'theirs' && text}</span>
                </li>
              );
            })}
          </ul>
          <details className="board__proof">
            <summary>Ver a conta de cada campeão</summary>
            <ul>
              {score.seats.map((s) => (
                <li key={s.side + s.champ.id}>
                  <LaneIcon lane={s.lane} size={16} />
                  <span>
                    <strong className={s.side === 'mine' ? 'ally' : 'enemy'}>{s.champ.name}</strong> · {laneLabel(s.lane)} <b>{fmtMove(s.points)}</b>
                    <span className="board__why">{s.why.map((w) => `${w.text} (${fmtMove(w.points)})`).join(' · ')}</span>
                  </span>
                </li>
              ))}
              {score.notes.map((n) => (
                <li key={n.side + n.text}><span>{n.side === 'mine' ? 'Seu time' : 'Inimigos'}: {n.text.toLowerCase()} <b>{fmtMove(n.points)}</b></span></li>
              ))}
            </ul>
          </details>
          <p className="muted hint">Estimativa só pelo draft. Os sinais são do ponto de vista do seu time: + ajuda, − atrapalha. O que não tem registro conta como neutro.</p>
        </>
      ) : (
        <p className="muted hint">Cada pick, dos dois lados, empurra a barra.</p>
      )}
    </section>
  );
}
