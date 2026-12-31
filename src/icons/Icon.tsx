import { GRID, ICONS, STROKE, type IconName } from './library';

interface Props {
  name: IconName;
  /** Lado em px. Abaixo de 20, engrosse o traço com `weight` (2 a 2,4). */
  size?: number;
  /** Cor do acento (a faísca, a gema, o lado iluminado). Sem ela vale `--icon-accent` do CSS e, por fim, a cor do traço. */
  accent?: string;
  /** Espessura do traço na grade de 24. As camadas com espessura própria (as rotas) não mudam. */
  weight?: number;
  /** Com título o ícone é lido como imagem; sem título é decorativo. */
  title?: string;
  className?: string;
}

/** Um ícone da biblioteca, na cor do texto ao redor (`currentColor`). */
export function Icon({ name, size = 22, accent, weight = STROKE, title, className }: Props) {
  const light = accent ?? 'var(--icon-accent, currentColor)';
  return (
    <svg
      className={className} width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}
      fill="none" stroke="currentColor" strokeWidth={weight}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
    >
      {ICONS[name].layers.map(([kind, d, width], i) =>
        kind === 'fill' || kind === 'accent' ? (
          <path key={i} d={d} fill={kind === 'accent' ? light : 'currentColor'} stroke="none" />
        ) : (
          <path key={i} d={d} strokeWidth={width} stroke={kind === 'accent-line' ? light : undefined} strokeOpacity={kind === 'dim' ? 0.3 : undefined} />
        ),
      )}
    </svg>
  );
}
