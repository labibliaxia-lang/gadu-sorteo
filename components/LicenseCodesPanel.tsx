"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/src/i18n/navigation";
import {
  Ban,
  Check,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  Sparkles,
  UserMinus,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  generateLicenseCode,
  revokeLicenseBenefit,
  revokeLicenseCode,
} from "@/app/[locale]/admin/super/actions";

interface LicenseCode {
  code: string;
  plan: string;
  status: string;
  created_at: string;
  redeemed_at: string | null;
}

const PLANS = [
  { value: "organizador", labelKey: "plan.organizador" },
  { value: "premium", labelKey: "plan.premium" },
] as const;

const STATUS_KEY: Record<string, string> = {
  active: "status.active",
  redeemed: "status.redeemed",
  revoked: "status.revoked",
};

const STATUS_VARIANT: Record<
  string,
  "success" | "secondary" | "destructive"
> = {
  active: "success",
  redeemed: "secondary",
  revoked: "destructive",
};

const INTL_LOCALES: Record<string, string> = {
  es: "es-AR",
  en: "en-US",
  pt: "pt-BR",
};

function formatDate(value: string | null, locale: string): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(INTL_LOCALES[locale] ?? locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PlanBadge({ plan }: { plan: string }) {
  const t = useTranslations("SuperLicenses");

  if (plan === "premium") {
    return (
      <Badge className="border-transparent bg-brand-500 text-ink">
        <Crown className="mr-1 h-3 w-3" />
        {t("plan.premium")}
      </Badge>
    );
  }
  return <Badge variant="secondary">{t("plan.organizador")}</Badge>;
}

export function LicenseCodesPanel({ codes }: { codes: LicenseCode[] }) {
  const t = useTranslations("SuperLicenses");
  const locale = useLocale();
  const router = useRouter();

  const [plan, setPlan] = useState<string>("organizador");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokingBenefit, setRevokingBenefit] = useState<string | null>(null);

  async function handleGenerate() {
    setBusy(true);
    setError(null);
    setNotice(null);
    setGenerated(null);
    setCopied(false);

    const res = await generateLicenseCode(plan);

    if (!res.ok) {
      setError(t("error.generate"));
    } else {
      setGenerated(res.code ?? null);
      router.refresh();
    }
    setBusy(false);
  }

  async function handleRevoke(code: string) {
    if (!window.confirm(t("confirmRevoke"))) {
      return;
    }

    setRevoking(code);
    setError(null);
    setNotice(null);

    const res = await revokeLicenseCode(code);

    if (!res.ok) {
      setError(t("error.revoke"));
    } else {
      setNotice(t("revokedNotice"));
      router.refresh();
    }
    setRevoking(null);
  }

  async function handleRevokeBenefit(code: string, plan: string) {
    const efecto =
      plan === "premium" ? t("effect.premium") : t("effect.organizer");

    if (!window.confirm(t("confirmRevokeBenefit", { effect: efecto }))) {
      return;
    }

    setRevokingBenefit(code);
    setError(null);
    setNotice(null);

    const res = await revokeLicenseBenefit(code);

    if (!res.ok) {
      setError(t("error.benefit"));
    } else {
      setNotice(t("benefitRemoved"));
      router.refresh();
    }
    setRevokingBenefit(null);
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles: el usuario puede seleccionar el texto.
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={handleGenerate} disabled={busy}>
          {busy ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-1.5 h-4 w-4" />
          )}
          {t("generate")}
        </Button>

        <div className="inline-flex rounded-lg border p-0.5">
          {PLANS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPlan(p.value)}
              disabled={busy}
              className={
                plan === p.value
                  ? "rounded-md bg-amber-500 px-3 py-1 text-xs font-medium text-white"
                  : "rounded-md px-3 py-1 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
              }
            >
              {t(p.labelKey)}
            </button>
          ))}
        </div>

        <p className="text-sm text-muted-foreground">{t("charsNote")}</p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {notice && (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </p>
      )}

      {generated && (
        <div className="rounded-xl border bg-muted/40 p-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("generatedTitle", { plan })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded-lg border bg-background px-3 py-2 font-mono text-base font-bold tracking-wide">
              {generated}
            </code>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyCode(generated)}
            >
              {copied ? (
                <Check className="mr-1.5 h-4 w-4" />
              ) : (
                <Copy className="mr-1.5 h-4 w-4" />
              )}
              {copied ? t("copied") : t("copy")}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("saveNow")}</p>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3">{t("columns.code")}</th>
              <th className="p-3">{t("columns.plan")}</th>
              <th className="p-3">{t("columns.status")}</th>
              <th className="p-3">{t("columns.created")}</th>
              <th className="p-3">{t("columns.redeemed")}</th>
              <th className="p-3 text-right">{t("columns.action")}</th>
            </tr>
          </thead>
          <tbody>
            {codes.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center text-muted-foreground"
                >
                  {t("empty")}
                </td>
              </tr>
            ) : (
              codes.map((c) => (
                <tr key={c.code} className="border-t">
                  <td className="p-3">
                    <code className="break-all font-mono text-xs">
                      {c.code}
                    </code>
                  </td>
                  <td className="p-3">
                    <PlanBadge plan={c.plan} />
                  </td>
                  <td className="p-3">
                    <Badge
                      variant={STATUS_VARIANT[c.status] ?? "secondary"}
                    >
                      {STATUS_KEY[c.status]
                        ? t(STATUS_KEY[c.status])
                        : c.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {formatDate(c.created_at, locale)}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {formatDate(c.redeemed_at, locale)}
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {c.status === "active" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRevoke(c.code)}
                          disabled={revoking === c.code}
                          title={t("revokeTitle")}
                        >
                          <Ban className="mr-1.5 h-4 w-4" />
                          {t("revoke")}
                        </Button>
                      )}
                      {c.status === "redeemed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRevokeBenefit(c.code, c.plan)}
                          disabled={revokingBenefit === c.code}
                          title={t("removeBenefitTitle")}
                        >
                          <UserMinus className="mr-1.5 h-4 w-4" />
                          {t("removeBenefit")}
                        </Button>
                      )}
                      {c.status === "revoked" && (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <KeyRound className="h-3.5 w-3.5" />
        {t("publicRoute")} <code className="font-mono">/planes</code>
      </p>
    </div>
  );
}
