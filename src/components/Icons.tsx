import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Lane } from '../types';

// Atalhos para os ícones que o app já usava; o desenho de todos vive em src/icons/library.ts.

const LANE_ICON: Record<Lane, IconName> = { top: 'rota-barao', jungle: 'rota-selva', mid: 'rota-meio', adc: 'rota-dragao', support: 'rota-suporte' };

/** Glifos de rota: o mapa como um quadrado, com a rota em destaque. */
export const LaneIcon = ({ lane, size = 22 }: { lane: Lane; size?: number }) => <Icon name={LANE_ICON[lane]} size={size} />;

/** A faísca da marca: onde os dois lados se cruzam. */
export const IconHome = () => <Icon name="inicio" />;
export const IconDraft = () => <Icon name="draft" />;
export const IconMeta = () => <Icon name="meta" />;
export const IconMatches = () => <Icon name="luta" />;
export const IconClose = () => <Icon name="fechar" size={20} weight={2.2} />;
export const IconPlus = () => <Icon name="adicionar" size={18} weight={1.8} />;
export const IconSearch = () => <Icon name="buscar" size={18} weight={2} />;
export const IconBan = ({ size = 16 }: { size?: number }) => <Icon name="ban" size={size} weight={2} />;
export const IconCheck = ({ size = 16 }: { size?: number }) => <Icon name="confirmar" size={size} weight={2.4} />;
export const IconBack = () => <Icon name="voltar" size={20} weight={2} />;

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
