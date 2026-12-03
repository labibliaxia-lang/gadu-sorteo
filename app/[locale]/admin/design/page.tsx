import { getTranslations } from "next-intl/server";

import { redirectLocale } from "@/src/i18n/redirect";
import {
  CheckCircle2,
  MousePointerClick,
  Palette,
  Table2,
  Type,
} from "lucide-react";

import { requireAdminSession } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ResponsiveTable } from "@/components/ui/responsive-table";

export const dynamic = "force-dynamic";

const swatches = [
  { name: "brand-500", value: "#F5B301", className: "bg-brand-500" },
  { name: "brand-700", value: "#B37F00", className: "bg-brand-700" },
  { name: "ink", value: "#071726", className: "bg-ink" },
  { name: "steel", value: "#64748B", className: "bg-steel" },
  { name: "surface", value: "#F7F9FB", className: "bg-surface" },
];

export default async function DesignPreviewPage() {
  const t = await getTranslations("AdminDesign");
  const actor = await requireAdminSession();
  if (!actor) return redirectLocale("/login");

  const statusVariant = {
    active: "success",
    closed: "warning",
    drawn: "secondary",
  } as const;
  const statusLabel = {
    active: t("status.active"),
    closed: t("status.closed"),
    drawn: t("status.drawn"),
  } as const;

  const sampleRows = [
    { id: "1", raffle: t("samples.tools"), sold: 128, status: "active" as const },
    { id: "2", raffle: t("samples.keys"), sold: 64, status: "closed" as const },
    { id: "3", raffle: t("samples.drill"), sold: 41, status: "drawn" as const },
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          {t("eyebrow")}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("subtitle")}
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border-2 border-dashed border-steel-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("before.label")}
          </p>
          <div className="rounded-lg border border-slate-300 bg-white p-6 shadow-lg">
            <h3 className="text-2xl font-semibold leading-none tracking-tight">
              {t("samples.tools")}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {t("before.description")}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-md">
                {t("before.primaryAction")}
              </button>
              <button className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900">
                {t("before.secondaryAction")}
              </button>
            </div>
          </div>
          <input
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            placeholder={t("before.inputPlaceholder")}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-brand-500/40 bg-brand-50/40 p-4 dark:bg-brand-900/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-800 dark:text-brand-300">
            {t("after.label")}
          </p>
          <Card>
            <CardHeader>
              <CardTitle>{t("samples.tools")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {t("after.description")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button>{t("after.primaryAction")}</Button>
                <Button variant="outline">{t("after.secondaryAction")}</Button>
                <Button variant="success">{t("after.paid")}</Button>
              </div>
              <Input placeholder={t("after.inputPlaceholder")} />
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <Palette className="h-4 w-4 text-brand-600" />
            <CardTitle className="text-base">{t("palette.title")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-5 gap-2">
            {swatches.map((swatch) => (
              <div key={swatch.name} className="space-y-1">
                <div
                  className={`h-10 rounded-md border ${swatch.className}`}
                  title={swatch.value}
                />
                <p className="truncate text-[10px] text-muted-foreground">
                  {swatch.name}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <Type className="h-4 w-4 text-brand-600" />
            <CardTitle className="text-base">
              {t("typography.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="font-display text-2xl font-bold">Space Grotesk</p>
            <p className="text-sm text-muted-foreground">
              {t("typography.body")}
            </p>
            <p className="font-mono text-sm">0123 4567 · hash</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-brand-600" />
            <CardTitle className="text-base">{t("states.title")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Badge>{t("states.active")}</Badge>
            <Badge variant="success">{t("states.paid")}</Badge>
            <Badge variant="warning">{t("states.pending")}</Badge>
            <Badge variant="info">{t("states.reserved")}</Badge>
            <Badge variant="destructive">{t("states.cancelled")}</Badge>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-brand-600" />
          <h2 className="font-display text-xl font-semibold">
            {t("table.title")}
          </h2>
        </div>
        <ResponsiveTable
          rows={sampleRows}
          getRowKey={(row) => row.id}
          columns={[
            {
              key: "raffle",
              header: t("table.raffle"),
              render: (row) => (
                <span className="font-medium">{row.raffle}</span>
              ),
            },
            {
              key: "sold",
              header: t("table.sold"),
              align: "right",
              render: (row) => row.sold,
            },
            {
              key: "status",
              header: t("table.status"),
              align: "right",
              render: (row) => (
                <Badge variant={statusVariant[row.status]}>
                  {statusLabel[row.status]}
                </Badge>
              ),
            },
          ]}
          empty={
            <EmptyState
              title={t("table.emptyTitle")}
              description={t("table.emptyDescription")}
            />
          }
        />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MousePointerClick className="h-3.5 w-3.5" />
          {t("table.hint")}
        </p>
      </section>

      <section className="rounded-2xl border bg-ink p-6 text-white">
        <div className="blueprint-grid rounded-xl p-6">
          <p className="font-mono text-xs uppercase tracking-widest text-brand-accent">
            {t("identity.eyebrow")}
          </p>
          <p className="font-display mt-2 max-w-md text-2xl font-bold">
            {t("identity.title")}
          </p>
          <p className="mt-2 max-w-md text-sm text-white/70">
            {t("identity.description")}
          </p>
        </div>
      </section>
    </div>
  );
}
