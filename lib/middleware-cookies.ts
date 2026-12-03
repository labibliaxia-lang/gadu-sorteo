import { NextResponse } from "next/server";

/**
 * Headers que pertenecen al body o al redirect y no deben copiarse desde una
 * respuesta intermedia. `set-cookie` se maneja con la API de cookies para no
 * romper cookies múltiples (incluidas las fragmentadas de Supabase).
 */
const UNSAFE_REDIRECT_HEADERS = new Set([
  "content-length",
  "content-type",
  "content-encoding",
  "transfer-encoding",
  "set-cookie",
  "location",
]);

export function copySafeHeaders(
  source: NextResponse,
  target: NextResponse,
): void {
  source.headers.forEach((value, name) => {
    if (!UNSAFE_REDIRECT_HEADERS.has(name.toLowerCase())) {
      target.headers.set(name, value);
    }
  });
}

/**
 * Copia cookies sin concatenar `set-cookie` a mano. `NextResponse.cookies`
 * conserva cada cookie por separado, incluidas las fragmentadas
 * (`sb-...-auth-token.0`, `.1`, ...) y las expiraciones (`Max-Age=0`).
 */
export function copyCookies(
  source: NextResponse,
  target: NextResponse,
): void {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
}

/**
 * Construye un redirect y le aplica los headers/cookies de la respuesta de
 * next-intl y de la respuesta de Supabase que pudo haber refrescado la sesión.
 *
 * El orden es deliberado: primero next-intl, después Supabase. Si hubiera una
 * cookie con el mismo nombre, gana la sesión refrescada.
 */
export function redirectWithCookies({
  location,
  status = 307,
  requestUrl,
  intlResponse,
  sessionResponse,
}: {
  location: string | URL;
  status?: number;
  requestUrl: string | URL;
  intlResponse?: NextResponse;
  sessionResponse?: NextResponse;
}): NextResponse {
  const redirect = NextResponse.redirect(new URL(location, requestUrl), status);
  // Un redirect que depende de la sesión no debe quedar cacheado por un CDN.
  redirect.headers.set("Cache-Control", "no-store, must-revalidate");

  if (intlResponse) {
    copySafeHeaders(intlResponse, redirect);
    copyCookies(intlResponse, redirect);
  }
  if (sessionResponse) {
    copyCookies(sessionResponse, redirect);
  }

  return redirect;
}
