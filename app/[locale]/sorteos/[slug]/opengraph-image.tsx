import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Gadu Sorteos";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Locale = "es" | "en" | "pt";

type RaffleOg = {
  title: string | null;
  status: string | null;
  winner_name: string | null;
  winner_number: number | null;
};

/**
 * Copia mínima para la tarjeta OG. No importamos `next-intl` ni los catálogos
 * completos: esta ruta Edge tiene un límite de 1 MB en Vercel Hobby y el
 * mensaje completo pesaba más que la propia imagen.
 */
const COPY: Record<
  Locale,
  {
    official: string;
    winner: string;
    verified: string;
    participant: string;
    won: (title: string, number: number | string) => string;
  }
> = {
  es: {
    official: "RESULTADO OFICIAL",
    winner: "¡Tenemos ganador!",
    verified: "Resultado verificable · hash público",
    participant: "un participante",
    won: (title, number) => `ganó «${title}» con el número ${number}`,
  },
  en: {
    official: "OFFICIAL RESULT",
    winner: "We have a winner!",
    verified: "Verifiable result · public hash",
    participant: "a participant",
    won: (title, number) => `won «${title}» with number ${number}`,
  },
  pt: {
    official: "RESULTADO OFICIAL",
    winner: "Temos um ganhador!",
    verified: "Resultado verificável · hash público",
    participant: "um participante",
    won: (title, number) => `ganhou «${title}» com o número ${number}`,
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

/**
 * Consulta REST liviana. Evita `@supabase/supabase-js` en el bundle Edge.
 * `raffles` tiene SELECT público; un sorteo deslistado sigue siendo legible por
 * enlace directo, que es justo lo que necesita una tarjeta OG.
 */
async function fetchRaffle(value: string): Promise<RaffleOg | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const columna = UUID_RE.test(value.trim()) ? "id" : "slug";
  const endpoint =
    `${url}/rest/v1/raffles` +
    `?select=title,status,winner_name,winner_number` +
    `&${columna}=eq.${encodeURIComponent(value)}` +
    "&limit=1";

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as RaffleOg[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * OpenGraph dinámico para sorteos terminados: tarjeta con el ganador y el
 * premio. Usa el nombre recortado (sin apellido completo) y no expone datos
 * de contacto. Si el sorteo todavía no se sorteó, cae a la portada.
 */
export default async function OpengraphImage({
  params,
}: {
  params: { locale: Locale; slug: string };
}) {
  const t = COPY[params.locale] ?? COPY.es;
  const raffle = await fetchRaffle(params.slug);

  const dibujado =
    raffle?.status === "drawn" && raffle?.winner_number != null;

  if (!dibujado) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            background: "linear-gradient(135deg, #0b0f19 0%, #1b2436 100%)",
            color: "#f8fafc",
            padding: 60,
            textAlign: "center",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ fontSize: 34, letterSpacing: 6, opacity: 0.7 }}>
            GADU SORTEOS
          </div>
          <div style={{ fontSize: 64, fontWeight: 700, marginTop: 24 }}>
            {raffle?.title ?? "Gadu Sorteos"}
          </div>
          <div style={{ fontSize: 30, marginTop: 20, opacity: 0.8 }}>
            {t.verified}
          </div>
        </div>
      ),
      size,
    );
  }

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
            {t.official}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 34, opacity: 0.75 }}>{t.winner}</div>
          <div style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.05 }}>
            {nombreCorto(raffle?.winner_name ?? null, t.participant)}
          </div>
          <div style={{ fontSize: 36, opacity: 0.9 }}>
            {t.won(raffle?.title ?? "Gadu Sorteos", raffle?.winner_number ?? "")}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ fontSize: 26, opacity: 0.7 }}>{t.verified}</div>
          <div style={{ fontSize: 26, opacity: 0.7 }}>gadu sorteos</div>
        </div>
      </div>
    ),
    size,
  );
}
