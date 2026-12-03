import type { Metadata } from "next";

import type { Locale } from "./routing";

function baseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_URL?.trim().replace(/\/+$/, "") ??
    "http://localhost:3000"
  );
}

function localizedUrl(locale: Locale, path: string): string {
  const prefix = locale === "es" ? "" : `/${locale}`;
  const cleanPath = path === "/" ? "" : path;
  return `${baseUrl()}${prefix}${cleanPath}`;
}

/**
 * Metadatos de una página localizada con canonical y alternates para SEO.
 * El español es el `x-default`.
 */
export function pageMetadata({
  locale,
  path,
  title,
  description,
  robots,
}: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  robots?: Metadata["robots"];
}): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: localizedUrl(locale, path),
      languages: {
        es: localizedUrl("es", path),
        en: localizedUrl("en", path),
        pt: localizedUrl("pt", path),
        "x-default": localizedUrl("es", path),
      },
    },
    ...(robots ? { robots } : {}),
  };
}
