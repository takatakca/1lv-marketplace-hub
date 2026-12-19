import { createServerFn } from "@tanstack/react-start";

export type PublicMarketplaceSettings = {
  marketplace_name: string;
  support_email: string;
  free_shipping_threshold: number;
  standard_shipping_fee: number;
  allow_guest_checkout: boolean;
  demo_mode: boolean;
  require_vendor_approval: boolean;
  require_product_approval: boolean;
};

// A missing quote or guest policy must never look like a live price or permission.
function money(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "string") return NaN;
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(String(value))) return NaN;
  return Number(value);
}

export const getPublicMarketplaceSettings = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicMarketplaceSettings> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: response, error } = await supabaseAdmin.rpc(
      "get_public_marketplace_settings" as never,
    );
    const data: unknown = response;
    const row = (
      Array.isArray(data) ? (data.length === 1 ? data[0] : null) : data
    ) as Partial<PublicMarketplaceSettings> | null;
    const threshold = money(row?.free_shipping_threshold);
    const fee = money(row?.standard_shipping_fee);
    if (
      error ||
      !row ||
      !Number.isFinite(threshold) ||
      !Number.isFinite(fee) ||
      typeof row.allow_guest_checkout !== "boolean"
    ) {
      throw new Error("Marketplace shipping settings unavailable.");
    }
    return {
      marketplace_name:
        typeof row.marketplace_name === "string" && row.marketplace_name.trim()
          ? row.marketplace_name.trim()
          : "1LV.CA",
      support_email:
        typeof row.support_email === "string" && row.support_email.trim()
          ? row.support_email.trim()
          : "support@1lv.ca",
      free_shipping_threshold: threshold,
      standard_shipping_fee: fee,
      allow_guest_checkout: row.allow_guest_checkout,
      demo_mode: row.demo_mode === true,
      require_vendor_approval: row.require_vendor_approval !== false,
      require_product_approval: row.require_product_approval !== false,
    };
  },
);
