import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { saveFile } from '../auth/privacy';
import { MAX_NAME, type Account } from '../auth/profile';
import { laneLabel, LANES, RANKS } from '../data';
import { useQuota } from '../quota';
import type { Meta, Pool, Rank } from '../types';
import { Avatar } from './Avatar';
import { IconBack } from './Icons';
import { Lanes } from './Lanes';

interface Props {
  meta: Meta;
  account: Account;
  pool: Pool;
  rank: Rank;
  setRank: (rank: Rank) => void;
  onAvatar: () => void;
  onDelete: () => void;
  onEditPool: () => void;
  onClose: () => void;
  /** No computador o perfil é uma sala, em colunas; no celular, uma folha com botão de voltar. */
  wide?: boolean;
  /** Há uma janela por cima (avatar, favoritos ou exclusão): o Esc é dela. */
  covered: boolean;
}

type Field = 'name' | 'lane' | 'rank' | 'password' | null;

const LATER = 'Salvo neste aparelho. Vai para a conta quando a conexão voltar.';

/** Perfil: quem é a pessoa, como ela joga, quanto usou da IA, a segurança da conta e a privacidade. */
export function Profile({ meta, account, pool, rank, setRank, onAvatar, onDelete, onEditPool, onClose, wide, covered }: Props) {
  const { updateProfile, changePassword, signOut, signOutEverywhere, exportData } = useAuth();
  const quota = useQuota();
  const [field, setField] = useState<Field>(null);
  const [name, setName] = useState(account.name);
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // O arquivo é juntado num toque e salvo em outro: a folha de compartilhar só abre a partir de um toque recente
  const [file, setFile] = useState<File | null>(null);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => setName(account.name), [account.name]);
  useEffect(() => {
    if (covered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (field) setField(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [covered, field, onClose]);

  const toggle = (next: Field) => {
    setNote('');
    setError('');
    setPassword('');
    setName(account.name);
    setField(field === next ? null : next);
  };

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (!next) return setError('Escreva um nome.');
    setError('');
    setField(null);
    setNote((await updateProfile({ display_name: next })) ? 'Nome salvo.' : LATER);
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) return setError('Use pelo menos 8 caracteres na senha.');
    setBusy(true);
    setError('');
    const failed = await changePassword(password);
    setBusy(false);
    if (failed) return setError(failed);
    setPassword('');
    setField(null);
    setNote('Senha trocada.');
  };

  const everywhere = async () => {
    setError('');
    if (!(await signOutEverywhere())) setError('Sem conexão: não deu para sair dos outros aparelhos.');
  };

  const download = async () => {
    if (preparing) return;
    setError('');
    setNote('');
    if (file) {
      setFile(null);
      return saveFile(file);
    }
    setPreparing(true);
    const json = await exportData();
    setPreparing(false);
    if (!json) return setError('Não deu para juntar os dados. Confira a conexão e tente de novo.');
    setFile(new File([json], `wr-draft-meus-dados-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' }));
  };

  const nameForm = (
    <form className="profile__form" onSubmit={saveName}>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={MAX_NAME} aria-label="Nome" autoFocus={!wide} />
      <button className="btn btn--sm" disabled={wide && name.trim() === account.name}><span>Salvar</span></button>
    </form>
  );
  const favorites = LANES.filter((l) => pool[l.id]?.length).map((l) => l.label);

  return (
    <div className={`profile ${wide ? 'profile--wide' : ''}`}>
      {!wide && (
        <div className="sheet__bar">
          <button className="icon" onClick={onClose} aria-label="Voltar"><IconBack /></button>
          <span className="eyebrow">Seu perfil</span>
          <span className="setup__gap" />
        </div>
      )}

      <div className="profile__grid">
        <div className="profile__col">
          <div className="profile__card profile__head">
            <span className="profile__face"><Avatar account={account} meta={meta} /></span>
            <div>
              <h1>{account.name}</h1>
              <p className="muted">{account.email}</p>
              <button className="link" onClick={onAvatar}>Trocar avatar</button>
            </div>
          </div>
        </div>

        <div className="profile__col">
          {(note || error) && <p className={`profile__note ${error ? 'profile__note--bad' : ''}`} role="status">{error || note}</p>}

          <section className="profile__card">
            <h2>Você</h2>
            {wide ? (
              <div className="profile__row">{nameForm}</div>
            ) : (
              <Row label="Nome" value={account.name} action="Editar" what="o nome" open={field === 'name'} onAction={() => toggle('name')}>{nameForm}</Row>
            )}
          </section>

          <section className="profile__card">
            <h2>Preferências</h2>
            <Row label="Rota principal" value={account.lane ? laneLabel(account.lane) : 'Nenhuma'} action="Trocar" what="a rota principal" open={field === 'lane'} onAction={() => toggle('lane')}>
              <Lanes value={account.lane} label="Rota principal" onChange={async (lane) => { setField(null); setNote((await updateProfile({ main_lane: lane })) ? 'Rota principal salva.' : LATER); }} />
            </Row>
            <Row label="Elo das estatísticas" value={RANKS.find((r) => r.id === rank)!.label} action="Trocar" what="o elo" open={field === 'rank'} onAction={() => toggle('rank')}>
              <div className="seg profile__seg" role="radiogroup" aria-label="Elo das estatísticas">
                {RANKS.map((r) => (
                  <button key={r.id} role="radio" aria-checked={rank === r.id} className={rank === r.id ? 'on' : ''} onClick={() => { setRank(r.id); setField(null); }}>{r.label}</button>
                ))}
              </div>
            </Row>
            <Row label="Favoritos por rota" value={favorites.join(', ') || 'Nenhum'} action="Editar" what="os favoritos" onAction={onEditPool} />
          </section>

          {quota && (
            <section className="profile__card">
              <h2>Uso</h2>
              <Row label="Estratégias nas últimas 24 h" value={`${quota.used} de ${quota.limit}`} />
            </section>
          )}
        </div>

        <div className="profile__col">
          <section className="profile__card">
            <h2>Segurança</h2>
            {account.password && (
              <Row label="Senha" action="Trocar" what="a senha" open={field === 'password'} onAction={() => toggle('password')}>
                <form className="profile__form" onSubmit={savePassword}>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} aria-label="Nova senha" placeholder="Nova senha, 8 ou mais" autoFocus />
                  <button className="btn btn--sm" disabled={busy}><span>{busy ? 'Aguarde…' : 'Salvar'}</span></button>
                </form>
              </Row>
            )}
            <div className="profile__row"><button className="profile__line" onClick={signOut}>Sair deste aparelho</button></div>
            <div className="profile__row"><button className="profile__line" onClick={everywhere}>Sair de todos os aparelhos</button></div>
          </section>

          <section className="profile__card">
            <h2>Privacidade</h2>
            <div className="profile__row">
              <div className="profile__line">
                <span>Meus dados</span>
                <span className="profile__value" role="status">{file ? 'Arquivo pronto' : ''}</span>
                <button className="link" onClick={download} disabled={preparing}>{preparing ? 'Juntando…' : file ? 'Salvar arquivo' : 'Baixar'}</button>
              </div>
            </div>
            <div className="profile__row"><a className="profile__line" href="./privacidade.html" target="_blank" rel="noopener">Política de privacidade</a></div>
            <div className="profile__row"><button className="profile__line profile__line--bad" onClick={onDelete}>Excluir conta</button></div>
          </section>
        </div>
      </div>
    </div>
  );
}

interface RowProps {
  label: string;
  value?: string;
  action?: string;
  /** Completa o rótulo lido em voz alta: "Trocar a senha". */
  what?: string;
  open?: boolean;
  onAction?: () => void;
  children?: ReactNode;
}

function Row({ label, value, action, what, open, onAction, children }: RowProps) {
  return (
    <div className="profile__row">
      <div className="profile__line">
        <span>{label}</span>
        <span className="profile__value">{value}</span>
        {action && <button className="link" aria-label={`${action} ${what}`} aria-expanded={open} onClick={onAction}>{action}</button>}
      </div>
      {open && children}
    </div>
  );
}
