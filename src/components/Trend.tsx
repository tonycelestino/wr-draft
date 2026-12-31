import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDate, fmtPct } from '../data';
import { nearest, trendLayout, type TrendPoint } from '../trend';

const W = 320;
const H = 96;
const short = (date: string) => fmtDate(date).replace(/\.$/, '');
// Ponto decimal, como o resto dos números do app
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`;

/**
 * Uma taxa ao longo dos dias guardados. Toque, mouse ou setas do teclado escolhem o dia lido embaixo do gráfico.
 * Dia sem dado fica em branco: a linha só liga dias seguidos.
 */
export function Trend({ points, label }: { points: TrendPoint[]; label: string }) {
  const layout = useMemo(() => trendLayout(points, W, H, 10), [points]);
  const { dots, lines, missing } = layout;
  const [picked, setPicked] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const id = useId();
  if (dots.length < 2) return null;

  const at = Math.min(picked ?? dots.length - 1, dots.length - 1);
  const dot = dots[at];
  const before = at > 0 ? dots[at - 1] : null;
  const change = before ? dot.value - before.value : null;
  const spoken = `${short(dot.date)}: ${fmtPct(dot.value).replace('.', ',')}`;

  const onKey = (e: KeyboardEvent) => {
    const next = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? at - 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? dots.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(dots.length - 1, next)));
  };
  const onPoint = (e: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (box?.width) setPicked(nearest(dots, ((e.clientX - box.left) / box.width) * W));
  };

  return (
    <div className="trend">
      <div
        className="trend__plot" role="slider" tabIndex={0} aria-label={label} aria-describedby={`${id}-help`}
        aria-valuemin={0} aria-valuemax={dots.length - 1} aria-valuenow={at} aria-valuetext={spoken}
        onKeyDown={onKey} onPointerDown={onPoint} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && onPoint(e)}
      >
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <line className="trend__guide" x1={dot.x} x2={dot.x} y1="0" y2={H} />
          {lines.map((d, i) => <path key={i} d={d} className="trend__line" />)}
          {dots.map((d, i) => <circle key={d.date} cx={d.x} cy={d.y} r={i === at ? 5 : 3} className={i === at ? 'on' : ''} />)}
        </svg>
      </div>
      <p className="trend__read" aria-live="polite">
        <span>{short(dot.date)}</span>
        <b>{fmtPct(dot.value)}</b>
        {change !== null && <em className={change > 0 ? 'up' : change < 0 ? 'down' : ''}>{signed(change)} desde {short(before!.date)}</em>}
      </p>
      <p className="trend__ends muted"><span>{short(dots[0].date)}</span><span>{short(dots[dots.length - 1].date)}</span></p>
      <p className="muted hint" id={`${id}-help`}>
        Toque no gráfico ou use as setas para ler cada dia.
        {missing > 0 && ` ${missing === 1 ? '1 dia sem dado fica' : `${missing} dias sem dado ficam`} em branco: a linha não liga dias que não são seguidos.`}
      </p>
    </div>
  );
}
