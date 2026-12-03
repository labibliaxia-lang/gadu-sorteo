/**
 * Resolución del host de retorno del callback de OAuth.
 *
 * El callback no debe confiar en `x-forwarded-host`: un proxy mal configurado
 * o un header manipulado convertirían el login en un open redirect. Solo se
 * aceptan hosts que estén en la allowlist construida desde la configuración
 * canónica del deploy.
 *
 * Devuelve un origen (`https://host[:puerto]`), nunca una ruta, o `null` si no
 * hay ningún host confiable.
 */

export interface AuthRedirectHostInput {
  forwardedHost?: string | null;
  configuredUrl?: string | null;
  vercelUrl?: string | null;
  vercelProductionUrl?: string | null;
  requestOrigin?: string | null;
  nodeEnv?: string | null;
}

interface TrustedOrigin {
  host: string;
  origin: string;
  local: boolean;
}

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "[::1]" ||
    normalized === "::1"
  );
}

function parseUrl(value: string | null | undefined): TrustedOrigin | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (!url.hostname) return null;
    return {
      host: url.host.toLowerCase(),
      origin: url.origin,
      local: isLocalHostname(url.hostname),
    };
  } catch {
    return null;
  }
}

function parseHostOnly(value: string): TrustedOrigin | null {
  if (!value) return null;
  // Un header de host no puede traer esquema, ruta, credenciales, query,
  // fragmento, comas ni espacios. El punto final se rechaza por ambigüedad.
  if (value !== value.trim()) return null;
  if (/[\s,/@\\?#%]/.test(value)) return null;
  if (value.includes("://") || value.endsWith(".")) return null;

  try {
    const url = new URL(`https://${value}`);
    if (url.username || url.password) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    if (!url.hostname) return null;
    const local = isLocalHostname(url.hostname);
    return {
      host: url.host.toLowerCase(),
      origin: local ? `http://${url.host}` : url.origin,
      local,
    };
  } catch {
    return null;
  }
}

function hostOnlyFromUrl(value: string | null | undefined): TrustedOrigin | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return parseUrl(trimmed);
  return parseHostOnly(trimmed);
}

/**
 * Devuelve el origen confiable al que debe volver el callback.
 *
 * Orden:
 *  1. `x-forwarded-host`, solo si coincide con un host permitido.
 *  2. `NEXT_PUBLIC_URL`.
 *  3. `VERCEL_URL` / `VERCEL_PROJECT_PRODUCTION_URL`.
 *  4. El origen de la request, solo en desarrollo y solo si es local.
 */
export function resolveAuthRedirectHost(
  input: AuthRedirectHostInput,
): string | null {
  const isDevelopment = input.nodeEnv === "development";
  const configured = parseUrl(input.configuredUrl);
  const vercel = hostOnlyFromUrl(input.vercelUrl);
  const vercelProduction = hostOnlyFromUrl(input.vercelProductionUrl);
  const requestOrigin = parseUrl(input.requestOrigin);

  const allowed = [configured, vercel, vercelProduction].filter(
    (candidate): candidate is TrustedOrigin => candidate !== null,
  );

  const forwarded = input.forwardedHost
    ? parseHostOnly(input.forwardedHost)
    : null;

  if (forwarded && !forwarded.local) {
    const match = allowed.find((candidate) => candidate.host === forwarded.host);
    if (match) return match.origin;
  }

  // Localhost solo es válido en desarrollo, incluso si estuviera configurado
  // por error en un deploy productivo.
  if (forwarded?.local && isDevelopment) {
    return forwarded.origin;
  }

  for (const candidate of allowed) {
    if (candidate.local && !isDevelopment) continue;
    return candidate.origin;
  }

  if (isDevelopment && requestOrigin?.local) return requestOrigin.origin;

  return null;
}
