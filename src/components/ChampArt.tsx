import { useArt } from '../art';
import { champSplash } from '../data';
import type { Champion } from '../types';

/** A ilustração do campeão como fundo, enquadrada no rosto. `atX`/`atY` dizem onde ele fica na caixa. */
export function ChampArt({ champ, className, atX, atY, zoom }: { champ: Champion; className: string; atX?: number; atY?: number; zoom?: number }) {
  const url = champSplash(champ);
  const ref = useArt(champ.id, url, atX, atY, zoom);
  return <span className={className} ref={ref} style={{ backgroundImage: `url(${url})` }} />;
}
