import { useState, type FormEvent } from 'react';
import { appUrl, providerEnabled, supabase } from './supabase';
import { useAuth } from './AuthProvider';
import './auth.css';

export type AuthMode = 'login' | 'signup' | 'forgot';
type View = AuthMode | 'reset' | 'sent-signup' | 'sent-forgot';

const TITLES: Record<View, string> = {
  login: 'Entrar',
  signup: 'Criar conta',
  forgot: 'Recuperar senha',
  reset: 'Nova senha',
  'sent-signup': 'Confira seu e-mail',
  'sent-forgot': 'Confira seu e-mail',
};

/** Traduz os erros do Supabase Auth para algo que a pessoa consiga resolver. */
function explain(err: { message?: string; code?: string; status?: number; name?: string }): string {
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  if (err.name === 'AuthRetryableFetchError' || msg.includes('failed to fetch') || msg.includes('network')) return 'Sem conexão. Verifique a internet e tente de novo.';
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (code === 'email_not_confirmed' || msg.includes('not confirmed')) return 'Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada.';
  if (code === 'user_already_exists' || msg.includes('already registered')) return 'Este e-mail já tem conta. Entre ou recupere a senha.';
  if (code === 'weak_password' || msg.includes('password should')) return 'Senha fraca. Use pelo menos 8 caracteres.';
  if (code === 'same_password') return 'A nova senha precisa ser diferente da anterior.';
  if (code.includes('rate_limit') || err.status === 429) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  if (code === 'validation_failed' && msg.includes('provider')) return 'O login com Google ainda não está ativado.';
  if (code === 'email_address_invalid' || msg.includes('invalid email')) return 'Este e-mail não parece válido.';
  if (code === 'signup_disabled') return 'O cadastro está fechado no momento.';
  return 'Não deu certo agora. Tente de novo em instantes.';
}

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
    <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
  </svg>
);

interface Props {
  mode: AuthMode;
  onMode: (m: AuthMode) => void;
  onBack?: () => void;
}

export function AuthScreen({ mode, onMode, onBack }: Props) {
  const { recovery, endRecovery } = useAuth();
  const [sent, setSent] = useState<'sent-signup' | 'sent-forgot' | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const view: View = recovery ? 'reset' : sent ?? mode;
  const go = (m: AuthMode) => {
    setSent(null);
    setError('');
    setPassword('');
    onMode(m);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!supabase) return setError('As contas ainda não foram configuradas neste ambiente.');
    if ((view === 'signup' || view === 'reset') && password.length < 8) return setError('Use pelo menos 8 caracteres na senha.');
    setBusy(true);
    setError('');
    try {
      if (view === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (view === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() }, emailRedirectTo: appUrl() },
        });
        if (error) throw error;
        // Com confirmação de e-mail ligada, um e-mail já cadastrado volta sem identidades.
        if (data.user && data.user.identities?.length === 0) throw { code: 'user_already_exists' };
        if (!data.session) setSent('sent-signup');
      } else if (view === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() });
        if (error) throw error;
        setSent('sent-forgot');
      } else if (view === 'reset') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setDone(true);
        endRecovery();
      }
    } catch (err) {
      setError(explain(err as { message?: string; code?: string }));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    if (!supabase) return setError('As contas ainda não foram configuradas neste ambiente.');
    setBusy(true);
    setError('');
    if (!(await providerEnabled('google'))) {
      setBusy(false);
      return setError('O login com Google ainda não foi ativado. Por enquanto, use e-mail e senha.');
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl() } });
    if (error) {
      setError(explain(error));
      setBusy(false);
    }
  }

  const isSent = view === 'sent-signup' || view === 'sent-forgot';

  return (
    <div className="auth">
      <div className="auth__card">
        <header className="auth__head">
          {onBack ? (
            <a className="wordmark" href="#" onClick={(e) => { e.preventDefault(); onBack(); }} aria-label="WR Draft, voltar ao início">
              <img src="./icons/logo.svg" alt="" /><span><b>WR</b>Draft</span>
            </a>
          ) : (
            <span className="wordmark"><img src="./icons/logo.svg" alt="" /><span><b>WR</b>Draft</span></span>
          )}
        </header>

        <h1>{TITLES[view]}</h1>

        {isSent ? (
          <div className="auth__sent" role="status">
            <p>
              {view === 'sent-signup'
                ? <>Enviamos um link de confirmação para <strong>{email.trim()}</strong>. Abra o link e depois entre com a sua senha.</>
                : <>Se existir uma conta com <strong>{email.trim()}</strong>, o link para criar uma nova senha já está a caminho.</>}
            </p>
            <p className="muted">Não chegou? Olhe a caixa de spam ou tente de novo em um minuto.</p>
            <button className="btn btn--wide" onClick={() => go('login')}><span>Ir para o login</span></button>
          </div>
        ) : done ? (
          <div className="auth__sent" role="status">
            <p>Senha atualizada. Você já está dentro.</p>
          </div>
        ) : (
          <>
            <p className="auth__lead">
              {view === 'login' && 'Seu draft continua de onde parou.'}
              {view === 'signup' && 'Leva menos de um minuto e é de graça.'}
              {view === 'forgot' && 'Informe o e-mail da conta e enviamos um link para trocar a senha.'}
              {view === 'reset' && 'Escolha uma senha nova para a sua conta.'}
            </p>

            {(view === 'login' || view === 'signup') && (
              <>
                <button type="button" className="auth__google" onClick={google} disabled={busy}>
                  <GoogleG /><span>Continuar com Google</span>
                </button>
                <div className="auth__or"><span>ou com e-mail</span></div>
              </>
            )}

            <form onSubmit={submit} noValidate={false}>
              {view === 'signup' && (
                <label className="field">
                  <span>Nome de invocador</span>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={40} required />
                </label>
              )}
              {view !== 'reset' && (
                <label className="field">
                  <span>E-mail</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required />
                </label>
              )}
              {view !== 'forgot' && (
                <label className="field">
                  <span>{view === 'reset' ? 'Nova senha' : 'Senha'}</span>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={view === 'login' ? 'current-password' : 'new-password'} minLength={view === 'login' ? undefined : 8} required />
                  {view !== 'login' && <small>Pelo menos 8 caracteres.</small>}
                </label>
              )}
              {view === 'login' && <button type="button" className="auth__link auth__link--right" onClick={() => go('forgot')}>Esqueci a senha</button>}

              <p className="auth__error" role="alert" aria-live="assertive">{error}</p>

              <button className="btn btn--wide" disabled={busy}>
                <span>
                  {busy ? 'Aguarde…' : view === 'login' ? 'Entrar' : view === 'signup' ? 'Criar conta' : view === 'forgot' ? 'Enviar link' : 'Salvar senha'}
                </span>
              </button>
            </form>

            {view !== 'reset' && (
              <p className="auth__switch">
                {view === 'signup' ? 'Já tem conta?' : view === 'login' ? 'Primeira vez aqui?' : 'Lembrou a senha?'}{' '}
                <button className="auth__link" onClick={() => go(view === 'login' ? 'signup' : 'login')}>{view === 'login' ? 'Criar conta' : 'Entrar'}</button>
              </p>
            )}
          </>
        )}
      </div>
      <p className="auth__foot">Projeto de fã, sem vínculo com a Riot Games.</p>
    </div>
  );
}
