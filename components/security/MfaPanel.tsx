"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export interface TotpFactorSummary {
  id: string;
  friendlyName: string | null;
  verified: boolean;
}

interface PendingEnrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

/** Nombre legible y único del factor: dos altas el mismo día no deben chocar. */
function factorFriendlyName(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `Gadu ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Devuelve la clave de mensaje para los errores habituales de Supabase MFA. */
function mfaErrorMessage(message: string): string {
  const m = message.toLowerCase();

  if (m.includes("cancel") || m.includes("abortado")) {
    return "errors.cancelled";
  }
  if (m.includes("invalid") || m.includes("incorrect")) {
    return "errors.invalid";
  }
  if (m.includes("expired")) {
    return "errors.expired";
  }
  if (
    m.includes("not enabled") ||
    m.includes("disabled") ||
    m.includes("not supported")
  ) {
    return "errors.notEnabled";
  }
  return "errors.unknown";
}

/**
 * Segundo factor (TOTP) del usuario.
 *
 * El panel no valida nada por sí solo: solo dispara `enroll` y
 * `challengeAndVerify`, y Supabase emite un token nuevo con `aal2`. La
 * autorización real vive en `lib/auth.ts` y en `app/admin/layout.tsx`, que
 * vuelven a leer el nivel de garantía en cada petición.
 */
export function MfaPanel({
  factors,
  currentLevel,
  required,
}: {
  factors: TotpFactorSummary[];
  currentLevel: string | null;
  required: boolean;
}) {
  const t = useTranslations("SecurityMfa");
  const supabase = createClient();
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<PendingEnrollment | null>(null);
  const [code, setCode] = useState("");

  const verified = factors.filter((factor) => factor.verified);
  const pending = factors.filter((factor) => !factor.verified);
  const isAal2 = currentLevel === "aal2";

  async function startEnrollment() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: factorFriendlyName(new Date()),
      });

      if (enrollError) {
        setError(mfaErrorMessage(enrollError.message));
        return;
      }
      if (!data || data.type !== "totp" || !("totp" in data)) {
        setError("errors.enroll");
        return;
      }

      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setCode("");
    } catch (unexpected) {
      setError(
        mfaErrorMessage(
          unexpected instanceof Error ? unexpected.message : String(unexpected),
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(factorId: string) {
    const clean = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(clean)) {
      setError("errors.codeLength");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { error: verifyError } =
        await supabase.auth.mfa.challengeAndVerify({
          factorId,
          code: clean,
        });

      if (verifyError) {
        setError(mfaErrorMessage(verifyError.message));
        return;
      }

      setEnrollment(null);
      setCode("");
      setNotice("noticeEnabled");
      router.refresh();
    } catch (unexpected) {
      setError(
        mfaErrorMessage(
          unexpected instanceof Error ? unexpected.message : String(unexpected),
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeFactor(factorId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId,
      });

      if (unenrollError) {
        setError(mfaErrorMessage(unenrollError.message));
        return;
      }

      setNotice("noticeDisabled");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{t("title")}</p>
              {isAal2 ? (
                <Badge variant="success">{t("badgeVerified")}</Badge>
              ) : verified.length > 0 ? (
                <Badge variant="warning">{t("badgePending")}</Badge>
              ) : (
                <Badge variant="outline">{t("badgeOff")}</Badge>
              )}
            </div>

            <p className="text-sm text-muted-foreground">
              {t("intro")}
            </p>

            {required && !isAal2 && (
              <p className="rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-xs text-amber-900 dark:text-amber-200">
                {t("requiredNotice")}
              </p>
            )}

            {verified.length > 0 && !isAal2 && !enrollment && (
              <div className="space-y-2">
                <p className="text-sm">{t("enterCode")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    className="w-32 font-mono tracking-[0.3em]"
                    aria-label={t("codeAria")}
                  />
                  <Button
                    onClick={() => void confirmCode(verified[0].id)}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : null}
                    {t("verify")}
                  </Button>
                </div>
              </div>
            )}

            {verified.length === 0 && !enrollment && (
              <Button onClick={() => void startEnrollment()} disabled={busy}>
                {busy ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="mr-1.5 h-4 w-4" />
                )}
                {t("activate")}
              </Button>
            )}

            {enrollment && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-medium">{t("step1")}</p>
                {/* El SDK de Supabase ya entrega `qr_code` como data URL completa
                    (auth-js le antepone `data:image/svg+xml;utf-8,`). Envolverla
                    otra vez rompe la imagen; solo se envuelve si viniera cruda. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    enrollment.qrCode.startsWith("data:")
                      ? enrollment.qrCode
                      : `data:image/svg+xml;utf-8,${encodeURIComponent(
                          enrollment.qrCode,
                        )}`
                  }
                  alt={t("qrAlt")}
                  width={160}
                  height={160}
                  className="rounded-md bg-white p-2"
                />
                <p className="text-xs text-muted-foreground">
                  {t.rich("manualSecret", {
                    secret: enrollment.secret,
                    code: (chunks) => (
                      <code className="break-all font-mono text-foreground">
                        {chunks}
                      </code>
                    ),
                  })}
                </p>

                <p className="text-sm font-medium">{t("step2")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    className="w-32 font-mono tracking-[0.3em]"
                    aria-label={t("codeAria")}
                  />
                  <Button
                    onClick={() => void confirmCode(enrollment.factorId)}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : null}
                    {t("confirmActivate")}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEnrollment(null);
                      setCode("");
                      setError(null);
                    }}
                    disabled={busy}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            )}

            {pending.length > 0 && !enrollment && (
              <p className="text-xs text-muted-foreground">
                {t("pendingCount", { count: pending.length })}{" "}
                <button
                  type="button"
                  className="underline underline-offset-4"
                  onClick={() => void removeFactor(pending[0].id)}
                  disabled={busy}
                >
                  {t("discardPending")}
                </button>
              </p>
            )}

            {verified.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t("enrolledOn", {
                  name: verified[0].friendlyName ?? t("noName"),
                })}{" "}
                <button
                  type="button"
                  className="text-destructive underline underline-offset-4"
                  onClick={() => void removeFactor(verified[0].id)}
                  disabled={busy}
                >
                  {t("disable")}
                </button>
              </p>
            )}

            {notice && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {t(notice)}
              </p>
            )}
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {t(error)}
              </p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
