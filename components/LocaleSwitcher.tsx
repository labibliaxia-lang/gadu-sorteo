"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/src/i18n/navigation";
import { cn } from "@/lib/utils";

const LOCALES = [
  { code: "es", key: "localeEs" },
  { code: "en", key: "localeEn" },
  { code: "pt", key: "localePt" },
] as const;

type LocaleCode = (typeof LOCALES)[number]["code"];

/**
 * Selector ES | EN | PT compartido por el shell.
 *
 * - `compact`: barra superior, etiquetas cortas y targets de 32 px.
 * - `full`: menú móvil, nombres completos y targets de 44 px.
 *
 * Conserva `?query` y `#hash` de la URL actual. El hash se lee del navegador
 * después de montar para no romper la hidratación.
 */
export function LocaleSwitcher({
  variant = "compact",
  onNavigate,
  className,
}: {
  variant?: "compact" | "full";
  onNavigate?: () => void;
  className?: string;
}) {
  const t = useTranslations("Navbar");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [suffix, setSuffix] = useState("");
  const pendingHash = useRef("");

  useEffect(() => {
    function syncUrl() {
      setSuffix(`${window.location.search}${window.location.hash}`);
    }

    syncUrl();
    window.addEventListener("hashchange", syncUrl);
    window.addEventListener("popstate", syncUrl);
    return () => {
      window.removeEventListener("hashchange", syncUrl);
      window.removeEventListener("popstate", syncUrl);
    };
  }, [pathname]);

  // App Router puede descartar el hash al refrescar el árbol RSC. Se restaura
  // después de que el nuevo locale quedó aplicado, sin recargar la página.
  useEffect(() => {
    if (!pendingHash.current) return;
    const hash = pendingHash.current;
    const timer = window.setTimeout(() => {
      if (window.location.hash !== hash) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}${hash}`,
        );
      }
      pendingHash.current = "";
    }, 120);
    return () => window.clearTimeout(timer);
  }, [locale, pathname]);

  // En una ruta no migrada, next-intl puede devolver `/en/perfil`; se quita el
  // prefijo para no generar `/pt/en/perfil` al cambiar de idioma.
  const basePath =
    pathname.replace(/^\/(?:es|en|pt)(?=\/|$)/, "") || "/";
  const href = `${basePath}${suffix}`;
  const full = variant === "full";

  function switchLocale(next: LocaleCode) {
    if (next === locale) return;

    // Persistencia de preferencia: la URL sigue mandando, pero la cookie
    // acompaña al usuario entre visitas.
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    pendingHash.current = window.location.hash;

    // replace conserva el historial útil y cambia el árbol RSC completo.
    router.replace(href, { locale: next });
    // Fuerza a los Server Components a leer el nuevo locale en el acto.
    router.refresh();

    onNavigate?.();
  }

  return (
    <div
      role="group"
      aria-label={t("language")}
      className={cn(
        "flex items-center rounded-md border border-hairline",
        full ? "gap-1 p-1" : "gap-0.5 p-0.5",
        className,
      )}
    >
      {LOCALES.map((item) => {
        const active = locale === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => switchLocale(item.code)}
            aria-current={active ? "page" : undefined}
            aria-label={t("switchTo", { language: t(item.key) })}
            className={cn(
              "inline-flex items-center justify-center rounded font-mono uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              full
                ? "min-h-11 flex-1 px-3 text-sm"
                : "min-h-9 min-w-9 px-1.5 text-[11px]",
              active
                ? "bg-amber-400 font-bold text-black shadow-sm"
                : "text-fg-subtle hover:bg-panel-2 hover:text-fg",
            )}
          >
            {full ? t(item.key) : item.code}
          </button>
        );
      })}
    </div>
  );
}
