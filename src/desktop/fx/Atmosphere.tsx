import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { createAtmosphere, type Atmosphere as Scene, type Mood } from './atmosphere';

/** cinema: tudo ligado · leve: menos resolução e menos brasas · off: só o fundo pintado em CSS */
export type Fx = 'cinema' | 'leve' | 'off';
export const FX_LABEL: Record<Fx, string> = { cinema: 'Cinema', leve: 'Leve', off: 'Desligados' };

export interface AtmosphereHandle {
  pulse: Scene['pulse'];
}

interface Props {
  fx: Fx;
  mood: Mood;
  ref?: Ref<AtmosphereHandle>;
  /** A cena não roda nesta máquina (sem WebGL2 ou lenta demais): o painel passa ao fundo em CSS. */
  onFail: () => void;
}

const FORCE = /[?&]fx=force/.test(location.search);

/** A tela de WebGL atrás dos painéis. Sem ela, o `.desk` mostra o fundo pintado em CSS. */
export function Atmosphere({ fx, mood, ref, onFail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [live, setLive] = useState(false);
  const fail = useRef(onFail);
  fail.current = onFail;
  const on = fx !== 'off';

  useEffect(() => {
    if (!on || !canvas.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const made = createAtmosphere(canvas.current, { quality: fx === 'leve' ? 'low' : 'high', still, force: FORCE, onFail: () => fail.current() });
    if (!made) {
      fail.current();
      return;
    }
    scene.current = made;
    made.mood(mood);
    setLive(true);
    return () => {
      made.destroy();
      scene.current = null;
      setLive(false);
    };
    // o nível e o clima entram pelos efeitos abaixo, sem recriar a cena
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  useEffect(() => {
    if (fx !== 'off') scene.current?.quality(fx === 'leve' ? 'low' : 'high');
  }, [fx]);
  useEffect(() => {
    scene.current?.mood(mood);
  }, [mood]);
  useImperativeHandle(ref, () => ({ pulse: (...args) => scene.current?.pulse(...args) }), []);

  if (!on) return null;
  return <canvas ref={canvas} className={`dk-atmo ${live ? 'on' : ''}`} aria-hidden="true" />;
}
