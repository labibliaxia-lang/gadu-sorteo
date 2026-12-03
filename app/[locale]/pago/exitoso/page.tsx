import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { pageMetadata } from "@/src/i18n/metadata";
import type { Locale } from "@/src/i18n/routing";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { locale: Locale };
}): Promise<Metadata> {
  const t = await getTranslations({
    locale: params.locale,
    namespace: "PagoExitoso",
  });
  return pageMetadata({
    locale: params.locale,
    path: "/pago/exitoso",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function PagoExitosoPage({
  params,
}: {
  params: { locale: Locale };
}) {
  setRequestLocale(params.locale);
  const t = await getTranslations("PagoExitoso");

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{t("hint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="flex-1">
              <LocaleLink href="/">{t("home")}</LocaleLink>
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <LocaleLink href="/mis-pagos">{t("payments")}</LocaleLink>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
