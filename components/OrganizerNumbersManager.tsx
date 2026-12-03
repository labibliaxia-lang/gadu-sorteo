"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useVirtualizer } from "@tanstack/react-virtual";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RaffleNumber } from "@/lib/types";
import {
  markNumbersSold,
  releaseNumbers,
} from "@/app/[locale]/admin/sorteos/[id]/numeros/actions";

function useColumnCount() {
  const [cols, setCols] = useState(5);
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      if (w < 640) setCols(5);
      else if (w < 1024) setCols(10);
      else setCols(20);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return cols;
}

/**
 * Grilla de gestión para el organizador: permite seleccionar números y
 * marcarlos como vendidos (aprobar comprobante) o liberar reservas.
 */
export function OrganizerNumbersManager({ raffleId }: { raffleId: string }) {
  const t = useTranslations("AdminNumbers");
  const supabase = useMemo(() => createClient(), []);
  const cols = useColumnCount();
  const parentRef = useRef<HTMLDivElement>(null);

  const [numbers, setNumbers] = useState<Map<number, RaffleNumber>>(new Map());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rowCount = Math.ceil(totalCount / cols);
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48,
    overscan: 6,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const map = new Map<number, RaffleNumber>();
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error: fetchError } = await supabase
        .from("raffle_numbers")
        .select(
          "id, raffle_id, number, status, reserved_by, reserved_until, sold_to, sold_at",
        )
        .eq("raffle_id", raffleId)
        .order("number", { ascending: true })
        .range(from, from + pageSize - 1);

      if (fetchError || !data || data.length === 0) break;
      data.forEach((n) => map.set(n.number, n as RaffleNumber));
      if (data.length < pageSize) break;
      from += pageSize;
    }

    setNumbers(map);
    setTotalCount(map.size > 0 ? Math.max(...map.keys()) : 0);
    setLoading(false);
  }, [supabase, raffleId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (num: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  };

  async function handleMarkSold() {
    const nums = Array.from(selected).sort((a, b) => a - b);
    if (nums.length === 0) return;
    setBusy(true);
    setMessage(null);
    setError(null);

    const res = await markNumbersSold(raffleId, nums);
    if (!res.ok) {
      setError(t("grid.errorMarkSold"));
    } else {
      setMessage(t("grid.markedSold", { count: res.count ?? nums.length }));
      setSelected(new Set());
      await load();
    }
    setBusy(false);
  }

  async function handleRelease() {
    const nums = Array.from(selected).sort((a, b) => a - b);
    if (nums.length === 0) return;
    setBusy(true);
    setMessage(null);
    setError(null);

    const res = await releaseNumbers(raffleId, nums);
    if (!res.ok) {
      setError(t("grid.errorRelease"));
    } else {
      setMessage(t("grid.released", { count: res.count ?? nums.length }));
      setSelected(new Set());
      await load();
    }
    setBusy(false);
  }

  const digits = totalCount > 0 ? String(totalCount).length : 4;
  const fmtNum = (n: number) => String(n).padStart(digits, "0");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("grid.selectedCount", { count: selected.size })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRelease}
            disabled={busy || selected.size === 0}
          >
            {t("grid.release")}
          </Button>
          <Button
            size="sm"
            onClick={handleMarkSold}
            disabled={busy || selected.size === 0}
          >
            {t("grid.markSold")}
          </Button>
        </div>
      </div>

      {message && (
        <p className="rounded-md bg-green-600/10 p-3 text-sm text-green-700 dark:text-green-300">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mb-2 flex flex-wrap gap-3 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-500" />{" "}
          {t("grid.legendAvailable")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-amber-500" />{" "}
          {t("grid.legendReserved")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-rose-500" />{" "}
          {t("grid.legendSold")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-blue-500" />{" "}
          {t("grid.legendSelected")}
        </span>
      </div>

      {loading ? (
        <p className="py-16 text-center text-muted-foreground">
          {t("grid.loading")}
        </p>
      ) : (
        <div
          ref={parentRef}
          className="h-[60vh] overflow-auto rounded-xl border bg-card p-3 shadow-sm"
        >
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: "relative",
              width: "100%",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const start = virtualRow.index * cols;
              return (
                <div
                  key={virtualRow.key}
                  className="grid gap-1.5"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: virtualRow.size,
                    transform: `translateY(${virtualRow.start}px)`,
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: cols }).map((_, i) => {
                    const num = start + i + 1;
                    if (num > totalCount) return <div key={i} />;
                    const n = numbers.get(num);
                    const status = n?.status ?? "available";
                    const isSelected = selected.has(num);
                    const statusLabel =
                      status === "sold"
                        ? t("grid.status.sold")
                        : status === "reserved"
                          ? t("grid.status.reserved")
                          : t("grid.status.available");

                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => toggle(num)}
                        aria-label={t("grid.numberAria", {
                          number: fmtNum(num),
                          status: statusLabel,
                        })}
                        className={cn(
                          "relative flex h-9 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-card text-xs font-semibold leading-none text-foreground transition-all duration-150 hover:border-slate-400 hover:shadow-sm active:scale-95 dark:border-slate-700 sm:h-10 sm:text-sm",
                          status === "sold" &&
                            "bg-muted/40 text-muted-foreground opacity-70",
                          status === "reserved" &&
                            "bg-amber-500/10 text-amber-800 dark:text-amber-300",
                          isSelected && "border-blue-500 ring-2 ring-blue-500/60",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute right-1 top-1 h-2 w-2 rounded-full",
                            status === "sold" && "bg-rose-500",
                            status === "reserved" && "bg-amber-500",
                            isSelected && "bg-blue-500",
                            status === "available" &&
                              !isSelected &&
                              "bg-emerald-500",
                          )}
                        />
                        {fmtNum(num)}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
