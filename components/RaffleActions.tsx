"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import { useRouter } from "@/src/i18n/navigation";
import {
  publishDrawCommitment,
  drawWinner as drawRaffleWinner,
  cancelRaffle,
  closeRaffle as closeRaffleAction,
  reopenRaffle as reopenRaffleAction,
} from "@/app/[locale]/admin/sorteos/[id]/actions";

interface RaffleActionsProps {
  raffleId: string;
  status: string;
  /** Fecha/hora programada del sorteo: el botón se habilita recién ahí. */
  drawDate: string;
  /** Sorteo automático opt-in. */
  autoDraw?: boolean;
  /** ¿Ya se publicó el compromiso (semilla) del sorteo? (migración 0034) */
  hasCommitment: boolean;
  /** Números en estado sold: sin al menos uno no se puede sortear. */
  soldCount?: number;
}

/** Frase literal que exige la action para confirmar una cancelación extrema. */
const CANCEL_PHRASE = "CANCELAR SORTEO";

function splitCountdown(target: number, now: number) {
  const totalSeconds = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const clock = [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

  return { days, clock };
}

export function RaffleActions({
  raffleId,
  status,
  drawDate,
  autoDraw = false,
  hasCommitment,
  soldCount,
}: RaffleActionsProps) {
  const t = useTranslations("AdminRaffleActions");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const drawAt = new Date(drawDate).getTime();
  const validDate = Number.isFinite(drawAt);
  const due = validDate && now !== null && now >= drawAt;

  async function commitSeed() {
    setBusy("commit");
    setError(null);
    const result = await publishDrawCommitment(raffleId);
    if (!result.ok) setError(t("errorGeneric"));
    setBusy(null);
    router.refresh();
  }

  async function closeRaffle() {
    setBusy("close");
    setError(null);
    const result = await closeRaffleAction(raffleId);
    if (!result.ok) setError(t("errorGeneric"));
    setBusy(null);
    router.refresh();
  }

  async function reopenRaffle() {
    setBusy("reopen");
    setError(null);
    const result = await reopenRaffleAction(raffleId);
    if (!result.ok) setError(t("errorGeneric"));
    setBusy(null);
    router.refresh();
  }

  async function drawWinner() {
    setBusy("draw");
    setError(null);
    const result = await drawRaffleWinner(raffleId);
    if (!result.ok) setError(t("errorGeneric"));
    setBusy(null);
    router.refresh();
  }

  async function cancelRaffleAction() {
    if (!window.confirm(t("cancelConfirm"))) {
      return;
    }

    const reason = window.prompt(t("cancelReasonPrompt"));
    if (reason === null) return;

    setBusy("cancel");
    setError(null);

    let result = await cancelRaffle(raffleId, reason || undefined);

    // Con participantes o compromiso, el servidor pide confirmación extrema.
    if (!result.ok && result.requiereConfirmacion) {
      const seguir = window.confirm(t("cancelExtremeConfirm"));
      if (!seguir) {
        setBusy(null);
        return;
      }

      const motivo = window.prompt(t("cancelForcedReasonPrompt"));
      if (!motivo || motivo.trim().length < 10) {
        setError(t("cancelForcedReasonError"));
        setBusy(null);
        return;
      }

      const frase = window.prompt(
        t("cancelPhrasePrompt", { phrase: CANCEL_PHRASE }),
      );
      if (frase !== CANCEL_PHRASE) {
        setError(t("cancelPhraseError"));
        setBusy(null);
        return;
      }

      result = await cancelRaffle(raffleId, motivo, frase);
    }

    if (!result.ok) setError(t("errorGeneric"));
    setBusy(null);
    router.refresh();
  }

  const countdown = now !== null && validDate ? splitCountdown(drawAt, now) : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "active" && (
          <Button variant="outline" onClick={closeRaffle} disabled={busy !== null}>
            {t("close")}
          </Button>
        )}
        {status === "closed" && (
          <Button variant="outline" onClick={reopenRaffle} disabled={busy !== null}>
            {t("reopen")}
          </Button>
        )}
        {(status === "active" || status === "closed") && (
          <Button
            variant="destructive"
            onClick={cancelRaffleAction}
            disabled={busy !== null}
          >
            {busy === "cancel" ? t("cancelling") : t("cancel")}
          </Button>
        )}
        {(status === "active" || status === "closed") && !hasCommitment && (
          <Button
            variant="outline"
            onClick={commitSeed}
            disabled={busy !== null}
          >
            {busy === "commit" ? t("publishing") : t("publishCommitment")}
          </Button>
        )}
        {(status === "active" || status === "closed") && hasCommitment && (
          <Button
            variant="destructive"
            onClick={drawWinner}
            disabled={
              busy !== null ||
              !due ||
              (soldCount !== undefined && soldCount === 0)
            }
            title={due ? t("drawTitleReady") : t("drawTitleLocked")}
          >
            {busy === "draw"
              ? t("drawing")
              : due
                ? autoDraw
                  ? t("drawNow")
                  : t("drawWinner")
                : autoDraw
                  ? t("drawAuto")
                  : t("drawScheduled")}
          </Button>
        )}
      </div>

      {(status === "active" || status === "closed") &&
        hasCommitment &&
        now !== null &&
        validDate &&
        !due && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            {autoDraw
              ? t("countdownAuto", { date: formatDateTime(drawDate, locale) })
              : t("countdown", { date: formatDateTime(drawDate, locale) })}{" "}
            <span className="font-mono font-semibold text-foreground">
              {countdown && countdown.days > 0
                ? t("countdownDays", countdown)
                : countdown?.clock}
            </span>
          </p>
        )}

      {(status === "active" || status === "closed") && hasCommitment && due && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400">
          {autoDraw ? t("autoActive") : t("dueNow")}
        </p>
      )}

      {(status === "active" || status === "closed") &&
        hasCommitment &&
        !validDate && (
          <p className="text-xs text-destructive">{t("invalidDate")}</p>
        )}
      {(status === "active" || status === "closed") &&
        hasCommitment &&
        soldCount === 0 && (
          <p className="text-xs text-muted-foreground">{t("noSold")}</p>
        )}
      {(status === "active" || status === "closed") && !hasCommitment && (
        <p className="text-xs text-muted-foreground">{t("commitmentHint")}</p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
