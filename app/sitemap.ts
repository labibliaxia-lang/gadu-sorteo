import type { MetadataRoute } from "next";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const revalidate = 3600;

function baseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_URL?.trim().replace(/\/+$/, "") ??
    "http://localhost:3000"
  );
}

/**
 * Sitemap público: páginas fijas + sorteos + perfiles de organizador.
 * Excluye rutas privadas (panel, perfil, pagos) a propósito.
 *
 * El inglés es el idioma raíz; ES y PT viven bajo `/es` y `/pt`. Cada entrada
 * declara sus alternates para que Google no indexe traducciones huérfanas.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let raffles: { id: string; created_at: string | null }[] = [];
  let organizers: { slug: string | null }[] = [];

  if (url && anonKey) {
    const supabase = createSupabaseClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [rafflesResult, organizersResult] = await Promise.all([
      supabase
        .from("raffles")
        .select("id, created_at")
        // Los sorteos internos no van al sitemap: no queremos que Google los
        // indexe aunque existan (0079).
        .eq("is_listed", true)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("public_organizers")
        .select("slug")
        .not("slug", "is", null)
        .limit(200),
    ]);

    raffles = rafflesResult.data ?? [];
    organizers = organizersResult.data ?? [];
  }

  const now = new Date();
  const localized = (
    path: string,
    meta: {
      lastModified: Date;
      changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
      priority: number;
    },
  ): MetadataRoute.Sitemap => {
    const languages = {
      en: `${base}${path}`,
      es: `${base}/es${path}`,
      pt: `${base}/pt${path}`,
      "x-default": `${base}${path}`,
    };
    return [
      { url: languages.en, ...meta, alternates: { languages } },
      { url: languages.es, ...meta, alternates: { languages } },
      { url: languages.pt, ...meta, alternates: { languages } },
    ];
  };

  const staticRoutes: MetadataRoute.Sitemap = [
    ...localized("", { lastModified: now, changeFrequency: "daily", priority: 1 }),
    ...localized("/ganadores", {
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    }),
    ...localized("/como-funciona", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    }),
    ...localized("/planes", {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
    ...localized("/ayuda", {
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    }),
    ...localized("/terminos", {
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    }),
    ...localized("/privacidad", {
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    }),
  ];

  const raffleRoutes: MetadataRoute.Sitemap = (raffles ?? []).flatMap((raffle) =>
    localized(`/sorteos/${raffle.id}`, {
      lastModified: raffle.created_at ? new Date(raffle.created_at) : now,
      changeFrequency: "daily",
      priority: 0.8,
    }),
  );

  const organizerRoutes: MetadataRoute.Sitemap = (organizers ?? []).flatMap(
    (organizer) =>
      localized(`/organizador/${organizer.slug}`, {
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
      }),
  );

  return [...staticRoutes, ...raffleRoutes, ...organizerRoutes];
}
