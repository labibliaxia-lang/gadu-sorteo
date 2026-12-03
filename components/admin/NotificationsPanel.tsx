"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Clock, Loader2, MessageCircle, TimerReset, X } from "lucide-react";

import { Link } from "@/src/i18n/navigation";

import {
  approveReservation,
  dismissNotification,
  extendReservation,
  markNotificationRead,
  releaseReservation,
} from "@/app/[locale]/admin/notificaciones/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn, formatPrice } from "@/lib/utils";
import { telefonoLegible, waLink } from "@/lib/whatsapp";

export interface NotificationItem {
  id: string;
  type: string;
  title?: string | null;
  message?: string | null;
  raffle_id: string | null;
  payload: {
    numbers?: number[];
    count?: number;
    buyer_name?: string;
    buyer_phone?: string | null;
    winner_number?: number;
    total?: number | string;
    price_per_number?: number | string;
    rating?: number;
  } | null;
  status: string;
  priority: string;
  created_at: string;
  expires_at: string | null;
}

/** Tipo de aviso -> clave de traducción (el texto visible vive en el catálogo). */
const TYPE_KEY: Record<string, string> = {
  reservation_pending: "reservationPending",
  payment_approved: "paymentApproved",
  reservation_expired: "reservationExpired",
  refund_requested: "refundRequested",
  refund_confirmed: "refundConfirmed",
  winner_unreachable: "winnerUnreachable",
  organizer_review: "organizerReview",
  organizer_question: "organizerQuestion",
  draw_ready: "drawReady",
  report_pending: "reportPending",
  super_kyc: "superKyc",
  buyer_reservation_approved: "buyerReservationApproved",
};

/** Tipos que necesitan una decisión del organizador. El resto es informativo. */
const DECISIONES = new Set([
  "reservation_pending",
  "refund_requested",
  "draw_ready",
  "report_pending",
]);

/** Tiempo restante de una reserva, sin texto: el idioma se arma en la vista. */
type Remaining =
  | { expired: true }
  | { expired: false; kind: "days"; days: number }
  | { expired: false; kind: "hours"; hours: number; minutes: number }
  | { expired: false; kind: "clock"; clock: string };

function restante(iso: string | null, now: number): Remaining | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return { expired: true };

  const s = Math.floor(ms / 1000);

  // 48 h se lee mejor como "2 días" que como "2880:00".
  if (s >= 24 * 3600) {
    return { expired: false, kind: "days", days: Math.floor(s / 86400) };
  }
  if (s >= 3600) {
    return {
      expired: false,
      kind: "hours",
      hours: Math.floor(s / 3600),
      minutes: Math.floor((s % 3600) / 60),
    };
  }
  return {
    expired: false,
    kind: "clock",
    clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
  };
}

function ordenar(lista: NotificationItem[]): NotificationItem[] {
  return [...lista].sort((a, b) => {
    const peso = (i: NotificationItem) => (i.priority === "urgent" ? 0 : 1);
    if (peso(a) !== peso(b)) return peso(a) - peso(b);
    const vence = (i: NotificationItem) =>
      i.expires_at ? new Date(i.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
    if (vence(a) !== vence(b)) return vence(a) - vence(b);
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

function agrupar(
  lista: NotificationItem[],
): { raffleId: string; items: NotificationItem[] }[] {
  const mapa = new Map<string, NotificationItem[]>();
  for (const item of lista) {
    const clave = item.raffle_id ?? "sin-sorteo";
    const actual = mapa.get(clave) ?? [];
    actual.push(item);
    mapa.set(clave, actual);
  }
  return [...mapa.entries()].map(([raffleId, items]) => ({ raffleId, items }));
}

export function NotificationsPanel({ inicial }: { inicial: NotificationItem[] }) {
  const t = useTranslations("SuperDashboard.notifications");
  const locale = useLocale();
  const supabase = createClient();
  const [items, setItems] = useState<NotificationItem[]>(inicial);
  const [titulos, setTitulos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from("notifications")
      .select("id, type, raffle_id, payload, status, priority, created_at, expires_at")
      .order("created_at", { ascending: false })
      .limit(100);

    const filas = (data ?? []) as NotificationItem[];
    setItems(filas);

    const ids = [...new Set(filas.map((f) => f.raffle_id).filter(Boolean))] as string[];
    if (ids.length > 0) {
      const { data: sorteos } = await supabase
        .from("raffles")
        .select("id, title")
        .in("id", ids);
      setTitulos(
        Object.fromEntries(
          (sorteos ?? []).map((s) => [s.id as string, s.title as string]),
        ),
      );
    }
  }, [supabase]);

  useEffect(() => {
    void cargar();

    const canal = supabase
      .channel("notifications-panel")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => void cargar(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(canal);
    };
  }, [cargar, supabase]);

  async function ejecutar(
    id: string,
    accion: () => Promise<{ ok: boolean; error?: string }>,
    mensajeOk?: string,
  ) {
    setBusy(id);
    setError(null);
    setAviso(null);

    try {
      const res = await accion();
      if (!res.ok) {
        setError(t("error.generic"));
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: "resolved" } : item,
        ),
      );
      if (mensajeOk) setAviso(mensajeOk);

      // Auto-avance: llevar la vista a la próxima decisión pendiente.
      const siguiente = ordenar(
        items.filter(
          (item) =>
            DECISIONES.has(item.type) && item.status !== "resolved" && item.id !== id,
        ),
      )[0];
      if (siguiente) {
        window.setTimeout(() => {
          document
            .getElementById(`noti-${siguiente.id}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 150);
      }
    } catch (falla) {
      console.error("[notificaciones] la acción falló", falla);
      setError(t("error.connection"));
    } finally {
      setBusy(null);
    }
  }

  const pendientes = ordenar(
    items.filter((i) => i.status === "pending" || i.status === "read"),
  );
  const decisiones = pendientes.filter((i) => DECISIONES.has(i.type));
  const avisos = pendientes.filter((i) => !DECISIONES.has(i.type));
  const historial = items.filter(
    (i) => i.status === "resolved" || i.status === "expired",
  );

  function tituloSorteo(raffleId: string): string {
    if (raffleId === "sin-sorteo") return t("general");
    return titulos[raffleId] ?? t("raffleFallback");
  }

  function relojTexto(reloj: Remaining): string {
    if (reloj.expired) return t("expired");
    if (reloj.kind === "days") return t("expiresInDays", { count: reloj.days });
    if (reloj.kind === "hours") {
      return t("expiresInHours", {
        hours: reloj.hours,
        minutes: reloj.minutes,
      });
    }
    return t("expiresInClock", { clock: reloj.clock });
  }

  function tarjeta(item: NotificationItem, esDecision: boolean) {
    const numeros = item.payload?.numbers ?? [];
    const nombre = item.payload?.buyer_name ?? t("buyerFallback");
    const telefono = item.payload?.buyer_phone ?? null;
    const destino = telefonoLegible(telefono);
    const total = item.payload?.total;
    const reloj = restante(item.expires_at, now);
    const esReserva = item.type === "reservation_pending";
    const vencida = reloj?.expired === true;
    const tipoKey = TYPE_KEY[item.type];
    const systemBody =
      item.type === "super_kyc"
        ? t("kycBody")
        : item.type === "buyer_reservation_approved"
          ? t("buyerApprovedBody")
          : item.type === "organizer_review"
            ? t("reviewBody", { rating: Number(item.payload?.rating ?? 0) })
            : null;

    return (
      <article
        key={item.id}
        id={`noti-${item.id}`}
        className={cn(
          "rounded-xl border bg-panel-1 p-4",
          esDecision && !vencida ? "border-amber-500/40" : "border-hairline",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium">
              {tipoKey ? t(`types.${tipoKey}`) : (item.title ?? item.type)}
            </p>
            {systemBody ? (
              <p className="max-w-md text-xs text-fg-subtle">{systemBody}</p>
            ) : (
              item.message && (
                <p className="max-w-md text-xs text-fg-subtle">{item.message}</p>
              )
            )}
            <p className="text-sm text-fg-muted">
              {nombre}
              {numeros.length > 0 && (
                <>
                  {" "}
                  · {t("numbersInline", { count: numeros.length })}:{" "}
                  <span className="font-mono text-[13px]">{numeros.join(", ")}</span>
                </>
              )}
            </p>
            {total !== undefined && total !== null && (
              <p className="text-xs text-fg-subtle">
                {t("totalEstimated", {
                  amount: formatPrice(Number(total), locale),
                })}
              </p>
            )}
            {item.type === "refund_confirmed" && (
              <p className="max-w-md text-xs text-fg-subtle">
                {t("info.refundConfirmed")}
              </p>
            )}
            {item.type === "payment_approved" && (
              <p className="max-w-md text-xs text-fg-subtle">
                {t("info.paymentApproved")}
              </p>
            )}
            {item.type === "winner_unreachable" && (
              <p className="max-w-md text-xs text-fg-subtle">
                {t("info.winnerUnreachable")}
              </p>
            )}
          </div>

          {reloj && esReserva && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                vencida
                  ? "bg-destructive/10 text-destructive"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
              )}
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              {relojTexto(reloj)}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {esReserva && (
            <>
              <Button
                size="sm"
                onClick={() =>
                  void ejecutar(
                    item.id,
                    () => approveReservation(item.id),
                    t("notice.approved"),
                  )
                }
                disabled={busy === item.id}
              >
                {busy === item.id ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Check className="mr-1.5 h-4 w-4" />
                )}
                {t("approve")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void ejecutar(
                    item.id,
                    () => releaseReservation(item.id),
                    t("notice.released"),
                  )
                }
                disabled={busy === item.id}
              >
                <X className="mr-1.5 h-4 w-4" />
                {t("release")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void ejecutar(
                    item.id,
                    () => extendReservation(item.id, 15),
                    t("notice.extended"),
                  )
                }
                disabled={busy === item.id}
              >
                <TimerReset className="mr-1.5 h-4 w-4" />
                +15 min
              </Button>

              {destino ? (
                <a
                  href={waLink(
                    telefono,
                    t("whatsappReceipt", {
                      name: nombre,
                      count: numeros.length,
                    }),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                  title={t("receiptTitle", { name: nombre, destination: destino })}
                >
                  <MessageCircle className="mr-1.5 h-4 w-4" />
                  {t("requestReceipt")}
                </a>
              ) : (
                <span className="text-[11px] text-fg-subtle">
                  {t("noPhone")}
                </span>
              )}
            </>
          )}

          {item.type === "winner_unreachable" && destino && (
            <a
              href={waLink(
                telefono,
                t("whatsappWinner", {
                  name: nombre,
                  number: item.payload?.winner_number ?? "",
                }),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <MessageCircle className="mr-1.5 h-4 w-4" />
              {t("notifyWhatsapp")}
            </a>
          )}

          {item.raffle_id && (
            <Link
              href={`/admin/sorteos/${item.raffle_id}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("viewRaffle")}
            </Link>
          )}

          {item.status === "pending" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void ejecutar(
                  item.id,
                  () => markNotificationRead(item.id),
                  t("notice.markedRead"),
                )
              }
              disabled={busy === item.id}
            >
              {t("markRead")}
            </Button>
          )}

          {!esReserva && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void ejecutar(
                  item.id,
                  () => dismissNotification(item.id),
                  t("notice.archived"),
                )
              }
              disabled={busy === item.id}
            >
              <Check className="mr-1.5 h-4 w-4" />
              {t("done")}
            </Button>
          )}
        </div>

        {esReserva && destino && (
          <p className="mt-1 text-[11px] text-fg-subtle">
            {t("whatsappOpens", { name: nombre, destination: destino })}
          </p>
        )}
      </article>
    );
  }

  function bloque(
    titulo: string,
    lista: NotificationItem[],
    esDecision: boolean,
    vacio: string,
  ) {
    return (
      <section className="space-y-3">
        <header className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <span className="text-xs text-fg-subtle">
            {t("itemsCount", { count: lista.length })}
          </span>
        </header>

        {lista.length === 0 ? (
          <p className="rounded-lg border border-hairline bg-panel-1 p-4 text-sm text-fg-subtle">
            {vacio}
          </p>
        ) : (
          agrupar(lista).map((grupo) => (
            <div key={grupo.raffleId} className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-fg-subtle">
                {tituloSorteo(grupo.raffleId)}
              </p>
              {grupo.items.map((item) => tarjeta(item, esDecision))}
            </div>
          ))
        )}
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {aviso && (
        <p className="rounded-md bg-emerald-500/10 p-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {aviso}
        </p>
      )}

      {bloque(t("decisions"), decisiones, true, t("emptyDecisions"))}

      {bloque(t("notices"), avisos, false, t("emptyNotices"))}

      <section className="space-y-2 border-t border-hairline pt-4">
        <button
          type="button"
          onClick={() => setVerHistorial((v) => !v)}
          className="text-sm font-medium text-fg-subtle underline-offset-4 hover:underline"
        >
          {verHistorial
            ? t("hideHistory")
            : t("showHistory", { count: historial.length })}
        </button>

        {verHistorial &&
          (historial.length === 0 ? (
            <p className="text-sm text-fg-subtle">{t("noHistory")}</p>
          ) : (
            <div className="space-y-2">{historial.map((item) => tarjeta(item, false))}</div>
          ))}
      </section>
    </div>
  );
}
