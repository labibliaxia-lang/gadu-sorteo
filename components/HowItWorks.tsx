import { useTranslations } from "next-intl";
import { ArrowRight, CreditCard, Eye, MousePointerClick, Truck } from "lucide-react";

import { Link } from "@/src/i18n/navigation";

const STEPS = [
  { n: "01", icon: MousePointerClick, key: "choose" },
  { n: "02", icon: CreditCard, key: "pay" },
  { n: "03", icon: Eye, key: "draw" },
] as const;

const GUARANTEES = [
  { icon: Eye, key: "public" },
  { icon: CreditCard, key: "payment" },
  { icon: Truck, key: "delivery" },
] as const;

/**
 * Protocolo del sitio en tres pasos. Antes vivía escondido en un acordeón:
 * la transparencia es el argumento de venta, así que va siempre visible.
 */
export function HowItWorks() {
  const t = useTranslations("HowItWorks");

  return (
    <section className="space-y-8" aria-labelledby="protocolo">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h2
            id="protocolo"
            className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            {t("title")}
          </h2>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-fg-subtle">
            {t("description")}
          </p>
        </div>
        <Link
          href="/como-funciona"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
        >
          {t("cta")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <ol className="grid gap-px overflow-hidden rounded-xl border border-hairline bg-hairline sm:grid-cols-3">
        {STEPS.map((step) => (
          <li key={step.n} className="bg-panel-1 p-6">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] tracking-[0.18em] text-brand-accent">
                {step.n}
              </span>
              <step.icon
                className="h-4 w-4 text-fg-subtle"
                aria-hidden="true"
              />
            </div>
            <h3 className="mt-6 font-display text-lg font-semibold tracking-tight">
              {t(`steps.${step.key}.title`)}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-fg-subtle">
              {t(`steps.${step.key}.desc`)}
            </p>
          </li>
        ))}
      </ol>

      <ul className="grid gap-6 border-t border-hairline pt-8 sm:grid-cols-3">
        {GUARANTEES.map((item) => (
          <li key={item.key} className="flex gap-3">
            <span
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-panel-2 text-brand-accent ring-1 ring-hairline"
              aria-hidden="true"
            >
              <item.icon className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[13px] font-semibold text-fg">
                {t(`guarantees.${item.key}.title`)}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-subtle">
                {t(`guarantees.${item.key}.desc`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
