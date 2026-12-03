import { getTranslations } from "next-intl/server";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations("NotFound");

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-6 py-16 text-center">
      <LocaleSwitcher variant="full" />
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">
          404
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <Button asChild>
        <LocaleLink href="/">{t("home")}</LocaleLink>
      </Button>
    </div>
  );
}
