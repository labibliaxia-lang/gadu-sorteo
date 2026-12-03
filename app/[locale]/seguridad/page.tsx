import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { pageMetadata } from "@/src/i18n/metadata";
import type { Locale } from "@/src/i18n/routing";
import { MfaPanel } from "@/components/security/MfaPanel";
import { PasskeysPanel } from "@/components/security/PasskeysPanel";
import { buttonVariants } from "@/components/ui/button";
import { adminMfaRequired } from "@/lib/flags";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { locale: Locale };
}): Promise<Metadata> {
  const t = await getTranslations({
    locale: params.locale,
    namespace: "Seguridad",
  });
  return pageMetadata({
    locale: params.locale,
    path: "/seguridad",
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  });
}

/**
 * Seguridad de la cuenta: segundo factor (TOTP) y llaves de acceso.
 *
 * Vive fuera de `app/admin/*` a propósito. El layout del panel exige `aal2`
 * cuando `ADMIN_MFA_REQUIRED=true`; si esta pantalla estuviera adentro, el
 * usuario sin factor quedaría encerrado en un bucle de redirecciones.
 */
export default async function SeguridadPage({
  params,
  searchParams,
}: {
  params: { locale: Locale };
  searchParams: { next?: string };
}) {
  setRequestLocale(params.locale);
  const t = await getTranslations("Seguridad");
  const locale = await getLocale();
  const inLocale = (path: string) =>
    locale === "en" ? path : `/${locale}${path}`;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(
      `${inLocale("/login")}?next=${encodeURIComponent(inLocale("/seguridad"))}`,
    );
  }

  const [{ data: assurance }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);

  const totpFactors = (factors?.totp ?? []).map((factor) => ({
    id: factor.id,
    friendlyName: factor.friendly_name ?? null,
    verified: factor.status === "verified",
  }));

  // Solo se acepta un destino interno del panel.
  const rawNext = searchParams.next ?? "";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : null;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>

      <MfaPanel
        factors={totpFactors}
        currentLevel={assurance?.currentLevel ?? null}
        required={adminMfaRequired()}
      />

      <PasskeysPanel />

      <div className="flex flex-wrap gap-3">
        {next && (
          <LocaleLink href={next} className={buttonVariants()}>
            {t("backPanel")}
          </LocaleLink>
        )}
        <LocaleLink
          href="/perfil"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("myProfile")}
        </LocaleLink>
      </div>
    </div>
  );
}
