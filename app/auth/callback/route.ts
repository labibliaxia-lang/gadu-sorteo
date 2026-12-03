import { NextRequest, NextResponse } from "next/server";

import { resolveAuthRedirectHost } from "@/lib/auth-callback-url";
import { createClient } from "@/lib/supabase/server";
import {
  TERMS_COOKIE,
  TERMS_COOKIE_MAX_AGE_SECONDS,
  TERMS_VERSION,
  termsCookieAccepted,
} from "@/lib/terms";

/**
 * Callback de OAuth.
 * Google redirige aquí con ?code=... ; intercambiamos ese code por una sesión
 * (exchangeCodeForSession) para que la cookie se setee en el servidor de forma
 * segura y no quede expuesta en el cliente.
 *
 * Para volver al sorteo de origen, el login deja una cookie corta `gadu_next`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  let rawNext = searchParams.get("next") ?? "/";
  const cookieNext = request.cookies.get("gadu_next")?.value;

  if (!searchParams.get("next") && cookieNext) {
    try {
      rawNext = decodeURIComponent(cookieNext);
    } catch {
      rawNext = "/";
    }
  }

  // Evita open redirect: solo se permiten rutas relativas dentro de la app.
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  // El host de vuelta no puede venir de `x-forwarded-host` sin validarlo: un
  // proxy mal configurado o un header manipulado convertirían el login en un
  // open redirect. Si en producción no hay un host confiable, fallamos cerrado.
  const redirectOrigin = resolveAuthRedirectHost({
    forwardedHost: request.headers.get("x-forwarded-host"),
    configuredUrl: process.env.NEXT_PUBLIC_URL,
    vercelUrl: process.env.VERCEL_URL,
    vercelProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    requestOrigin: origin,
    nodeEnv: process.env.NODE_ENV,
  });

  if (!redirectOrigin) {
    console.error(
      "[auth/callback] No hay un origen de retorno confiable configurado.",
    );
    return NextResponse.json(
      { error: "No se pudo validar el dominio de retorno." },
      { status: 500 },
    );
  }

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // Evidencia legal: si tildó el checkbox antes de ir a Google, se guarda
      // la fecha y versión en el perfil y queda la cookie de un año. Si no,
      // el perfil sigue sin aceptación y TermsGate lo bloquea hasta que acepte.
      const termsAccepted = termsCookieAccepted(
        request.cookies.get(TERMS_COOKIE)?.value,
      );

      if (termsAccepted) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          await supabase
            .from("profiles")
            .update({
              terms_accepted_at: new Date().toISOString(),
              terms_version: TERMS_VERSION,
            })
            .eq("id", user.id);
        }
      }

      const destination = new URL(next, redirectOrigin).toString();

      const response = NextResponse.redirect(destination);
      // La cookie de retorno es de un solo uso.
      response.cookies.set("gadu_next", "", { path: "/", maxAge: 0 });
      if (termsAccepted) {
        // Consentimiento recordado: mientras no cambie la versión, el login no
        // vuelve a pedir el checkbox.
        response.cookies.set(TERMS_COOKIE, TERMS_VERSION, {
          path: "/",
          maxAge: TERMS_COOKIE_MAX_AGE_SECONDS,
          sameSite: "lax",
        });
      } else {
        response.cookies.set(TERMS_COOKIE, "", { path: "/", maxAge: 0 });
      }
      return response;
    }
  }

  // Sin code o error al intercambiar: volver al login con aviso.
  return NextResponse.redirect(`${redirectOrigin}/login?error=auth`);
}
