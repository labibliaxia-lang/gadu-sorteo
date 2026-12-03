/**
 * Flags de funcionalidad leídos del entorno.
 *
 * Regla de Next: las variables `NEXT_PUBLIC_*` se reemplazan de forma literal
 * en tiempo de build, así que la comparación tiene que estar escrita acá tal
 * cual (`process.env.NEXT_PUBLIC_…`). Una lectura dinámica
 * (`process.env[nombre]`) devuelve `undefined` en el navegador.
 *
 * Passkeys arrancan apagados y se activan con una variable de entorno.
 * El segundo factor del panel, en cambio, es fail-closed en producción.
 */

/**
 * Passkeys (WebAuthn) como método de acceso.
 *
 * Requiere, antes de activarlo, habilitar Passkeys en el panel de Supabase
 * (Authentication → Passkeys) con el Relying Party ID del dominio definitivo.
 * Cambiar ese ID después invalida todas las llaves ya registradas.
 */
export const PASSKEYS_ENABLED =
  process.env.NEXT_PUBLIC_PASSKEYS_ENABLED === "true";

/**
 * Configuración del segundo factor del panel.
 *
 * Solo servidor: este módulo se importa desde layouts y helpers de sesión.
 * No lo importes en componentes "use client" (la variable no llega al bundle).
 */
export interface AdminMfaEnvironment {
  /** Valor de `ADMIN_MFA_REQUIRED`; `false` se ignora en producción. */
  configured?: string;
  nodeEnv?: string;
  vercelEnv?: string;
}

/**
 * Política pura del segundo factor del panel.
 *
 * Producción y `VERCEL_ENV=production` siempre exigen MFA: un valor
 * `ADMIN_MFA_REQUIRED=false` no puede apagar el control en un deploy.
 * En desarrollo queda apagado por defecto para no bloquear el trabajo local;
 * se activa con `ADMIN_MFA_REQUIRED=true`.
 */
export function resolveAdminMfaRequired(
  input: AdminMfaEnvironment,
): boolean {
  const production =
    input.nodeEnv === "production" || input.vercelEnv === "production";
  if (production) return true;

  return input.configured?.trim().toLowerCase() === "true";
}

/**
 * Exige segundo factor verificado (`aal2`) para entrar a `/admin/*`.
 *
 * Solo servidor: este módulo se importa desde layouts y helpers de sesión.
 * No lo importes en componentes "use client" (la variable no llega al bundle).
 */
export function adminMfaRequired(): boolean {
  return resolveAdminMfaRequired({
    configured: process.env.ADMIN_MFA_REQUIRED,
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
  });
}
