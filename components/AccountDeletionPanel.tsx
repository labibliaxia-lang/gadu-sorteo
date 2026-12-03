"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";

import { cancelAccountDeletion, requestAccountDeletion } from "@/app/perfil/deletion-actions";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { BLOCKER_MESSAGES, type DeletionStatus } from "@/lib/account-deletion";

type Fila = { status: DeletionStatus; requested_at: string };

/** Zona del producto, fija para que el servidor y el navegador coincidan. */
const AR_TZ = "America/Argentina/Buenos_Aires";

/** Los bloqueos llegan como texto ya armado; se vuelven a mapear a su código. */
const BLOCKER_CODE_BY_MESSAGE: Record<string, string> = Object.fromEntries(
  Object.entries(BLOCKER_MESSAGES).map(([code, message]) => [message, code]),
);

function blockerKey(message: string): string {
  const code = BLOCKER_CODE_BY_MESSAGE[message];
  return code ? `blockers.${code}` : "blockers.unknown";
}

/**
 * Baja de cuenta: pedirla y cancelarla.
 *
 * No ejecuta el borrado: eso lo aprueba el superadmin. Acá solo se registra la
 * intención, y se avisa por qué todavía no se puede.
 */
export function AccountDeletionPanel() {
  const t = useTranslations("AccountDeletion");
  const locale = useLocale();
  const supabase = createClient();
  const [cargando, setCargando] = useState(true);
  const [solicitud, setSolicitud] = useState<Fila | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bloqueos, setBloqueos] = useState<string[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  async function cargar() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSolicitud(null);
      setCargando(false);
      return;
    }

    const { data } = await supabase
      .from("account_deletion_requests")
      .select("status, requested_at")
      .eq("user_id", user.id)
      .order("requested_at", { ascending: false })
      .limit(1);

    const fila = (data?.[0] as Fila | undefined) ?? null;
    setSolicitud(fila && fila.status === "pending" ? fila : null);
    setCargando(false);
  }

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pedir() {
    setBusy(true);
    setError(null);
    setBloqueos([]);
    const result = await requestAccountDeletion();
    setBusy(false);

    if (!result.ok) {
      setError("errors.request");
      setBloqueos((result.blockers ?? []).map(blockerKey));
      return;
    }

    setConfirmando(false);
    setAviso("requestDone");
    await cargar();
  }

  async function cancelar() {
    setBusy(true);
    setError(null);
    const result = await cancelAccountDeletion();
    setBusy(false);

    if (!result.ok) {
      setError("errors.cancel");
      return;
    }
    setAviso("cancelDone");
    await cargar();
  }

  if (cargando) return null;

  return (
    <section className="rounded-xl border border-hairline bg-panel-1 p-5">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-fg-subtle" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="font-semibold">{t("title")}</h2>

          {solicitud ? (
            <>
              <p className="text-sm text-fg-subtle">
                {t.rich("pendingSince", {
                  status: t(`status.${solicitud.status}`),
                  date: new Date(solicitud.requested_at).toLocaleDateString(
                    locale,
                    { timeZone: AR_TZ },
                  ),
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </p>
              <Button variant="outline" onClick={() => void cancelar()} disabled={busy}>
                {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {t("cancelRequest")}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-fg-subtle">{t("intro")}</p>

              {!confirmando ? (
                <Button variant="outline" onClick={() => setConfirmando(true)}>
                  {t("request")}
                </Button>
              ) : (
                <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                  <p className="text-sm">
                    {t.rich("confirmRich", {
                      strong: (chunks) => <strong>{chunks}</strong>,
                    })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void pedir()} disabled={busy}>
                      {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                      {t("confirmYes")}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setConfirmando(false)}
                      disabled={busy}
                    >
                      {t("confirmNo")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {aviso && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{t(aviso)}</p>
          )}

          {error && (
            <div role="alert" className="space-y-1 rounded-md bg-destructive/10 p-2">
              <p className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {t(error)}
              </p>
              {bloqueos.length > 0 && (
                <ul className="ml-4 list-disc text-xs text-destructive">
                  {bloqueos.map((m) => (
                    <li key={m}>{t(m)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
