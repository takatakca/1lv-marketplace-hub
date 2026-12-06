import type { User } from "@supabase/supabase-js";

/** Seed-data preview is development-only; production always requires real accounts and live data. */
export function isDemoMode(user: User | null | undefined) {
  return import.meta.env.DEV && !user;
}
