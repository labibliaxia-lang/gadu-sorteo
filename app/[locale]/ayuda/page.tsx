import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MessageCircle, ShieldCheck, Ticket, Trophy } from "lucide-react";

import { Link as LocaleLink } from "@/src/i18n/navigation";
import { pageMetadata } from "@/src/i18n/metadata";
import type { Locale } from "@/src/i18n/routing";
import { buttonVariants } from "@/components/ui/button";

const WA_PHONE = (process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "").replace(
  /\D/g,
  "",
);

function whatsappHref(message: string): string {
  if (!WA_PHONE) return "/planes";
  return `https://wa.me/${WA_PHONE}?text=${encodeURIComponent(message)}`;
}

export async function generateMetadata({
  params,
}: {
  params: { locale: Locale };
}): Promise<Metadata> {
  const t = await getTranslations({ locale: params.locale, namespace: "Ayuda" });
  return pageMetadata({
    locale: params.locale,
    path: "/ayuda",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function AyudaPage({
  params,
}: {
  params: { locale: Locale };
}) {
  setRequestLocale(params.locale);
  const t = await getTranslations("Ayuda");

  const toc = [
    { href: "#comprar", label: t("navBuy") },
    { href: "#pagar", label: t("navPay") },
    { href: "#sorteo", label: t("navDraw") },
    { href: "#ganaste", label: t("navWin") },
    { href: "#organizadores", label: t("navOrganizers") },
    { href: "#problemas", label: t("navProblems") },
  ];

  const faqs = [
    ["faq1q", "faq1a"],
    ["faq2q", "faq2a"],
    ["faq3q", "faq3a"],
    ["faq4q", "faq4a"],
    ["faq5q", "faq5a"],
    ["faq6q", "faq6a"],
    ["faq7q", "faq7a"],
    ["faq8q", "faq8a"],
  ] as const;

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <header className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-wide text-amber-800 dark:text-amber-300">
          {t("eyebrow")}
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>

      <nav className="rounded-xl border bg-muted/30 p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tocTitle")}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {toc.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className="text-amber-700 underline-offset-4 hover:underline dark:text-amber-400"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section id="comprar" className="scroll-mt-24 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Ticket className="h-5 w-5 text-amber-500" /> {t("buyTitle")}
        </h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("buy1")}</li>
          <li>{t("buy2")}</li>
          <li>
            {t.rich("buy3", {
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </li>
          <li>{t("buy4")}</li>
        </ol>
      </section>

      <section id="pagar" className="scroll-mt-24 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <MessageCircle className="h-5 w-5 text-amber-500" /> {t("payTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t.rich("payIntro", {
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("pay1")}</li>
          <li>{t("pay2")}</li>
          <li>{t("pay3")}</li>
          <li>{t("pay4")}</li>
        </ol>
        <p className="text-sm text-muted-foreground">{t("payNoCard")}</p>
      </section>

      <section id="sorteo" className="scroll-mt-24 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <ShieldCheck className="h-5 w-5 text-amber-500" /> {t("drawTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t.rich("drawIntro", {
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("draw1")}</li>
          <li>
            {t.rich("draw2", {
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </li>
          <li>{t("draw3")}</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          {t.rich("drawWinners", {
            link: (chunks) => (
              <LocaleLink
                href="/ganadores"
                className="text-amber-700 underline-offset-4 hover:underline dark:text-amber-400"
              >
                {chunks}
              </LocaleLink>
            ),
          })}
        </p>
      </section>

      <section id="ganaste" className="scroll-mt-24 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Trophy className="h-5 w-5 text-amber-500" /> {t("winTitle")}
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("win1")}</li>
          <li>{t("win2")}</li>
          <li>{t("win3")}</li>
        </ul>
      </section>

      <section id="organizadores" className="scroll-mt-24 space-y-3">
        <h2 className="text-xl font-semibold">{t("orgTitle")}</h2>
        <p className="text-sm text-muted-foreground">
          {t.rich("orgIntro", {
            link: (chunks) => (
              <LocaleLink
                href="/planes"
                className="text-amber-700 underline-offset-4 hover:underline dark:text-amber-400"
              >
                {chunks}
              </LocaleLink>
            ),
          })}
        </p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>{t("org1")}</li>
          <li>{t("org2")}</li>
          <li>{t("org3")}</li>
        </ul>
      </section>

      <section id="problemas" className="scroll-mt-24 space-y-3">
        <h2 className="text-xl font-semibold">{t("faqTitle")}</h2>

        {faqs.map(([q, a]) => (
          <details
            key={q}
            className="rounded-lg border p-4 [&_summary]:cursor-pointer"
          >
            <summary className="text-sm font-semibold">{t(q)}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{t(a)}</p>
          </details>
        ))}
      </section>

      <section className="space-y-3 rounded-xl border bg-muted/30 p-6">
        <h2 className="text-xl font-semibold">{t("contactTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("contactText")}</p>
        <div className="flex flex-wrap gap-2">
          <a
            href={whatsappHref(t("whatsappPrefill"))}
            target={
              whatsappHref(t("whatsappPrefill")).startsWith("http")
                ? "_blank"
                : undefined
            }
            rel="noopener noreferrer"
            className={buttonVariants()}
          >
            <MessageCircle className="mr-1.5 h-4 w-4" />
            {t("whatsapp")}
          </a>
          <a
            href="mailto:francofsm84@gmail.com"
            className={buttonVariants({ variant: "outline" })}
          >
            {t("email")}
          </a>
        </div>
        <p className="text-xs text-muted-foreground">
          {t.rich("legal", {
            terms: (chunks) => (
              <LocaleLink
                href="/terminos"
                className="underline underline-offset-4"
              >
                {chunks}
              </LocaleLink>
            ),
            privacy: (chunks) => (
              <LocaleLink
                href="/privacidad"
                className="underline underline-offset-4"
              >
                {chunks}
              </LocaleLink>
            ),
          })}
        </p>
      </section>
    </div>
  );
}
