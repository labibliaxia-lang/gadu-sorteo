import { defineRouting } from "next-intl/routing";

/**
 * Rutas localizadas para las páginas públicas, auth, legales y admin migradas.
 *
 * - `as-needed`: el inglés (default) va sin prefijo; `es` y `pt` llevan
 *   `/es` y `/pt`.
 * - `localeDetection: false`: sin cookie ni `Accept-Language`. La URL manda.
 *   Así `/sorteos/x` siempre es inglés y no redirige solo a `/es/...`.
 */
export const routing = defineRouting({
  locales: ["en", "es", "pt"],
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeDetection: false,
  // La URL manda; no escribimos NEXT_LOCALE. Además evita que el middleware
  // de next-intl agregue una cookie de respuesta que tape las cookies
  // originales (sesión de Supabase y consentimiento de términos).
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
