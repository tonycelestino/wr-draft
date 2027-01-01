import type { Account } from './auth/AuthProvider';
import type { PlayedDraft } from './matches/plan';
import type { PoolStore } from './pool/usePool';
import type { MyRecord } from './engine';
import type { DraftState, Lane, Meta, Rank } from './types';

export type Tab = 'home' | 'draft' | 'meta' | 'matches';

/** Tudo o que o app sabe depois do login. O celular e o desktop desenham a mesma sessão, cada um do seu jeito. */
export interface Session {
  meta: Meta;
  /** Não deu para buscar o meta agora: a tela mostra a última cópia guardada. */
  stale: boolean;
  rank: Rank;
  setRank: (rank: Rank) => void;
  draft: DraftState;
  setDraft: (draft: DraftState) => void;
  /** Suas partidas com cada campeão, que entram na barra do draft. */
  record: MyRecord;
  tab: Tab;
  go: (tab: Tab) => void;
  account: Account | null;
  signOut: () => Promise<void>;
  store: PoolStore;
  /** Acabou de criar a conta: monta o pool antes de qualquer coisa. */
  first: boolean;
  /** Há um draft em andamento. */
  ongoing: boolean;
  /** O perfil aberto, ou uma janela dele por cima: a escolha do avatar ou a exclusão da conta. */
  profile: 'view' | 'avatar' | 'delete' | null;
  setProfile: (profile: 'view' | 'avatar' | 'delete' | null) => void;
  /** A edição dos favoritos está aberta; uma rota quando foi pedida a partir dela. */
  editing: Lane | boolean;
  setEditing: (on: Lane | boolean) => void;
  strategy: boolean;
  setStrategy: (on: boolean) => void;
  /** O draft de onde veio o pedido de importar a partida; a Central abre já na escolha dos prints. */
  played: PlayedDraft | null;
  setPlayed: (played: PlayedDraft | null) => void;
  /** Vai para a Central importar a partida deste draft. */
  importPlayed: (played: PlayedDraft) => void;
  open: { id: string; lane?: Lane } | null;
  setOpen: (open: { id: string; lane?: Lane } | null) => void;
}
