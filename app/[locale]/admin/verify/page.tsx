"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { verifyAdmin } from "@/app/[locale]/admin/verify/actions";

const CODE_LENGTH = 25;

export default function AdminVerifyPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string };
}) {
  const t = useTranslations("AdminVerify");
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState("");

  const rawNext = searchParams.next ?? "";
  const next = /^\/(?:(?:es|en|pt)\/)?admin(?:\/|$)/.test(rawNext)
    ? rawNext
    : "/admin/super";

  const errorKey = searchParams.error;
  const error = errorKey
    ? t.has(`errors.${errorKey}`)
      ? t(`errors.${errorKey}`)
      : t("errors.generic")
    : null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col py-8 sm:py-16">
      <div className="w-full rounded-2xl border bg-card p-6 shadow-xl sm:p-8">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-ink">
          <Lock className="h-7 w-7" />
        </div>

        <h1 className="text-center text-2xl font-bold tracking-tight">
          {t("title")}
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {t("description")}
        </p>

        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <form action={verifyAdmin} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="code">{t("label")}</Label>
              <span className="font-mono text-xs text-muted-foreground">
                {code.length}/{CODE_LENGTH}
              </span>
            </div>
            <div className="relative">
              <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="code"
                name="code"
                type={showCode ? "text" : "password"}
                value={code}
                onChange={(e) => setCode(e.target.value.slice(0, CODE_LENGTH))}
                maxLength={CODE_LENGTH}
                className="pl-9 pr-10 font-mono"
                placeholder="•••••••••••••••••••••••••"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? t("hide") : t("show")}
                title={showCode ? t("hide") : t("show")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                {showCode ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button type="submit" className={cn(buttonVariants(), "w-full")}>
            <Lock className="mr-1.5 h-4 w-4" />
            {t("submit")}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          <LocaleLink href="/" className="underline underline-offset-4">
            {t("backHome")}
          </LocaleLink>
        </p>
      </div>
    </div>
  );
}
