/**
 * Variação de uma taxa desde o snapshot anterior, em pontos percentuais.
 * Com `tone`, subir é bom e cair é ruim (taxa de vitória); sem ele a seta só informa a direção (pick e ban).
 */
export function Delta({ value, tone = false, what }: { value: number; tone?: boolean; what?: string }) {
  const dir = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const size = Math.abs(value).toFixed(2);
  const spoken = dir === 'flat' ? 'sem variação' : `${dir === 'up' ? 'subiu' : 'caiu'} ${size.replace('.', ',')} ponto${size === '1.00' ? '' : 's'}`;
  return (
    <span className={`delta delta--${dir}${tone ? ' delta--tone' : ''}`} role="img" aria-label={what ? `${what}: ${spoken}` : spoken}>
      {dir === 'flat' ? (
        <span aria-hidden="true">=</span>
      ) : (
        <>
          <svg width="7" height="7" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
            <path d={dir === 'up' ? 'M4 1 7.5 7h-7z' : 'M4 7 .5 1h7z'} />
          </svg>
          <span aria-hidden="true">{size}</span>
        </>
      )}
    </span>
  );
}
