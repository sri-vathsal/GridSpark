export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return {
    url: url && url.length > 0 ? url : null,
    anonKey: anonKey && anonKey.length > 0 ? anonKey : null,
    isConfigured: Boolean(url && anonKey),
  };
}
