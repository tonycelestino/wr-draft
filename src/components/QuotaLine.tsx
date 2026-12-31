import { quotaText, type Quota } from '../quota';

/** O saldo de estratégias por IA, antes de a pessoa bater no limite. Sem saldo conhecido, não mostra nada. */
export function QuotaLine({ quota, saved = false }: { quota: Quota | null; saved?: boolean }) {
  if (saved) return <p className="quota">Este draft já tem estratégia salva: abrir de novo não gasta.</p>;
  if (!quota) return null;
  return <p className={`quota ${quota.left ? (quota.left <= 3 ? 'quota--low' : '') : 'quota--out'}`}>{quotaText(quota)}</p>;
}
