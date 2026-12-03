"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/src/i18n/navigation";
import { Loader2, Mail, MessageCircle } from "lucide-react";

import { notifyWinnerManually } from "@/app/[locale]/admin/sorteos/[id]/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { telefonoLegible, waLink } from "@/lib/whatsapp";

/**
 * Reenvía el aviso de premio al ganador. Si no tiene email, ofrece WhatsApp con
 * el teléfono del perfil para que el organizador no quede sin salida.
 */
export function NotifyWinnerButton({ raffleId }: { raffleId: string }) {
  const t = useTranslations("SuperSales");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [telefono, setTelefono] = useState<string | null>(null);

  function enviar() {
    if (!window.confirm(t("notify.confirm"))) {
      return;
    }

    setMensaje(null);
    setError(null);
    setTelefono(null);

    startTransition(async () => {
      const res = await notifyWinnerManually(raffleId);
      if (!res.ok) {
        setError(t("notify.error"));
        setTelefono(res.phone ?? null);
        return;
      }
      setMensaje(t("notify.sent"));
      router.refresh();
    });
  }

  const wa = telefono ? waLink(telefono, t("notify.whatsappMessage")) : null;
  const destino = telefonoLegible(telefono);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={enviar} disabled={pending}>
          {pending ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Mail className="mr-1.5 h-4 w-4" />
          )}
          {t("notify.resend")}
        </Button>

        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <MessageCircle className="mr-1.5 h-4 w-4" />
            {t("notify.whatsapp")}
          </a>
        )}
      </div>

      {destino && (
        <p className="text-[11px] text-fg-subtle">
          {t("notify.whatsappOpens", { phone: destino })}
        </p>
      )}

      {mensaje && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {mensaje}
        </p>
      )}
      {error && (
        <p className="max-w-md text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
