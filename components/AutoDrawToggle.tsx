"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bot, Hand } from "lucide-react";

import { Link, useRouter } from "@/src/i18n/navigation";
import { setAutoDraw } from "@/app/[locale]/admin/sorteos/[id]/actions";
import { cn, formatDateTime } from "@/lib/utils";

/**
 * Elección del modo de ejecución por sorteo:
 * - Manual (incluido): el organizador ejecuta a la hora; le llega un aviso.
 * - Automático (Premium): se ejecuta solo a la hora, con fallback y cron.
 */
export function AutoDrawToggle({
  raffleId,
  enabled,
  canAutoDraw,
  drawDate,
  hasCommitment,
  soldCount,
  disabled,
}: {
  raffleId: string;
  enabled: boolean;
  canAutoDraw: boolean;
  drawDate: string;
  hasCommitment: boolean;
  soldCount: number;
  disabled?: boolean;
}) {
  const t = useTranslations("AdminDraw");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(auto: boolean) {
    if (auto === enabled) return;
    if (auto && !canAutoDraw) return;

    setBusy(true);
    setError(null);
    const result = await setAutoDraw(raffleId, auto);
    setBusy(false);

    if (!result.ok) {
      setError(t("errorGeneric"));
      return;
    }
    router.refresh();
  }

  const when = drawDate
    ? formatDateTime(drawDate, locale)
    : t("scheduledFallback");

  return (
    <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
      <div>
        <p className="text-sm font-medium">{t("title")}</p>
        <p className="text-xs text-muted-foreground">
          {t("description", { date: when })}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void choose(false)}
          disabled={busy || disabled}
          aria-pressed={!enabled}
          className={cn(
            "rounded-lg border-2 p-3 text-left transition",
            !enabled
              ? "border-amber-500 bg-amber-500/10"
              : "border-border hover:border-amber-500/50",
            (busy || disabled) && "opacity-60",
          )}
        >
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <Hand className="h-4 w-4" />
            {t("manual")}
            {!enabled && (
              <span className="ml-auto text-[10px] uppercase tracking-wide text-amber-800 dark:text-amber-300">
                {t("chosen")}
              </span>
            )}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {t("manualDescription")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void choose(true)}
          disabled={busy || disabled || !canAutoDraw}
          aria-pressed={enabled}
          className={cn(
            "rounded-lg border-2 p-3 text-left transition",
            enabled
              ? "border-amber-500 bg-amber-500/10"
              : "border-border",
            canAutoDraw && !enabled && "hover:border-amber-500/50",
            (!canAutoDraw || busy || disabled) && "opacity-70",
          )}
        >
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <Bot className="h-4 w-4" />
            {t("automatic")}
            {enabled ? (
              <span className="ml-auto text-[10px] uppercase tracking-wide text-amber-800 dark:text-amber-300">
                {t("chosen")}
              </span>
            ) : (
              <span className="ml-auto rounded-full border px-1.5 py-0.5 text-[10px] font-medium">
                {t("premium")}
              </span>
            )}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {t("automaticDescription")}
          </span>
        </button>
      </div>

      {!canAutoDraw && (
        <p className="text-xs text-muted-foreground">
          {t.rich("premiumNote", {
            link: (chunks) => (
              <Link
                href="/planes"
                className="text-amber-800 underline-offset-4 hover:underline dark:text-amber-300"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}

      {!hasCommitment && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          {t("missingCommitment")}
        </p>
      )}
      {soldCount === 0 && (
        <p className="text-xs text-muted-foreground">{t("noSold")}</p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
