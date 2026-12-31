import type { Lane } from '../types';

/** Glifos de rota: o mapa como um quadrado, com a rota em destaque. */
export function LaneIcon({ lane, size = 22 }: { lane: Lane; size?: number }) {
  const dim = { stroke: 'currentColor', strokeOpacity: 0.3, strokeWidth: 2.2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const lit = { ...dim, strokeOpacity: 1 };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {lane === 'top' && (<><path d="M20 9v11H9" {...dim} /><path d="M4 20V4h16" {...lit} /></>)}
      {lane === 'adc' && (<><path d="M4 15V4h11" {...dim} /><path d="M20 4v16H4" {...lit} /></>)}
      {lane === 'mid' && (<><path d="M4 13V4h9M20 11v9h-9" {...dim} /><path d="M6 18 18 6" {...lit} strokeWidth={3} /></>)}
      {lane === 'jungle' && (<><path d="M4 4h16v16H4z" {...dim} /><path d="M12 18c0-5-1.5-7-4-9M12 18c0-4 1.5-6 4-8M12 18V8" {...lit} /></>)}
      {lane === 'support' && (<><path d="M4 4h16v16H4z" {...dim} /><path d="M12 8v8M8 12h8" {...lit} strokeWidth={2.6} /></>)}
    </svg>
  );
}

/** A faísca da marca: onde os dois lados se cruzam. */
export const IconHome = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" />
  </svg>
);
export const IconDraft = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z" /><path d="m12 8.5 3.5 3.5-3.5 3.5L8.5 12Z" />
  </svg>
);
export const IconMeta = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <path d="M5 20V11M12 20V4M19 20v-6" />
  </svg>
);
export const IconClose = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconPlus = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconSearch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" />
  </svg>
);
export const IconBan = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" /><path d="m6 18 12-12" />
  </svg>
);
export const IconCheck = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7" />
  </svg>
);
export const IconBack = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 6 8 12l6 6" />
  </svg>
);

/** Motivo de uma sugestão: o ícone repete o que a cor diz (estrela = meta, seta para cima = a favor, para baixo = contra). */
export function ReasonIcon({ kind }: { kind: 'good' | 'bad' | 'meta' }) {
  if (kind === 'meta') {
    return <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M6 0l1.6 4.4L12 6 7.6 7.6 6 12 4.4 7.6 0 6l4.4-1.6z" /></svg>;
  }
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'good' ? <path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" /> : <path d="M6 2v8M2.5 6.5 6 10l3.5-3.5" />}
    </svg>
  );
}
