import { useState } from 'react';
import type { DraftScore } from '../engine';
import { deliver, draftCard } from '../share';
import type { DraftState, Meta, Rank } from '../types';

/** Botão que transforma o draft em imagem e abre a folha de compartilhar (ou baixa o arquivo). */
export function ShareDraft({ meta, rank, draft, score }: { meta: Meta; rank: Rank; draft: DraftState; score: DraftScore | null }) {
  const [state, setState] = useState<'idle' | 'busy' | 'downloaded' | 'failed'>('idle');

  const share = async () => {
    setState('busy');
    try {
      const site = `${location.host}${location.pathname}`.replace(/\/$/, '');
      const blob = await draftCard({ meta, rank, draft, score, site });
      const how = await deliver(blob, `wr-draft-${draft.pick ?? draft.lane}.png`.toLowerCase(), 'Meu draft no WR Draft');
      setState(how === 'downloaded' ? 'downloaded' : 'idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="share">
      <button className="btn btn--ghost btn--wide" onClick={share} disabled={state === 'busy'}>
        <span>{state === 'busy' ? 'Montando a imagem…' : 'Compartilhar draft'}</span>
      </button>
      <p className="muted hint" role="status">
        {state === 'downloaded' && 'Imagem salva nos downloads.'}
        {state === 'failed' && 'Não deu para montar a imagem agora. Tente de novo.'}
      </p>
    </div>
  );
}
