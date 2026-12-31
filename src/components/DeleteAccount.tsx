import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { confirmed, CONFIRM } from '../auth/privacy';
import type { Pool } from '../types';
import { IconClose } from './Icons';

/** Quanto a conta tem de cada coisa; null enquanto carrega ou sem conexão, e a lista segue sem os números. */
function useTotals() {
  const [totals, setTotals] = useState<{ strategies: number; matches: number } | null>(null);
  useEffect(() => {
    let gone = false;
    (async () => {
      const { supabase } = await import('../auth/supabase');
      if (!supabase) return;
      const count = async (table: string) => {
        const { count: n, error } = await supabase.from(table).select('id', { count: 'exact', head: true });
        if (error || n === null) throw new Error(table);
        return n;
      };
      const [strategies, matches] = await Promise.all([count('strategies'), count('matches')]);
      if (!gone) setTotals({ strategies, matches });
    })().catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  return totals;
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return online;
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** A confirmação da exclusão: diz o que sai junto e pede a palavra digitada. */
export function DeleteAccount({ pool, onClose }: { pool: Pool; onClose: () => void }) {
  const { deleteAccount } = useAuth();
  const totals = useTotals();
  const online = useOnline();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lanes = Object.keys(pool).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !online || !confirmed(typed)) return;
    setBusy(true);
    setError('');
    const failed = await deleteAccount();
    // Quando dá certo, a tela inteira sai junto com a conta
    if (failed) {
      setError(failed);
      setBusy(false);
    }
  };

  return (
    <div className="sheet erase" role="dialog" aria-modal="true" aria-label="Excluir conta">
      <div className="sheet__bar">
        <button className="icon" onClick={onClose} disabled={busy} aria-label="Fechar"><IconClose /></button>
        <span className="eyebrow">Excluir conta</span>
        <span className="setup__gap" />
      </div>

      <form className="erase__body" onSubmit={submit}>
        <h2>Isto não tem volta</h2>
        <p>A conta e o que está ligado a ela são apagados na hora:</p>
        <ul>
          <li>nome, e-mail, avatar e preferências</li>
          <li>{lanes ? `favoritos de ${many(lanes, 'rota', 'rotas')}` : 'favoritos'}</li>
          <li>{totals ? many(totals.strategies, 'estratégia gerada', 'estratégias geradas') : 'estratégias geradas'}</li>
          <li>{totals ? many(totals.matches, 'partida importada e sua análise', 'partidas importadas e as análises') : 'partidas importadas e as análises'}</li>
        </ul>
        <p className="muted">Quer guardar uma cópia? Feche esta janela e use “Baixar” em Meus dados.</p>
        <label className="erase__field">
          <span>Digite {CONFIRM} para confirmar</span>
          <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        </label>
        <p className="erase__error" role="alert">{online ? error : 'Sem conexão: conecte-se para excluir a conta.'}</p>
        <button className="btn btn--wide erase__go" disabled={busy || !online || !confirmed(typed)}><span>{busy ? 'Excluindo…' : 'Excluir minha conta'}</span></button>
        <button type="button" className="link link--center" onClick={onClose} disabled={busy}>Cancelar</button>
      </form>
    </div>
  );
}
