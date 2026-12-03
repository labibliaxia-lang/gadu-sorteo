"use client";

import { useTranslations } from "next-intl";
import { Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/** Comparte la página de resultados con la Web Share API o copia el enlace. */
export function ShareResultsButton({
  titulo,
  ganador,
}: {
  titulo: string;
  ganador: string | null;
}) {
  const t = useTranslations("ShareResults");

  async function compartir() {
    const url = window.location.href;
    const texto = ganador
      ? t("winnerText", { name: ganador, title: titulo })
      : t("text", { title: titulo });

    if (navigator.share) {
      try {
        await navigator.share({ title: texto, text: texto, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyError"));
    }
  }

  return (
    <Button size="lg" onClick={() => void compartir()}>
      <Share2 className="mr-2 h-5 w-5" />
      {t("button")}
    </Button>
  );
}
