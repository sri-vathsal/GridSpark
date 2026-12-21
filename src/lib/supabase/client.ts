import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getSupabasePublicEnv } from "./env";

export function createSupabaseBrowserClient(): SupabaseClient<Database> {
  const { url, anonKey } = getSupabasePublicEnv();
  if (!url || !anonKey) {
    throw new Error(
      "Supabase environment variables are not configured. Copy .env.example to .env.local."
    );
  }
  return createBrowserClient(url, anonKey) as unknown as SupabaseClient<Database>;
}
