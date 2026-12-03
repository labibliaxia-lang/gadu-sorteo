"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Instagram, MapPin, Phone, User } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ImageUploader } from "@/components/ImageUploader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type FormValues = {
  full_name: string;
  phone?: string;
  instagram_url?: string;
  location?: string;
  purchase_message?: string;
  prize_message?: string;
};

export default function AdminPerfilPage() {
  const t = useTranslations("AdminProfile");
  const router = useRouter();
  const supabase = createClient();

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        full_name: z.string().min(2, t("errors.nameMin")),
        phone: z.string().optional(),
        instagram_url: z.string().optional(),
        location: z.string().optional(),
        purchase_message: z.string().optional(),
        prize_message: z.string().optional(),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (data) {
        reset({
          full_name: data.full_name ?? "",
          phone: data.phone ?? "",
          instagram_url: data.instagram_url ?? "",
          location: data.location ?? "",
          purchase_message: data.purchase_message ?? "",
          prize_message: data.prize_message ?? "",
        });
        setAvatarUrl(data.avatar_url ?? null);
      }
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(values: FormValues) {
    setSaving(true);
    setError(null);
    setSuccess(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError(t("errorAuth"));
      setSaving(false);
      return;
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        full_name: values.full_name,
        phone: values.phone || null,
        instagram_url: values.instagram_url || null,
        location: values.location || null,
        avatar_url: avatarUrl,
        purchase_message: values.purchase_message || null,
        prize_message: values.prize_message || null,
      })
      .eq("id", user.id);

    if (updateError) {
      setError(t("errorSave"));
      setSaving(false);
      return;
    }

    setSuccess(t("success"));
    setSaving(false);
    router.refresh();
  }

  if (loading) {
    return <p className="text-muted-foreground">{t("loading")}</p>;
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-2">
              <Label>{t("photoLabel")}</Label>
              <ImageUploader value={avatarUrl} onChange={setAvatarUrl} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="full_name">{t("nameLabel")}</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="full_name"
                  className="pl-9"
                  {...register("full_name")}
                />
              </div>
              {errors.full_name && (
                <p className="text-sm text-destructive">
                  {errors.full_name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">{t("phoneLabel")}</Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="phone"
                  type="tel"
                  className="pl-9"
                  placeholder={t("phonePlaceholder")}
                  {...register("phone")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="instagram_url">{t("instagramLabel")}</Label>
              <div className="relative">
                <Instagram className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="instagram_url"
                  className="pl-9"
                  placeholder={t("instagramPlaceholder")}
                  {...register("instagram_url")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">{t("locationLabel")}</Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="location"
                  className="pl-9"
                  placeholder={t("locationPlaceholder")}
                  {...register("location")}
                />
              </div>
            </div>

            {/* Mensajes de notificación */}
            <div className="space-y-3 rounded-xl border p-4">
              <p className="text-sm font-semibold">{t("notificationsTitle")}</p>
              <div className="space-y-2">
                <Label htmlFor="purchase_message">{t("purchaseLabel")}</Label>
                <Textarea
                  id="purchase_message"
                  rows={3}
                  placeholder={t("purchasePlaceholder")}
                  {...register("purchase_message")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prize_message">{t("prizeLabel")}</Label>
                <Textarea
                  id="prize_message"
                  rows={3}
                  placeholder={t("prizePlaceholder")}
                  {...register("prize_message")}
                />
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            {success && <p className="text-sm text-green-600">{success}</p>}

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? t("saving") : t("save")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
