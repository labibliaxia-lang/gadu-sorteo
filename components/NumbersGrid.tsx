"use client";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AlertTriangle, Clock, FlaskConical, LogIn, MessageCircle } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { cn, formatPriceIn } from "@/lib/utils";
import {
  locateNumber as findNumberLocation,
  normalizeJumpInput,
  parseJumpNumber,
} from "@/lib/jump-number";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DeliveryAddressForm } from "@/components/DeliveryAddressForm";
import { direccionEntregaCompleta } from "@/lib/direccion";
import { notifyReservation } from "@/app/sorteos/actions";
import type { RaffleNumber } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

const RESERVATION_SECONDS = 10 * 60;

/** Fila de dato de transferencia con botón de copiar. */
function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useTranslations("NumbersGrid");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard bloqueado: el valor queda visible igual
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-2 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right font-mono font-semibold">
        {value}
      </span>
      <button
        type="button"
        onClick={copy}
        className="shrink-0 rounded border px-2 py-0.5 text-xs transition hover:bg-accent"
      >
        {copied ? t("copied") : t("copy")}
      </button>
    </div>
  );
}

/**
 * Mercado Pago queda oculto por defecto mientras se opera con prepago manual.
 * El código del checkout y del simulador se conserva: con
 * NEXT_PUBLIC_ENABLE_MP=true vuelven a mostrarse los botones de pago real.
 */
const MP_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MP === "true";

/** Hold de la reserva prepaga: mismo default que `reserve_numbers_prepaid`. */
const PREPAID_HOLD_HOURS = 48;

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function useColumnCount() {
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      if (w < 420) setCols(6);
      else if (w < 640) setCols(8);
      else if (w < 1024) setCols(10);
      else setCols(20);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return cols;
}

interface NumbersGridProps {  raffleId: string;
  pricePerNumber: number;
  raffleStatus: string;
  isDev?: boolean;
  paymentType?: "mercadopago" | "transferencia";
  transferInfo?: {
    alias?: string | null;
    cbu?: string | null;
    bank?: string | null;
    whatsapp?: string | null;
    /** Aviso propio del sorteo, arriba de los datos de transferencia. */
    note?: string | null;
  };
  raffleTitle?: string;
  /** 0107/0108: moneda del sorteo. */
  currency?: "ARS" | "MXN" | "COP" | "CLP" | "USD";
  /** 0113: bases legales que el jugador debe aceptar antes de reservar. */
  playerTerms?: string | null;
  /** 0106: quien mira es el organizador dueño; no puede comprar acá. */
  esDueno?: boolean;
}

export function NumbersGrid({
  raffleId,
  pricePerNumber,
  raffleStatus,
  isDev = false,
  paymentType = "mercadopago",
  transferInfo,
  raffleTitle,
  currency = "ARS",
  playerTerms = null,
  esDueno = false,
}: NumbersGridProps) {
  const t = useTranslations("NumbersGrid");
  const locale = useLocale();
  const supabase = useMemo(() => createClient(), []);
  const cols = useColumnCount();
  const parentRef = useRef<HTMLDivElement>(null);
  const detailPath =
    locale === "en" ? `/sorteos/${raffleId}` : `/${locale}/sorteos/${raffleId}`;
  const loginBase = locale === "en" ? "/login" : `/${locale}/login`;
  const loginHref = `${loginBase}?next=${encodeURIComponent(detailPath)}`;

  const [numbers, setNumbers] = useState<Map<number, RaffleNumber>>(new Map());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  // Hasta saber si hay sesión no se puede elegir qué columnas pedir: `anon` no
  // tiene privilegio sobre reserved_by/sold_to (migración 0080).
  const [authReady, setAuthReady] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const termsOkRef = useRef(false);
  const pendingRef = useRef<null | "reserve" | "checkout">(null);
  const [error, setError] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [selectionExpired, setSelectionExpired] = useState(false);
  const [loginRequired, setLoginRequired] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [reserving, setReserving] = useState(false);
  // Dirección de entrega: null = todavía no consulté, true/false = resultado.
  // Se usa un ref y no un estado porque el valor se lee dentro del handler de
  // reserva, que corre antes de que un setState se propague.
  const direccionOk = useRef<boolean | null>(null);
  const [pideDireccion, setPideDireccion] = useState(false);
  const [jumpValue, setJumpValue] = useState("");
  // Número que la grilla acaba de ubicar: se resalta unos segundos para que el
  // comprador lo vea aunque la página haya cambiado. `seq` fuerza el efecto
  // cuando se busca el mismo número dos veces.
  const [highlight, setHighlight] = useState<{ num: number; seq: number } | null>(
    null,
  );
  const highlightSeq = useRef(0);
  const jumpTimer = useRef<number | null>(null);
  const [summary, setSummary] = useState<{
    numbers: number[];
    total: number;
    notice?: string;
  } | null>(null);

  const loginTrapRef = useFocusTrap<HTMLDivElement>(loginRequired, () =>
    setLoginRequired(false),
  );
  const summaryTrapRef = useFocusTrap<HTMLDivElement>(Boolean(summary), () =>
    setSummary(null),
  );

  // Paginación: cada página entra completa en el panel, sin scroll anidado.
  // La virtualización se mantiene para el sorteo grande: solo se montan las
  // filas de la página visible.
  const pageRows = 9;
  const pageSize = Math.max(cols, cols * pageRows);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage((prev) => Math.min(prev, Math.max(0, pageCount - 1)));
  }, [pageCount]);

  const pageStart = page * pageSize;
  const pageEnd = Math.min(totalCount, pageStart + pageSize);
  const rowCount = Math.ceil((pageEnd - pageStart) / cols);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 50,
    overscan: 6,
  });

  // 1) Carga inicial en páginas de 1000 filas (límite de PostgREST).
  useEffect(() => {
    // Sin saber si hay sesión no se puede armar el SELECT: anon no puede leer
    // reserved_by/sold_to, así que pedirlas sin sesión devolvería 42501.
    if (!authReady) return;

    let cancelled = false;

    // `anon` no puede leer reserved_by/sold_to (migración 0080): sin sesión se
    // piden solo las columnas públicas y las dos se normalizan a null.
    interface FilaNumeros {
      id: string;
      raffle_id: string;
      number: number;
      status: string;
      reserved_by?: string | null;
      reserved_until: string | null;
      sold_to?: string | null;
      payment_id?: string | null;
      sold_at: string | null;
    }

    async function load() {
      setLoading(true);
      const map = new Map<number, RaffleNumber>();
      const pageSize = 1000;
      let from = 0;

      while (true) {
        const resultado = userId
          ? await supabase
              .from("raffle_numbers")
              .select(
                "id, raffle_id, number, status, reserved_by, reserved_until, sold_to, payment_id, sold_at",
              )
              .eq("raffle_id", raffleId)
              .order("number", { ascending: true })
              .range(from, from + pageSize - 1)
          : await supabase
              .from("raffle_numbers")
              .select(
                "id, raffle_id, number, status, reserved_until, sold_at",
              )
              .eq("raffle_id", raffleId)
              .order("number", { ascending: true })
              .range(from, from + pageSize - 1);

        const data = resultado.data as FilaNumeros[] | null;
        const fetchError = resultado.error;
        if (fetchError || !data || data.length === 0) break;

        data.forEach((n) =>
          map.set(n.number, {
            id: n.id,
            raffle_id: n.raffle_id,
            number: n.number,
            status: n.status as RaffleNumber["status"],
            reserved_by: n.reserved_by ?? null,
            reserved_until: n.reserved_until,
            sold_to: n.sold_to ?? null,
            payment_id: n.payment_id ?? null,
            sold_at: n.sold_at,
          }),
        );
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (!cancelled) {
        setNumbers(map);
        setTotalCount(map.size > 0 ? Math.max(...map.keys()) : 0);
        setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [supabase, raffleId, authReady, userId]);

  // 2) Sesión del usuario.
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  // 2b) Dirección de entrega: se consulta una vez por sesión y se usa como
  // portón al reservar (no al entrar). `null` = todavía no sé, y en ese caso no
  // frenamos la compra: el dato se puede pedir igual desde /perfil.
  useEffect(() => {
    if (!userId) {
      direccionOk.current = null;
      return;
    }
    let cancelado = false;
    supabase
      .from("profiles")
      .select("phone,address_line,city,province,postal_code,country")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelado) return;
        direccionOk.current = direccionEntregaCompleta(data);
      });
    return () => {
      cancelado = true;
    };
  }, [supabase, userId]);

  // 2c) Countdown visual de 10 minutos para la selección (solo frontend).
  useEffect(() => {
    if (selected.size > 0) {
      if (deadline === null) {
        setDeadline(Date.now() + RESERVATION_SECONDS * 1000);
      }
    } else if (deadline !== null) {
      setDeadline(null);
      setRemaining(0);
    }
  }, [selected.size, deadline]);

  useEffect(() => {
    if (deadline === null) return;

    const id = setInterval(() => {
      const diff = deadline - Date.now();
      if (diff <= 0) {
        clearInterval(id);
        setDeadline(null);
        setRemaining(0);
        setSelected(new Set());
        setSelectionExpired(true);
      } else {
        setRemaining(Math.ceil(diff / 1000));
      }
    }, 1000);

    return () => clearInterval(id);
  }, [deadline]);

  // 3) Realtime: actualiza solo las filas que cambian.
  useEffect(() => {
    const channel = supabase
      .channel(`raffle_numbers_${raffleId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "raffle_numbers",
          filter: `raffle_id=eq.${raffleId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setNumbers((prev) => {
              const next = new Map(prev);
              next.delete((payload.old as RaffleNumber).number);
              return next;
            });
          } else {
            const row = payload.new as RaffleNumber;
            setNumbers((prev) => {
              const next = new Map(prev);
              next.set(row.number, row);
              return next;
            });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, raffleId]);

  // El resaltado del número buscado se apaga solo: es una ayuda, no un estado.
  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), 2500);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  // Sin temporizador pendiente al desmontar (o al cambiar de sorteo).
  useEffect(
    () => () => {
      if (jumpTimer.current !== null) window.clearTimeout(jumpTimer.current);
    },
    [],
  );

  const toggle = useCallback(
    (num: number) => {
      setSelectionExpired(false);
      // Bloqueo de sesión: sin usuario logueado no se permite seleccionar.
      if (!userId) {
        setLoginRequired(true);
        return;
      }
      // 0106: el dueño no compra en su propio sorteo.
      if (esDueno) return;
      const status = numbers.get(num)?.status ?? "available";
      if (status !== "available") return;
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(num)) next.delete(num);
        else next.add(num);
        return next;
      });
    },
    [numbers, userId, esDueno],
  );

  const totalPrice = selected.size * pricePerNumber;

  // Enlace de WhatsApp para el prepago manual: lo arma el comprador con los
  // números ya reservados y el organizador recibe el comprobante.
  const isTransfer = paymentType === "transferencia";
  const whatsappContact = transferInfo?.whatsapp ?? null;

  /**
   * Un sorteo sin WhatsApp de contacto no se puede comprar: el comprobante viaja
   * por ahí y `buildWhatsAppHref` devuelve null. Antes el comprador elegía sus
   * números y recién al apretar «Reservar» se enteraba. En producción hay
   * sorteos activos así (creados antes de que el wizard lo exigiera), y el
   * wizard lo exige desde `superRefine` para los nuevos.
   */
  const sinDatosDeCobro = !whatsappContact;

  function buildWhatsAppHref(nums: number[], total: number): string | null {
    const raw = whatsappContact;
    if (!raw) return null;
    const digits = raw.replace(/\D/g, "");
    if (!digits) return null;
    const phone = digits.startsWith("54") ? digits : `54${digits}`;
    const sorted = [...nums].sort((a, b) => a - b);
    const numbersText =
      sorted.length > 0 ? sorted.join(", ") : t("whatsappConfirm");
    const msg = t("whatsappMessage", {
      title: raffleTitle ?? t("whatsappTitle"),
      numbers: numbersText,
      total: formatPriceIn(total, currency, locale),
    });
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  const summaryWhatsappHref = summary
    ? buildWhatsAppHref(summary.numbers, summary.total)
    : null;

  /**
   * Reserva los números elegidos y abre el resumen con el comprobante.
   * La reserva la hace el RPC con hold largo; el pago lo confirma el
   * organizador a mano desde el panel.
   */
  async function handleReservePrepaid() {
    // 0113: sin aceptar las bases legales no se puede reservar. Aplica también
    // a sorteos viejos sin texto: se muestra el fallback genérico.
    if (!termsOkRef.current) {
      pendingRef.current = "reserve";
      setTermsOk(false);
      setShowTerms(true);
      return;
    }
    if (!userId) {
      window.location.href = loginHref;
      return;
    }
    if (selected.size === 0) return;

    const picked = Array.from(selected).sort((a, b) => a - b);

    if (!buildWhatsAppHref(picked, totalPrice)) {
      setError(t("errorNoWhatsapp"));
      return;
    }

    // Sin dirección no se reserva: si el número gana, no habría a dónde mandar
    // el premio. Se pide acá, con los números ya elegidos, y no al entrar al
    // sorteo. Si la consulta falló (null) no frenamos: el dato se puede
    // completar después desde /perfil y no vale la pena perder una venta.
    if (direccionOk.current === false) {
      setPideDireccion(true);
      return;
    }

    setReserving(true);
    setError(null);

    try {
      const { data, error: reserveError } = await supabase.rpc(
        "reserve_numbers_prepaid",
        {
          p_raffle_id: raffleId,
          p_numbers: picked,
          p_hold_hours: PREPAID_HOLD_HOURS,
        },
      );

      if (reserveError) {
        setError(reserveError.message);
        return;
      }

      const reserved = ((data as number[] | null) ?? [])
        .slice()
        .sort((a, b) => a - b);

      if (reserved.length === 0) {
        setSelected(new Set());
        setError(
          t("errorUnavailable", { numbers: picked.join(", ") }),
        );
        return;
      }

      const got = new Set(reserved);
      const missing = picked.filter((n) => !got.has(n));

      // Refleja la reserva en la grilla sin esperar al realtime.
      setNumbers((prev) => {
        const next = new Map(prev);
        reserved.forEach((num) => {
          const row = next.get(num);
          if (row) {
            next.set(num, {
              ...row,
              status: "reserved",
              reserved_by: userId,
              reserved_until: new Date(
                Date.now() + PREPAID_HOLD_HOURS * 60 * 60 * 1000,
              ).toISOString(),
            });
          }
        });
        return next;
      });

      setSummary({
        numbers: reserved,
        total: reserved.length * pricePerNumber,
        notice:
          missing.length > 0
            ? t("errorNotice", { numbers: missing.join(", ") })
            : undefined,
      });
      setSelected(new Set());
      setDeadline(null);

      // Email de respaldo: no bloquea la reserva ni la apertura del resumen.
      void notifyReservation(raffleId, reserved).catch(() => {});
    } catch {
      setError(t("errorNetworkReserve"));
    } finally {
      setReserving(false);
    }
  }

  async function handleCheckout() {
    // 0113: mismo requisito para Mercado Pago, incluso sin texto cargado.
    if (!termsOkRef.current) {
      pendingRef.current = "checkout";
      setTermsOk(false);
      setShowTerms(true);
      return;
    }
    if (!userId) {
      window.location.href = loginHref;
      return;
    }
    if (selected.size === 0) return;

    setCheckingOut(true);
    setError(null);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raffleId,
          numbers: Array.from(selected).sort((a, b) => a - b),
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(t("errorPayment"));
        // Si algunos números ya no estaban disponibles, recargarlos.
        if (json.unavailable) {
          const unavailable = new Set<number>(json.unavailable);
          setSelected((prev) => {
            const next = new Set(prev);
            unavailable.forEach((n) => next.delete(n));
            return next;
          });
        }
        return;
      }

      // Redirige a Checkout Pro de Mercado Pago.
      if (json.init_point) {
        window.location.href = json.init_point;
      }
    } catch {
      setError(t("errorNetworkPayment"));
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleMockPayment() {
    if (!userId) {
      window.location.href = loginHref;
      return;
    }
    if (selected.size === 0) return;

    setCheckingOut(true);
    setError(null);

    try {
      const res = await fetch("/api/mock-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raffleId,
          numbers: Array.from(selected).sort((a, b) => a - b),
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(t("errorMock"));
        if (json.unavailable) {
          const unavailable = new Set<number>(json.unavailable);
          setSelected((prev) => {
            const next = new Set(prev);
            unavailable.forEach((n) => next.delete(n));
            return next;
          });
        }
        return;
      }

      window.location.href = "/pago/exitoso";
    } catch {
      setError(t("errorNetworkMock"));
    } finally {
      setCheckingOut(false);
    }
  }

  const isActive = raffleStatus === "active";
  const digits = totalCount > 0 ? String(totalCount).length : 4;
  const fmtNum = (n: number) => String(n).padStart(digits, "0");

  const availableCount = useMemo(() => {
    let count = 0;
    numbers.forEach((number) => {
      if (number.status === "available") count += 1;
    });
    return count;
  }, [numbers]);

  /** Cambia a la página del número y lo resalta; opcionalmente le da el foco. */
  function goToNumber(target: number, moveFocus = false) {
    const location = findNumberLocation(target, totalCount, pageSize, cols);
    if (!location) return;

    setError(null);
    setPage(location.page);
    highlightSeq.current += 1;
    setHighlight({ num: target, seq: highlightSeq.current });

    // Al tipear NO movemos el foco: el comprador sigue escribiendo en el
    // campo. Solo lo pedimos al confirmar con Enter o «Ir».
    if (!moveFocus) return;

    // La página nueva se pinta en el próximo render: recién ahí existe el
    // botón del número para poder enfocarlo.
    window.setTimeout(() => {
      parentRef.current
        ?.querySelector<HTMLButtonElement>(`[data-number="${target}"]`)
        ?.focus({ preventScroll: true });
    }, 80);
  }

  function jumpToNumber() {
    const target = parseJumpNumber(jumpValue, totalCount);
    if (target === null) {
      setError(
        t("errorJumpRange", {
          max: totalCount.toLocaleString(locale),
        }),
      );
      return;
    }

    goToNumber(target, true);

    // Confirmar con Enter o «Ir» además elige el número si está disponible.
    const status = numbers.get(target)?.status ?? "available";
    if (status !== "available") {
      setError(
        t("errorNumberUnavailable", {
          number: fmtNum(target),
          status:
            status === "sold" ? t("statusSold") : t("statusReserved"),
        }),
      );
      return;
    }

    if (!userId) {
      setLoginRequired(true);
      return;
    }

    setSelectionExpired(false);
    setSelected((prev) => {
      if (prev.has(target)) return prev;
      const next = new Set(prev);
      next.add(target);
      return next;
    });
  }

  /**
   * Mientras escribe, la grilla ubica el número sin seleccionarlo: evita
   * saltos a medio tipear y deja la selección para Enter o «Ir».
   */
  function handleJumpChange(raw: string) {
    const normalized = normalizeJumpInput(raw, digits);
    setJumpValue(normalized);

    if (jumpTimer.current !== null) {
      window.clearTimeout(jumpTimer.current);
      jumpTimer.current = null;
    }

    const target = parseJumpNumber(normalized, totalCount);
    if (target === null) return;

    jumpTimer.current = window.setTimeout(() => goToNumber(target), 350);
  }

  function clearSelection() {
    setSelected(new Set());
    setDeadline(null);
    setRemaining(0);
    setError(null);
  }

  return (
    <div className={cn("space-y-4", selected.size > 0 && "pb-28 lg:pb-0")}>
      {isDev && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-950 dark:text-amber-100"
        >
          <FlaskConical
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-semibold">{t("simulationTitle")}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-amber-900/90 dark:text-amber-100/90">
              {t("simulationText")}
            </p>
          </div>
        </div>
      )}

      {esDueno && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
          <p className="font-semibold">{t("ownerTitle")}</p>
          <p className="mt-1">{t("ownerText")}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-subtle">
          <span>
            <span aria-live="polite">
              {t("selectedCount", { count: selected.size })}
            </span>{" "}
            · {t("total")}{" "}
            <span className="font-semibold text-foreground">
              {formatPriceIn(totalPrice, currency, locale)}
            </span>
          </span>
          {selected.size > 0 && deadline !== null && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground"
              title={t("timerTitle")}
            >
              <Clock className="h-3 w-3" aria-hidden="true" />{" "}
              {t("chooseIn", { time: formatCountdown(remaining) })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {userId ? (
            <Button
              onClick={handleReservePrepaid}
              disabled={
                selected.size === 0 ||
                reserving ||
                !isActive ||
                sinDatosDeCobro ||
                esDueno
              }
            >
              <MessageCircle className="mr-1.5 h-4 w-4" />
              {reserving ? t("reserving") : t("reserveSend")}
            </Button>
          ) : (
            <LocaleLink href={loginHref} className={buttonVariants()}>
              <MessageCircle className="mr-1.5 h-4 w-4" />
              {t("loginToJoin")}
            </LocaleLink>
          )}

          {MP_ENABLED && !isTransfer && (
            <>
              {isDev && (
                <Button
                  onClick={handleMockPayment}
                  disabled={selected.size === 0 || checkingOut || !isActive || esDueno}
                >
                  {checkingOut
                    ? t("processing")
                    : userId
                      ? t("simulateDev")
                      : t("loginToJoin")}
                </Button>
              )}
              <Button
                variant={isDev ? "outline" : "default"}
                onClick={handleCheckout}
                disabled={selected.size === 0 || checkingOut || !isActive || esDueno}
              >
                {checkingOut
                  ? t("preparingPayment")
                  : userId
                    ? isDev
                      ? t("payReal")
                      : t("reservePay")
                    : t("loginToJoin")}
              </Button>
            </>
          )}
        </div>
      </div>

      {authReady && !userId && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-brand-500/30 bg-brand-500/[0.06] p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <LogIn
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-fg">{t("loginBannerTitle")}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-fg-subtle">
                {t("loginBannerText")}
              </p>
            </div>
          </div>
          <LocaleLink
            href={loginHref}
            className={cn(buttonVariants({ size: "sm" }), "w-full sm:w-auto")}
          >
            {t("loginBannerCta")}
          </LocaleLink>
        </div>
      )}

      {isTransfer && (
        <p className="text-[12px] leading-relaxed text-fg-muted">
          {t.rich("transferDisclaimer", {
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
      )}

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-[13px] text-destructive">
          {error}
        </p>
      )}

      {selectionExpired && (
        <p className="flex items-start gap-2 rounded-md bg-amber-500/10 p-3 text-[13px] text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" /> {t("selectionExpired")}
        </p>
      )}

      <div className="space-y-2">
        {sinDatosDeCobro && (
          <p
            role="status"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200"
          >
            <strong>{t("cannotBuyTitle")}</strong> {t("cannotBuyText")}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            {t("tapNumber")}
            <span className="ml-1 font-normal text-muted-foreground">
              {t("blockedHint")}
            </span>
          </p>
          <span className="text-xs text-muted-foreground">
            {t("availableOf", {
              available: availableCount.toLocaleString(locale),
              total: totalCount.toLocaleString(locale),
            })}
          </span>
        </div>
        <div
          className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border border-hairline bg-panel-1/60 px-3 py-2 text-[12px] text-fg-muted"
          aria-label={t("legendAria")}
        >
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[3px] border border-emerald-600/60 bg-emerald-500/25" />{" "}
            {t("available")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full bg-amber-500" />{" "}
            {t("reserved")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[3px] border border-rose-600/60 bg-rose-500/25" />{" "}
            {t("sold")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[3px] bg-brand-500" />{" "}
            {t("yourSelection")}
          </span>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label
              htmlFor="jump-number"
              className="text-xs text-muted-foreground"
            >
              {t("jumpLabel")}
            </label>
            <Input
              id="jump-number"
              inputMode="numeric"
              pattern="[0-9]*"
              value={jumpValue}
              onChange={(event) => handleJumpChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  jumpToNumber();
                }
              }}
              placeholder={t("jumpPlaceholder", {
                number: fmtNum(Math.min(150, totalCount)),
              })}
              aria-describedby="jump-number-help"
              className="h-9 w-28"
            />
            <p
              id="jump-number-help"
              className="w-full text-[11px] text-muted-foreground"
            >
              {t("jumpHelp")}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={jumpToNumber}>
            {t("go")}
          </Button>
          {selected.size > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearSelection}
            >
              {t("clearSelection")}
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="py-16 text-center text-muted-foreground">
          {t("loading")}
        </p>
      ) : (
        <div
          ref={parentRef}
          className="overflow-hidden rounded-xl border border-hairline bg-panel-1 p-2 sm:p-3"
        >
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: "relative",
              width: "100%",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const start = pageStart + virtualRow.index * cols;
              return (
                <div
                  key={virtualRow.key}
                  className="grid gap-1.5"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: virtualRow.size,
                    transform: `translateY(${virtualRow.start}px)`,
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: cols }).map((_, i) => {
                    const num = start + i + 1;
                    if (num > pageEnd) {
                      return <div key={i} />;
                    }
                    const n = numbers.get(num);
                    const status = n?.status ?? "available";
                    const isSelected = selected.has(num);
                    const disabled = status !== "available" || !isActive;

                    return (
                      <button
                        key={num}
                        type="button"
                        data-number={num}
                        onClick={() => toggle(num)}
                        disabled={disabled}
                        aria-label={t("numberAria", {
                          number: fmtNum(num),
                          status:
                            status === "sold"
                              ? t("sold")
                              : status === "reserved"
                                ? t("reserved")
                                : t("available"),
                        })}
                        aria-pressed={isSelected}
                        className={cn(
                          "relative flex h-11 min-h-11 w-full min-w-0 touch-manipulation select-none items-center justify-center overflow-hidden rounded-md border text-xs font-semibold leading-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:min-h-10 sm:text-[13px]",
                          status === "available" &&
                            !isSelected &&
                            "border-hairline-strong bg-panel-1 text-fg hover:border-brand-500/70 hover:bg-brand-500/[0.06]",
                          status === "sold" &&
                            "cursor-not-allowed border-rose-500/40 bg-rose-500/15 text-rose-800 line-through dark:text-rose-200",
                          status === "reserved" &&
                            "cursor-not-allowed border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-200",
                          isSelected &&
                            "border-brand-500 bg-brand-500 font-bold text-ink ring-2 ring-brand-500/30",
                          highlight?.num === num &&
                            "border-amber-400 ring-2 ring-amber-400/70 ring-offset-1 ring-offset-panel-1",
                          disabled && "cursor-not-allowed",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute right-1 top-1 h-2 w-2 rounded-full",
                            status === "available" && "bg-emerald-500",
                            status === "reserved" && "bg-amber-500",
                            status === "sold" && "bg-rose-500",
                            isSelected && "bg-ink",
                          )}
                        />
                        {fmtNum(num)}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!loading && totalCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[12px] text-fg-subtle">
            {t("range", {
              from: (pageStart + 1).toLocaleString(locale),
              to: pageEnd.toLocaleString(locale),
              total: totalCount.toLocaleString(locale),
            })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              disabled={page === 0}
            >
              {t("previous")}
            </Button>
            <span className="font-mono text-[11px] text-fg-subtle">
              {t("pageOf", { page: page + 1, total: pageCount })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((prev) => Math.min(pageCount - 1, prev + 1))}
              disabled={page >= pageCount - 1}
            >
              {t("next")}
            </Button>
          </div>
        </div>
      )}

      {selected.size > 0 && isActive && !summary && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-canvas/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {t("selectedShort", { count: selected.size })}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatPriceIn(totalPrice, currency, locale)}
                {deadline !== null && remaining > 0
                  ? ` ${t("chooseInShort", {
                      time: formatCountdown(remaining),
                    })}`
                  : ""}
              </p>
            </div>
            {userId ? (
              <Button
                className="shrink-0"
                disabled={reserving || !isActive || esDueno}
                onClick={handleReservePrepaid}
              >
                <MessageCircle className="mr-1.5 h-4 w-4" />
                {reserving ? t("reserving") : t("reserveShort")}
              </Button>
            ) : (
              <LocaleLink href={loginHref} className={buttonVariants()}>
                <MessageCircle className="mr-1.5 h-4 w-4" />
                {t("loginShort")}
              </LocaleLink>
            )}
          </div>
        </div>
      )}

      {loginRequired && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-required-title"
          onClick={() => setLoginRequired(false)}
        >
          <div
            ref={loginTrapRef}
            tabIndex={-1}
            className="w-full max-w-sm rounded-xl border border-hairline bg-panel-1 p-6 text-center shadow-card outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="login-required-title" className="text-lg font-semibold">
              {t("loginModalTitle")}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("loginModalText")}
            </p>
            <p className="mt-1 text-sm font-medium text-fg">
              {t("loginModalBack")}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="outline" onClick={() => setLoginRequired(false)}>
                {t("cancel")}
              </Button>
              <Button onClick={() => (window.location.href = loginHref)}>
                {t("loginWithGoogle")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {summary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-title"
          onClick={() => setSummary(null)}
        >
          <div
            ref={summaryTrapRef}
            tabIndex={-1}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-hairline bg-panel-1 p-6 shadow-card outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="summary-title" className="text-lg font-semibold">
              {t("summaryTitle")}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("summaryText", {
                count: summary.numbers.length,
                title: raffleTitle ?? t("whatsappTitle"),
              })}
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {summary.numbers.map((n) => (
                <span
                  key={n}
                  className="rounded-md bg-secondary px-2 py-1 font-mono text-sm font-semibold"
                >
                  {fmtNum(n)}
                </span>
              ))}
            </div>

            {summary.notice && (
              <p className="mt-3 flex items-start gap-2 rounded-md bg-amber-500/10 p-2 text-[12px] text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{" "}
                {summary.notice} {t("summaryNoticeExtra")}
              </p>
            )}

            <p className="mt-4 text-sm">
              {t("totalToPay")}{" "}
              <span className="text-lg font-bold">
                {formatPriceIn(summary.total, currency, locale)}
              </span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("holdNote", { hours: PREPAID_HOLD_HOURS })}
            </p>

            {isTransfer &&
              (transferInfo?.alias ||
                transferInfo?.cbu ||
                transferInfo?.bank) && (
                <div className="mt-4 space-y-1.5">
                  {/* Aviso del propio sorteo (0090). Va primero, antes de que
                      nadie copie el alias. */}
                  {transferInfo.note && (
                    <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                      {transferInfo.note}
                    </p>
                  )}
                  <p className="text-sm font-semibold">
                    {t("transferData")}
                  </p>
                  {transferInfo.alias && (
                    <CopyRow label={t("alias")} value={transferInfo.alias} />
                  )}
                  {transferInfo.cbu && (
                    <CopyRow label={t("cbu")} value={transferInfo.cbu} />
                  )}
                  {transferInfo.bank && (
                    <CopyRow label={t("bank")} value={transferInfo.bank} />
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t("transferHint")}
                  </p>
                </div>
              )}

            {summaryWhatsappHref ? (
              <a
                href={summaryWhatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants(),
                  "mt-4 w-full",
                )}
              >
                <MessageCircle className="mr-1.5 h-4 w-4" />
                {t("sendReceipt")}
              </a>
            ) : (
              <p className="mt-4 flex items-start gap-2 rounded-md bg-amber-500/10 p-3 text-[12px] text-amber-700 dark:text-amber-300">
                {t("noWhatsapp")}
              </p>
            )}

            <p className="mt-3 text-xs text-muted-foreground">
              {t("savedNote", { hours: PREPAID_HOLD_HOURS })}
            </p>

            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => setSummary(null)}
            >
              {t("close")}
            </Button>
          </div>
        </div>
      )}

      {/* La dirección se pide acá, al reservar, y no al entrar al sorteo: pedirla
          antes frena la compra de alguien que todavía no eligió. */}
      {pideDireccion && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="direccion-reserva-title"
        >
          <div className="w-full max-w-lg rounded-2xl border bg-card p-6 shadow-2xl">
            <h2 id="direccion-reserva-title" className="text-lg font-semibold">
              {t("addressTitle")}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("addressText")}
            </p>
            <DeliveryAddressForm
              submitLabel={t("addressSubmit")}
              onSaved={() => {
                direccionOk.current = true;
                setPideDireccion(false);
                void handleReservePrepaid();
              }}
            />
            <Button
              variant="outline"
              className="mt-2 w-full"
              onClick={() => setPideDireccion(false)}
            >
              {t("notNow")}
            </Button>
          </div>
        </div>
      )}

      {showTerms && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowTerms(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-title"
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-background p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="terms-title" className="text-lg font-semibold">
              {t("termsTitle")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("termsText")}
            </p>

            <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
              {playerTerms ?? t("termsFallback")}
            </pre>

            <label className="mt-3 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-amber-600"
                checked={termsOk}
                onChange={(e) => setTermsOk(e.target.checked)}
              />
              <span>
                {t("termsAccept")}
              </span>
            </label>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                className="flex-1"
                disabled={!termsOk}
                onClick={() => {
                  termsOkRef.current = true;
                  setShowTerms(false);
                  setTermsOk(true);
                  const accion = pendingRef.current;
                  pendingRef.current = null;
                  if (accion === "reserve") void handleReservePrepaid();
                  else if (accion === "checkout") void handleCheckout();
                }}
              >
                {t("acceptContinue")}
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowTerms(false)}
              >
                {t("cancel")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
