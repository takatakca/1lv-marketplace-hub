import { supabase } from "@/integrations/supabase/client";

export type SavedSearchFilters = {
  category_slug?: string;
  min_price?: number;
  max_price?: number;
  canadian_only?: boolean;
  sale_only?: boolean;
  min_rating?: number;
};

export type SavedSearchSummary = {
  id: string;
  query: string;
  filters: SavedSearchFilters;
  alerts_enabled: boolean;
  created_at: string;
  updated_at: string;
  alert_count: number | string;
  unread_count: number | string;
};

export type SavedSearchAlert = {
  alert_id: string;
  saved_search_id: string;
  search_query: string;
  product_id: string;
  product_slug: string;
  product_title: string;
  product_price: number | string;
  compare_at_price: number | string | null;
  product_images: unknown;
  vendor_name: string;
  created_at: string;
  read_at: string | null;
  product_available: boolean;
};

export async function saveMySearch(query: string, filters: SavedSearchFilters) {
  const { data, error } = await supabase.rpc("save_my_search" as never, {
    _query: query,
    _filters: filters,
  } as never);
  if (error) throw error;
  if (typeof data !== "string") throw new Error("The saved search could not be confirmed.");
  return data;
}

export async function listMySavedSearches(): Promise<SavedSearchSummary[]> {
  const { data, error } = await supabase.rpc("list_my_saved_searches" as never);
  if (error) throw error;
  return (data ?? []) as unknown as SavedSearchSummary[];
}

export async function listMySavedSearchAlerts(limit = 50): Promise<SavedSearchAlert[]> {
  const { data, error } = await supabase.rpc("list_my_saved_search_alerts" as never, {
    _limit: limit,
  } as never);
  if (error) throw error;
  return (data ?? []) as unknown as SavedSearchAlert[];
}

export async function markMySavedSearchAlertsRead() {
  const { data, error } = await supabase.rpc("mark_my_saved_search_alerts_read" as never, {
    _alert_ids: null,
  } as never);
  if (error) throw error;
  return Number(data ?? 0);
}

export async function setMySavedSearchAlertsEnabled(searchId: string, enabled: boolean) {
  const { data, error } = await supabase.rpc("set_my_saved_search_alerts_enabled" as never, {
    _search_id: searchId,
    _enabled: enabled,
  } as never);
  if (error) throw error;
  return data === true;
}

export async function deleteMySavedSearch(searchId: string) {
  const { data, error } = await supabase.rpc("delete_my_saved_search" as never, {
    _search_id: searchId,
  } as never);
  if (error) throw error;
  return data === true;
}
