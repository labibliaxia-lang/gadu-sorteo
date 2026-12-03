import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";

/**
 * Redirige conservando el locale activo.
 *
 * Se usa en páginas server de `app/[locale]` que antes llamaban a
 * `redirect("/login")` y perdían el prefijo `/es` o `/pt`.
 */
export async function redirectLocale(path: string): Promise<never> {
  const locale = await getLocale();
  const target = locale === "en" ? path : `/${locale}${path}`;
  return redirect(target);
}
