"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  Search,
  Ticket,
  Undo2,
} from "lucide-react";

import {
  markReservationPaid,
  undoMarkReservationPaid,
} from "@/app/[locale]/admin/sorteos/[id]/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/src/i18n/navigation";
import { waLink } from "@/lib/superadmin";
import { cn, formatDateTime, formatPrice } from "@/lib/utils";

export interface ReservedGroup {
  userId: string;
  name: string;
  phone: string | null;
  numbers: number[];
  expiresAt: string | null;
}

interface ReservedNumbersPanelProps {
  raffleId: string;
  pricePerNumber: number;
  groups: ReservedGroup[];
}

interface LastAction {
  numbers: number[];
  name: string;
}

const UNDO_SECONDS = 10 * 60;

/**
 * Reservas del prepago manual. Para marcar un pago hay que confirmar que el
 * comprobante fue recibido, se puede dejar una nota interna (auditoría) y hay
 * una ventana de 10 minutos para deshacer.
 */
export function ReservedNumbersPanel({
  raffleId,
  pricePerNumber,
  groups,
}: ReservedNumbersPanelProps) {
  const t = useTranslations("AdminNumbers");
  const locale = useLocale();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [verified, setVerified] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [lastAction, setLastAction] = useState<LastAction | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);

  useEffect(() => {
    if (!lastAction) return;

    setUndoLeft(UNDO_SECONDS);

    const interval = setInterval(() => {
      setUndoLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    const timeout = setTimeout(() => setLastAction(null), UNDO_SECONDS * 1000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [lastAction]);

  const q = query.trim().toLowerCase();
  const filtered = groups.filter((group) => {
    if (!q) return true;
    if (group.name.toLowerCase().includes(q)) return true;
    if ((group.phone ?? "").replace(/\D/g, "").includes(q)) return true;
    return group.numbers.some((n) => String(n).includes(q));
  });

  const totalNumbers = groups.reduce(
    (sum, group) => sum + group.numbers.length,
    0,
  );
  const totalAmount = totalNumbers * pricePerNumber;

  function toggleVerified(userId: string) {
    setVerified((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  async function runMarkPaid(numbers: number[], name: string, note?: string) {
    const result = await markReservationPaid(raffleId, numbers, note);

    if (!result.ok) {
      setError(t("panel.errorGeneric"));
      return;
    }

    setMessage(t("panel.markedPaid", { count: result.count, name }));
    setLastAction({ numbers, name });
    router.refresh();
  }

  async function markPaid(group: ReservedGroup) {
    if (!verified.has(group.userId)) return;

    setBusyId(group.userId);
    setError(null);
    setMessage(null);

    await runMarkPaid(
      group.numbers,
      group.name,
      notes[group.userId]?.trim() || undefined,
    );

    setVerified((prev) => {
      const next = new Set(prev);
      next.delete(group.userId);
      return next;
    });
    setBusyId(null);
  }

  async function markVerified() {
    const selectedGroups = groups.filter((group) => verified.has(group.userId));
    const all = Array.from(
      new Set(selectedGroups.flatMap((group) => group.numbers)),
    );

    if (all.length === 0) return;

    if (
      !window.confirm(
        t("panel.bulkConfirm", {
          numbers: all.length,
          buyers: selectedGroups.length,
        }),
      )
    ) {
      return;
    }

    setBusyId("all");
    setError(null);
    setMessage(null);

    await runMarkPaid(all, t("panel.bulkName"));
    setVerified(new Set());
    setBusyId(null);
  }

  async function undo() {
    if (!lastAction) return;

    setBusyId("undo");
    setError(null);
    setMessage(null);

    const result = await undoMarkReservationPaid(
      raffleId,
      lastAction.numbers,
    );

    if (!result.ok) {
      setError(t("panel.errorGeneric"));
    } else {
      setMessage(t("panel.undone", { count: result.count }));
    }

    setLastAction(null);
    setBusyId(null);
    router.refresh();
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={Ticket}
        title={t("panel.emptyTitle")}
        description={t("panel.emptyDescription")}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-3 shadow-soft">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t("panel.statReservations")}
          </p>
          <p className="font-display text-2xl font-bold">{groups.length}</p>
        </div>
        <div className="rounded-xl border bg-card p-3 shadow-soft">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t("panel.statNumbers")}
          </p>
          <p className="font-display text-2xl font-bold">{totalNumbers}</p>
        </div>
        <div className="rounded-xl border bg-card p-3 shadow-soft">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {t("panel.statTotal")}
          </p>
          <p className="font-display text-2xl font-bold">
            {formatPrice(totalAmount, locale)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("panel.searchPlaceholder")}
            className="pl-9"
            aria-label={t("panel.searchAria")}
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {t("panel.filterLine", {
            filtered: filtered.length,
            total: groups.length,
          })}
        </span>
      </div>

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {message && (
        <p className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </p>
      )}

      {lastAction && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p>
            {t.rich("panel.undoBanner", {
              name: lastAction.name,
              minutes: Math.floor(undoLeft / 60),
              seconds: String(undoLeft % 60).padStart(2, "0"),
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void undo()}
            disabled={busyId !== null}
          >
            <Undo2 className="mr-1.5 h-4 w-4" />
            {t("panel.undo")}
          </Button>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("panel.noResults")}
        </p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((group) => {
            const total = group.numbers.length * pricePerNumber;
            const chat = waLink(group.phone);
            const busy = busyId !== null;
            const isVerified = verified.has(group.userId);

            return (
              <li
                key={group.userId}
                className={cn(
                  "space-y-3 rounded-xl border bg-card p-4 shadow-soft",
                  isVerified && "border-emerald-600/50",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-base font-semibold">
                      {group.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("panel.numbersCount", { count: group.numbers.length })} ·{" "}
                      {formatPrice(total, locale)}
                    </p>
                    {group.expiresAt && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        {t("panel.reserveUntil", {
                          date: formatDateTime(group.expiresAt, locale),
                        })}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {group.numbers.map((n) => (
                        <span
                          key={n}
                          className="rounded-md border border-brand-500/30 bg-brand-500/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-800 dark:text-brand-300"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  </div>

                  {group.phone && (
                    <a
                      href={chat ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={!chat}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        !chat && "pointer-events-none opacity-50",
                      )}
                    >
                      <MessageCircle className="mr-1.5 h-4 w-4" />
                      WhatsApp
                    </a>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600"
                      checked={isVerified}
                      onChange={() => toggleVerified(group.userId)}
                      disabled={busy}
                    />
                    {t("panel.receiptReceived")}
                  </label>

                  <Input
                    value={notes[group.userId] ?? ""}
                    onChange={(event) =>
                      setNotes((prev) => ({
                        ...prev,
                        [group.userId]: event.target.value,
                      }))
                    }
                    placeholder={t("panel.notePlaceholder")}
                    maxLength={300}
                    aria-label={t("panel.noteAria", { name: group.name })}
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="success"
                    className="w-full sm:w-auto"
                    disabled={busy || !isVerified}
                    onClick={() => void markPaid(group)}
                    title={
                      isVerified
                        ? t("panel.markPaidTitle")
                        : t("panel.markPaidTitleDisabled")
                    }
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    {busyId === group.userId
                      ? t("panel.marking")
                      : t("panel.markPaid")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {groups.length > 1 && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="success"
            disabled={busyId !== null || verified.size === 0}
            onClick={() => void markVerified()}
            title={t("panel.markVerifiedTitle")}
          >
            {busyId === "all"
              ? t("panel.marking")
              : t("panel.markVerified", { count: verified.size })}
          </Button>
        </div>
      )}
    </div>
  );
}
