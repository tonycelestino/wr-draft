// Peças pequenas que as salas do desktop repetem.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FavBox } from '../components/Fav';
import { champIcon } from '../data';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Champion, Meta, Tier } from '../types';
import type { Point } from '../history';
import { pathOf, trendLayout } from '../trend';

interface Fit {
  /** Altura que não é linha: títulos e folgas dentro do recipiente. */
  spare?: number;
  /** Quantas listas dividem a mesma altura. */
  lists?: number;
  min?: number;
  max?: number;
}

/**
 * Quantas linhas cabem na altura que o painel recebeu. A tela grande mostra mais dados em vez de mais vazio,
 * e o notebook baixo não corta linha pela metade.
 */
export function useRows<T extends HTMLElement>({ spare = 0, lists = 1, min = 2, max = 8 }: Fit = {}) {
  const ref = useRef<T>(null);
  const [rows, setRows] = useState(min);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const row = el.querySelector('li')?.getBoundingClientRect().height || 42;
      setRows(Math.max(min, Math.min(max, Math.floor((el.clientHeight - spare) / lists / row))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spare, lists, min, max]);
  return [ref, rows] as const;
}

/** Acompanha uma media query. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return on;
}

/** A ordem de entrada de um painel: cada um chega um instante depois do anterior. */
export const order = (i: number) => ({ '--i': i }) as CSSProperties;

interface PanelProps {
  title: ReactNode;
  icon?: IconName;
  /** Cor do lado: aliados, inimigos ou neutro (latão). */
  tone?: 'ally' | 'enemy';
  aside?: ReactNode;
  className?: string;
  i?: number;
  children: ReactNode;
}

/** Painel de vidro com moldura de latão e cantoneiras. */
export function Panel({ title, icon, tone, aside, className = '', i = 0, children }: PanelProps) {
  return (
    <section className={`dk-panel ${tone ? `dk-panel--${tone}` : ''} ${className}`} style={order(i)}>
      <header className="dk-panel__head">
        <h2>
          {icon && <Icon name={icon} size={18} />}
          <span>{title}</span>
        </h2>
        {aside && <div className="dk-panel__aside">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

export const TierBadge = ({ tier }: { tier: Tier }) => <i className={`tier tier--${tier.replace('+', 'p')}`}>{tier}</i>;

/** Retrato do campeão. Com `fav`, leva a fita de favorito no canto. */
export function Face({ meta, champ, size = 40, className = '', fav = false }: { meta: Meta; champ: Champion; size?: number; className?: string; fav?: boolean }) {
  return (
    <FavBox fav={fav}>
      <img className={`dk-face ${className}`} src={champIcon(meta, champ)} alt="" width={size} height={size} loading="lazy" draggable={false} />
    </FavBox>
  );
}

/** Barra simples, de 0 ao máximo. */
export const Bar = ({ value, max, tone = '' }: { value: number; max: number; tone?: string }) => (
  <span className={`dk-bar ${tone}`} aria-hidden="true">
    <i style={{ width: `${Math.max(0, Math.min(100, (value / (max || 1)) * 100))}%` }} />
  </span>
);

/** Taxa de vitória em torno de 50%: para a direita quem ganha mais do que perde, para a esquerda o contrário. */
export function WinBar({ value, span = 6 }: { value: number; span?: number }) {
  const off = Math.max(-1, Math.min(1, (value - 50) / span));
  return (
    <span className={`dk-winbar ${off >= 0 ? 'up' : 'down'}`} aria-hidden="true">
      <i style={{ width: `${Math.abs(off) * 50}%`, [off >= 0 ? 'left' : 'right']: '50%' }} />
    </span>
  );
}

/** Linha de tendência de uma taxa ao longo dos dias guardados. Dia sem dado deixa um vão: a linha não o atravessa. */
export function Spark({ points, pick, width = 120, height = 34, label }: { points: Point[]; pick: (p: Point) => number; width?: number; height?: number; label?: string }) {
  if (points.length < 2) return null;
  const { dots, runs } = trendLayout(points.map((p) => ({ date: p.date, value: pick(p) })), width, height, 4);
  const last = dots[dots.length - 1];
  const rising = last.value >= dots[0].value;
  return (
    <svg className={`dk-spark ${rising ? 'up' : 'down'}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {runs.map((run) => {
        const d = pathOf(run);
        // Um dia isolado entre dois vãos não tem linha: aparece como ponto
        if (run.length < 2) return run[0] !== last && <circle key={run[0].date} cx={run[0].x} cy={run[0].y} r="1.6" />;
        return (
          <g key={run[0].date}>
            <path d={`${d} L${run[run.length - 1].x.toFixed(1)} ${height} L${run[0].x.toFixed(1)} ${height} Z`} className="dk-spark__fill" />
            <path d={d} className="dk-spark__line" />
          </g>
        );
      })}
      <circle cx={last.x} cy={last.y} r="2.6" />
    </svg>
  );
}

/** Tecla de atalho, como aparece ao lado de uma ação. */
export const Key = ({ children, tone }: { children: ReactNode; tone?: 'ban' }) => <kbd className={`dk-key ${tone ? `dk-key--${tone}` : ''}`}>{children}</kbd>;

/** Período do "o que mudou": desde o dia anterior ou desde a semana passada, quando o histórico tem os dois. */
export function Span({ value, onChange, day, week }: { value: 'day' | 'week'; onChange: (v: 'day' | 'week') => void; day: string; week: string }) {
  return (
    <span className="dk-span" role="radiogroup" aria-label="Período da comparação">
      <button role="radio" aria-checked={value === 'day'} className={value === 'day' ? 'on' : ''} onClick={() => onChange('day')}>desde {day}</button>
      <button role="radio" aria-checked={value === 'week'} className={value === 'week' ? 'on' : ''} onClick={() => onChange('week')}>desde {week}</button>
    </span>
  );
}
