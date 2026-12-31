/** Leve de propósito: o app consulta isto na abertura sem baixar a biblioteca de login. */
export const configured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

/** A URL traz a volta de um login (Google, link de e-mail, redefinição de senha). */
export const returning = () => /[#?&](access_token|refresh_token|code|error|error_description|type)=/.test(window.location.hash + window.location.search);
