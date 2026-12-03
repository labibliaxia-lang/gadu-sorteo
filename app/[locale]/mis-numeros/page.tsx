import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { pageMetadata } from "@/src/i18n/metadata";
import type { Locale } from "@/src/i18n/routing";
import MisNumerosClient from "./mis-numeros-client";

export async function generateMetadata({
  params,
}: {
  params: { locale: Locale };
}): Promise<Metadata> {
  const t = await getTranslations({
    locale: params.locale,
    namespace: "MisNumeros",
  });
  return pageMetadata({
    locale: params.locale,
    path: "/mis-numeros",
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  });
}

export default function MisNumerosPage({
  params,
}: {
  params: { locale: Locale };
}) {
  setRequestLocale(params.locale);
  return <MisNumerosClient />;
}
