import { supabase } from "@/integrations/supabase/client";

import { z } from "zod";
import {
  formatLocalizedCAD,
  languageText,
  localeFor,
  type OneLvLanguage,
} from "@/lib/marketplace-language";

const promotionSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  discount_type: z.enum(["percent", "fixed", "free_shipping"]),
  discount_value: z.number().nonnegative(),
  max_discount: z.number().positive().nullable(),
  min_order: z.number().nonnegative(),
  starts_at: z.iso.datetime({ offset: true }).nullable(),
  ends_at: z.iso.datetime({ offset: true }).nullable(),
  first_order_only: z.boolean(),
  stackable: z.boolean(),
  priority: z.number().int(),
});
export type PublicPromotion = z.infer<typeof promotionSchema>;

export async function listPublicPromotions(): Promise<PublicPromotion[]> {
  const { data, error } = await supabase
    .from("public_promotions")
    .select("*")
    .order("priority", { ascending: false })
    .order("ends_at", { ascending: true, nullsFirst: false });

  if (error) throw new Error("Could not load public promotions.");
  return z.array(promotionSchema).parse(data);
}

export function describePromotion(promotion: PublicPromotion, language: OneLvLanguage = "EN") {
  const t = languageText(language);
  if (promotion.discount_type === "free_shipping")
    return t("Free shipping", "Livraison gratuite", "Envío gratis");
  if (promotion.discount_type === "percent") {
    const percent = new Intl.NumberFormat(localeFor(language), {
      style: "percent",
      maximumFractionDigits: 2,
    }).format(promotion.discount_value / 100);
    const cap = promotion.max_discount
      ? formatLocalizedCAD(promotion.max_discount, language)
      : null;
    return (
      t(`${percent} off`, `${percent} de rabais`, `${percent} de descuento`) +
      (cap ? t(` · up to ${cap}`, ` · jusqu’à ${cap}`, ` · hasta ${cap}`) : "")
    );
  }
  const amount = formatLocalizedCAD(promotion.discount_value, language);
  return t(`${amount} off`, `${amount} de rabais`, `${amount} de descuento`);
}

import {
  createPromotion as createPromotionFn,
  listAdminPromotions as listAdminPromotionsFn,
  setPromotionActive as setPromotionActiveFn,
  type PromotionInput,
} from "@/lib/promotions.functions";

export type { PromotionInput };

export type AdminPromotion = PublicPromotion & {
  active: boolean;
  publicly_listed: boolean;
  global_usage_limit: number | null;
  per_customer_limit: number | null;
  promotion_redemptions?: Array<{ id: string; status: string }>;
};

export async function listAdminPromotions(): Promise<AdminPromotion[]> {
  return (await listAdminPromotionsFn()) as unknown as AdminPromotion[];
}

export async function createPromotion(input: PromotionInput) {
  return await createPromotionFn({ data: input });
}

export async function setPromotionActive(promotionId: string, active: boolean) {
  return await setPromotionActiveFn({ data: { promotionId, active } });
}
