import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Gadu Sorteos";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Locale = "es" | "en" | "pt";

type RaffleOg = {
  id: string;
  title: string | null;
  status: string | null;
  winner_name: string | null;
  winner_number: number | null;
};

type WinnerOg = {
  position: number;
  number: number;
  user_name: string | null;
  prize_title: string | null;
};

/**
 * Copia mínima para la tarjeta OG. No importamos `next-intl` ni los catálogos
 * completos: esta ruta Edge tiene un límite de 1 MB en Vercel Hobby y el
 * mensaje completo pesaba más que la propia imagen.
 */
const COPY: Record<
  Locale,
  {
    resultsOfficial: string;
    winner: string;
    results: string;
    participant: string;
    won: (title: string, number: number | string) => string;
    verified: string;
    podium: string;
  }
> = {
  es: {
    resultsOfficial: "RESULTADOS OFICIALES",
    winner: "¡Tenemos ganador!",
    results: "Resultados",
    participant: "un participante",
    won: (title, number) => `ganó «${title}» con el número ${number}`,
    verified: "Resultado verificable · hash público",
    podium: "Podio final · resultado verificable",
  },
  en: {
    resultsOfficial: "OFFICIAL RESULTS",
    winner: "We have a winner!",
    results: "Results",
    participant: "a participant",
    won: (title, number) => `won «${title}» with number ${number}`,
    verified: "Verifiable result · public hash",
    podium: "Final podium · verifiable result",
  },
  pt: {
    resultsOfficial: "RESULTADOS OFICIAIS",
    winner: "Temos um ganhador!",
    results: "Resultados",
    participant: "um participante",
    won: (title, number) => `ganhou «${title}» com o número ${number}`,
    verified: "Resultado verificável · hash público",
    podium: "Pódio final · resultado verificável",
  },
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nombreCorto(fullName: string | null, fallback: string): string {
  const partes = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return fallback;
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1][0]}.`;
}

function restHeaders(key: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

/**
 * Consulta REST liviana. Evita `@supabase/supabase-js` en el bundle Edge.
 * `raffles` y `raffle_winners` tienen SELECT público; un sorteo deslistado
 * sigue siendo legible por enlace directo, que es lo que necesita la tarjeta.
 */
async function fetchRaffle(value: string): Promise<RaffleOg | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const columna = UUID_RE.test(value.trim()) ? "id" : "slug";
  const endpoint =
    `${url}/rest/v1/raffles` +
    `?select=id,title,status,winner_name,winner_number` +
    `&${columna}=eq.${encodeURIComponent(value)}` +
    "&limit=1";

  try {
    const response = await fetch(endpoint, { headers: restHeaders(key) });
    if (!response.ok) return null;
    const rows = (await response.json()) as RaffleOg[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function fetchWinners(raffleId: string): Promise<WinnerOg[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];

  const endpoint =
    `${url}/rest/v1/raffle_winners` +
    "?select=position,number,user_name,prize_title" +
    `&raffle_id=eq.${encodeURIComponent(raffleId)}` +
    "&order=position.asc" +
    "&limit=1";

  try {
    const response = await fetch(endpoint, { headers: restHeaders(key) });
    if (!response.ok) return [];
    return (await response.json()) as WinnerOg[];
  } catch {
    return [];
  }
}

export default async function OpengraphImage({
  params,
}: {
  params: { locale: Locale; slug: string };
}) {
  const t = COPY[params.locale] ?? COPY.es;
  const raffle = await fetchRaffle(params.slug);
  const winners = raffle ? await fetchWinners(raffle.id) : [];

  const principal =
    winners.length > 0
      ? {
          nombre: winners[0].user_name ?? null,
          premio: winners[0].prize_title ?? null,
          numero: Number(winners[0].number),
        }
      : raffle?.winner_number != null
        ? {
            nombre: raffle.winner_name ?? null,
            premio: null,
            numero: Number(raffle.winner_number),
          }
        : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #0b0f19 0%, #2a1a05 100%)",
          color: "#f8fafc",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ fontSize: 30, letterSpacing: 5, opacity: 0.7 }}>
            GADU SORTEOS
          </div>
          <div
            style={{
              fontSize: 26,
              background: "#f59e0b",
              color: "#0b0f19",
              padding: "8px 20px",
              borderRadius: 999,
              fontWeight: 700,
            }}
          >
            {t.resultsOfficial}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 32, opacity: 0.75 }}>
            {principal ? t.winner : (raffle?.title ?? t.results)}
          </div>
          {principal && (
            <div
              style={{
                display: "flex",
                fontSize: 72,
                fontWeight: 800,
                lineHeight: 1.05,
              }}
            >
              {nombreCorto(principal.nombre, t.participant)}
            </div>
          )}
          <div style={{ display: "flex", fontSize: 32, opacity: 0.9 }}>
            {principal
              ? t.won(
                  principal.premio ?? raffle?.title ?? "Gadu Sorteos",
                  principal.numero,
                )
              : t.verified}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ fontSize: 26, opacity: 0.7 }}>{t.podium}</div>
          <div style={{ fontSize: 26, opacity: 0.7 }}>gadu sorteos</div>
        </div>
      </div>
    ),
    size,
  );
}
