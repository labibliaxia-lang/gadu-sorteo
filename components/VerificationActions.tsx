"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/src/i18n/navigation";
import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  approveVerification,
  rejectVerification,
} from "@/app/[locale]/admin/verificacion/actions";

export function VerificationActions({
  userId,
  hasAllDocuments = true,
}: {
  userId: string;
  /** Frente + dorso + selfie. Sin las tres no se puede aprobar. */
  hasAllDocuments?: boolean;
}) {
  const t = useTranslations("SuperVerification");
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setBusy("approve");
    setError(null);
    try {
      const res = await approveVerification(userId);
      if (!res.ok) {
        setError(t("error.approve"));
        return;
      }
      router.refresh();
    } catch {
      setError(t("error.approveConnection"));
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    setBusy("reject");
    setError(null);
    try {
      const res = await rejectVerification(userId);
      if (!res.ok) {
        setError(t("error.reject"));
        return;
      }
      router.refresh();
    } catch {
      setError(t("error.rejectConnection"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        onClick={approve}
        disabled={busy !== null || !hasAllDocuments}
        title={
          hasAllDocuments
            ? t("approveTitle")
            : t("approveTitleMissingDocuments")
        }
      >
        <Check className="mr-1.5 h-4 w-4" />
        {t("approve")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={reject}
        disabled={busy !== null}
      >
        <X className="mr-1.5 h-4 w-4" />
        {t("reject")}
      </Button>
      {!hasAllDocuments && (
        <p className="basis-full text-xs text-muted-foreground">
          {t("missingDocuments")}
        </p>
      )}
      {error && <p className="basis-full text-xs text-destructive">{error}</p>}
    </div>
  );
}
