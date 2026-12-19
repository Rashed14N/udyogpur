/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional: POST endpoint that receives analytics batches as {events: [...]}. */
  readonly VITE_ANALYTICS_URL?: string;
  /** City Center: your Supabase project URL and its anon (public) key. Never the service_role key. */
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
