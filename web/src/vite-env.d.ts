/// <reference types="vite/client" />

// web/package.json's version, put in by vite.config.ts (`define`).
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_API_ORIGIN?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_CF_ANALYTICS_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
