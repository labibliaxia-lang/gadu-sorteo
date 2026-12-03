"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/src/i18n/navigation";
import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  approveRoleRequest,
  rejectRoleRequest,
} from "@/app/[locale]/admin/super/actions";

export function RoleRequestActions({ userId }: { userId: string }) {
  const t = useTranslations("SuperRoles");
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setBusy("approve");
    setError(null);
    const res = await approveRoleRequest(userId);
    if (!res.ok) setError(t("error.approve"));
    setBusy(null);
    router.refresh();
  }

  async function reject() {
    setBusy("reject");
    setError(null);
    const res = await rejectRoleRequest(userId);
    if (!res.ok) setError(t("error.reject"));
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" onClick={approve} disabled={busy !== null}>
        <Check className="mr-1.5 h-4 w-4" />
        {busy === "approve" ? t("approving") : t("approve")}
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
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
