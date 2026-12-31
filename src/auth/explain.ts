/** Traduz os erros do Supabase Auth para algo que a pessoa consiga resolver. */
export function explain(err: { message?: string; code?: string; status?: number; name?: string }): string {
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  if (err.name === 'AuthRetryableFetchError' || msg.includes('failed to fetch') || msg.includes('network')) return 'Sem conexão. Verifique a internet e tente de novo.';
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (code === 'email_not_confirmed' || msg.includes('not confirmed')) return 'Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada.';
  if (code === 'user_already_exists' || msg.includes('already registered')) return 'Este e-mail já tem conta. Entre ou recupere a senha.';
  if (code === 'weak_password' || msg.includes('password should')) return 'Senha fraca. Use pelo menos 8 caracteres.';
  if (code === 'same_password') return 'A nova senha precisa ser diferente da anterior.';
  if (code === 'reauthentication_needed') return 'Por segurança, saia da conta e entre de novo antes de trocar a senha.';
  if (code.includes('rate_limit') || err.status === 429) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  if (code === 'validation_failed' && msg.includes('provider')) return 'O login com Google ainda não está ativado.';
  if (code === 'email_address_invalid' || msg.includes('invalid email')) return 'Este e-mail não parece válido.';
  if (code === 'signup_disabled') return 'O cadastro está fechado no momento.';
  return 'Não deu certo agora. Tente de novo em instantes.';
}
