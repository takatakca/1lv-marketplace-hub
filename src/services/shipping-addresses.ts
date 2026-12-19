import { supabase } from "@/integrations/supabase/client";
import { CANADIAN_PROVINCES, type CanadianProvinceCode } from "@/lib/canada-commerce";
import type { Address } from "@/services/checkout";
import { z } from "zod";

const addressRows = z.array(
  z.object({
    id: z.uuid(),
    shipping_address: z.object({
      first_name: z.string().min(1).max(100),
      last_name: z.string().min(1).max(100),
      address: z.string().min(1).max(200),
      city: z.string().min(1).max(100),
      province: z.custom<CanadianProvinceCode>((value) =>
        CANADIAN_PROVINCES.some((p) => p.code === value),
      ),
      postal_code: z.string().regex(/^[A-Z]\d[A-Z] \d[A-Z]\d$/),
      country: z.literal("Canada"),
    }),
  }),
);

export type ShippingAddressRow = z.infer<typeof addressRows>[number];

// The expected ID prevents a stale form from posting into a different session.
// PostgreSQL always obtains the actual owner from an authorized JWT.
export async function listShippingAddresses(userId: string) {
  const { data, error } = await supabase.rpc(
    "list_my_shipping_addresses" as never,
    {
      _expected_user_id: userId,
    } as never,
  );
  if (error) throw error;
  return addressRows.parse(data);
}

export async function saveShippingAddress(userId: string, address: Address) {
  const { data, error } = await supabase.rpc(
    "save_my_shipping_address" as never,
    {
      _expected_user_id: userId,
      _address: address,
    } as never,
  );
  if (error) throw error;
  return z.uuid().parse(data);
}

export async function removeShippingAddress(userId: string, addressId: string) {
  const { data, error } = await supabase.rpc(
    "delete_my_shipping_address" as never,
    {
      _expected_user_id: userId,
      _address_id: addressId,
    } as never,
  );
  if (error || data !== true) throw new Error("Address removal could not be confirmed.");
}
