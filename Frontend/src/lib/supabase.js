import { createClient } from "@supabase/supabase-js"

let cachedClient = null
let cachedConfig = null
let configPromise = null

export async function loadRuntimeConfig() {
  if (cachedConfig) return cachedConfig
  if (configPromise) return configPromise

  const envUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim()
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim()

  if (envUrl && envKey) {
    cachedConfig = {
      supabaseConfigured: true,
      supabaseUrl: envUrl,
      supabaseAnonKey: envKey,
    }
    return cachedConfig
  }

  configPromise = fetch("/api/config")
    .then((res) => (res.ok ? res.json() : { supabaseConfigured: false }))
    .then((data) => {
      cachedConfig = {
        supabaseConfigured: Boolean(data?.supabaseConfigured && data?.supabaseUrl && data?.supabaseAnonKey),
        supabaseUrl: data?.supabaseUrl || null,
        supabaseAnonKey: data?.supabaseAnonKey || null,
      }
      return cachedConfig
    })
    .catch(() => {
      cachedConfig = { supabaseConfigured: false, supabaseUrl: null, supabaseAnonKey: null }
      return cachedConfig
    })

  return configPromise
}

export async function getSupabaseClient() {
  const cfg = await loadRuntimeConfig()
  if (!cfg.supabaseConfigured) return null
  if (!cachedClient) {
    cachedClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  }
  return cachedClient
}
