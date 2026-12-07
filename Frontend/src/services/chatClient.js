import { io } from "socket.io-client"
import { getSupabaseClient } from "../lib/supabase.js"
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_LABEL } from "../utils/attachments.js"

const USERNAME_REGEX = /^[a-z0-9._]{3,24}$/
const SUPABASE_ATTACHMENTS_BUCKET = "chat-attachments"

function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
}

function getAuthCallbackUrl() {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "")
  return `${window.location.origin}${base}/auth/callback`
}

function isMissingFunctionError(error) {
  if (!error) return false
  const msg = String(error.message || "").toLowerCase()
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  )
}

function isMissingTableError(error) {
  if (!error) return false
  const msg = String(error.message || "").toLowerCase()
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    msg.includes("could not find the table") ||
    (msg.includes("relation") && msg.includes("does not exist"))
  )
}

export function friendlyErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "You appear to be offline. Check your connection and try again."
  }
  const raw = typeof err === "string" ? err : String(err?.message || "").trim()
  if (!raw) return fallback
  const lower = raw.toLowerCase()

  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("network request failed")
  ) {
    return "Connection lost. Check your internet and try again."
  }
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email/username or password."
  }
  if (lower.includes("email not confirmed")) {
    return "Confirm your email address from the inbox link before signing in."
  }
  if (lower.includes("jwt expired") || lower.includes("refresh token not found")) {
    return "Your session expired. Sign in again to continue."
  }
  if (lower.includes("row-level security") || lower.includes("violates row-level security")) {
    return "Permission denied by Supabase security policy. Check your RLS rules or sign in again."
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many requests right now. Wait a few seconds and try again."
  }
  if (lower.includes("payload too large") || lower.includes("entity too large")) {
    return `File exceeds the ${MAX_ATTACHMENT_LABEL} upload limit.`
  }
  return raw
}

function deriveUsernameFromAuthUser(user) {
  const metaUsername = normalizeUsername(user?.user_metadata?.username || "")
  if (USERNAME_REGEX.test(metaUsername)) return metaUsername
  const emailPrefix = String(user?.email || "user")
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, "")
  const base = emailPrefix.length >= 3 ? emailPrefix.slice(0, 18) : "user"
  const suffix = String(user?.id || "").replace(/-/g, "").slice(0, 4) || "0001"
  return `${base}_${suffix}`.slice(0, 24)
}

function sanitizeAvatarUrl(raw) {
  const trimmed = String(raw || "").trim()
  if (!trimmed) return ""
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500)
    }
  } catch {
    return ""
  }
  return ""
}

// Memory-only auth token for local Socket.IO fallback mode (never persisted to localStorage)
let memoryToken = null
let activeSocket = null
let activeSupabaseChannels = []
let activeSupabasePresenceChannel = null
let activeSupabaseTypingChannel = null
let activeMode = "realtime"
let activeProfile = null

async function apiFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  }
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`
  }
  const res = await fetch(path, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 404 && !data.error) {
      throw new Error(
        "Supabase is not configured for this static deployment. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in GitHub Repository Secrets and re-run the Deploy workflow."
      )
    }
    throw new Error(data.error || "Something went wrong. Please try again.")
  }
  return data
}

async function ensureSupabaseProfile(supabase, authUser, overrides = {}) {
  const { data: existing, error: fetchErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle()

  if (fetchErr) {
    if (isMissingTableError(fetchErr)) {
      const fallback = {
        id: authUser.id,
        username: normalizeUsername(overrides.username) || deriveUsernameFromAuthUser(authUser),
        full_name:
          overrides.full_name ||
          authUser.user_metadata?.full_name ||
          authUser.user_metadata?.name ||
          "Member",
        bio: overrides.bio || "",
        avatar_url: sanitizeAvatarUrl(
          authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || ""
        ),
        avatar_tone: overrides.avatar_tone || "ink",
        status_note: "",
        status_note_updated_at: null,
        last_seen_at: new Date().toISOString(),
        created_at: authUser.created_at || new Date().toISOString(),
      }
      return { profile: fallback, isNewOAuthUser: false }
    }
    throw new Error(fetchErr.message)
  }

  if (existing) {
    const provider = authUser.app_metadata?.provider
    const createdMs = existing.created_at ? new Date(existing.created_at).getTime() : 0
    const isRecentlyCreated = createdMs > 0 && Date.now() - createdMs < 2 * 60 * 1000
    let alreadyClaimed = false
    try {
      alreadyClaimed = window.localStorage.getItem(`relay_username_claimed_${existing.id}`) === "1"
    } catch {
      alreadyClaimed = false
    }
    return {
      profile: existing,
      isNewOAuthUser: provider === "google" && isRecentlyCreated && !alreadyClaimed,
    }
  }

  const candidateUsername =
    normalizeUsername(overrides.username) || deriveUsernameFromAuthUser(authUser)
  const fullName = (
    overrides.full_name ||
    authUser.user_metadata?.full_name ||
    authUser.user_metadata?.name ||
    candidateUsername
  )
    .trim()
    .slice(0, 60)
  const bio = String(overrides.bio || authUser.user_metadata?.bio || "")
    .trim()
    .slice(0, 160)
  const avatarUrl = sanitizeAvatarUrl(
    overrides.avatar_url ||
      authUser.user_metadata?.avatar_url ||
      authUser.user_metadata?.picture ||
      ""
  )
  const avatarTone = overrides.avatar_tone || authUser.user_metadata?.avatar_tone || "ink"

  let usernameToUse = USERNAME_REGEX.test(candidateUsername)
    ? candidateUsername
    : deriveUsernameFromAuthUser(authUser)

  let insertRes = await supabase
    .from("profiles")
    .upsert(
      {
        id: authUser.id,
        username: usernameToUse,
        full_name: fullName || usernameToUse,
        bio,
        avatar_url: avatarUrl,
        avatar_tone: avatarTone,
      },
      { onConflict: "id" }
    )
    .select("*")
    .single()

  if (insertRes.error && insertRes.error.code === "23505") {
    const suffix = authUser.id.replace(/-/g, "").slice(0, 5)
    usernameToUse = `${usernameToUse.slice(0, 18)}_${suffix}`
    insertRes = await supabase
      .from("profiles")
      .upsert(
        {
          id: authUser.id,
          username: usernameToUse,
          full_name: fullName || usernameToUse,
          bio,
          avatar_url: avatarUrl,
          avatar_tone: avatarTone,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single()
  }

  if (insertRes.error) {
    throw new Error(insertRes.error.message)
  }

  const provider = authUser.app_metadata?.provider
  return {
    profile: insertRes.data,
    isNewOAuthUser: provider === "google",
  }
}

async function hydrateSupabaseConversations(supabase, userId) {
  const { data: myRows, error: partErr } = await supabase
    .from("conversation_participants")
    .select("conversation_id, last_read_at, is_muted, is_pinned, joined_at")
    .eq("user_id", userId)

  if (partErr) {
    if (isMissingTableError(partErr)) return []
    throw new Error(partErr.message)
  }
  if (!myRows || myRows.length === 0) return []

  const convIds = myRows.map((r) => r.conversation_id)
  const myByConv = new Map(myRows.map((r) => [r.conversation_id, r]))

  const [convRes, allPartsRes, msgsRes] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, is_group, title, created_by, last_message_at, created_at")
      .in("id", convIds),
    supabase
      .from("conversation_participants")
      .select(
        "conversation_id, user_id, last_read_at, is_muted, is_pinned, joined_at, profile:profiles(*)"
      )
      .in("conversation_id", convIds),
    supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, message_type, reply_to_id, deleted_at, created_at")
      .in("conversation_id", convIds)
      .order("created_at", { ascending: false })
      .limit(250),
  ])

  if (convRes.error) throw new Error(convRes.error.message)
  if (allPartsRes.error) throw new Error(allPartsRes.error.message)
  if (msgsRes.error) throw new Error(msgsRes.error.message)

  const partsByConv = new Map()
  const profileMap = new Map()
  for (const row of allPartsRes.data || []) {
    if (row.profile) profileMap.set(row.user_id, row.profile)
    const list = partsByConv.get(row.conversation_id) || []
    list.push({
      conversation_id: row.conversation_id,
      user_id: row.user_id,
      last_read_at: row.last_read_at,
      is_muted: row.is_muted,
      is_pinned: row.is_pinned,
      joined_at: row.joined_at,
      profile: row.profile || null,
    })
    partsByConv.set(row.conversation_id, list)
  }

  const lastMsgByConv = new Map()
  const unreadByConv = new Map()
  for (const msg of msgsRes.data || []) {
    if (!lastMsgByConv.has(msg.conversation_id)) {
      lastMsgByConv.set(msg.conversation_id, {
        ...msg,
        body: msg.deleted_at ? "" : msg.body,
        sender: profileMap.get(msg.sender_id) || null,
        reactions: [],
      })
    }
    const mine = myByConv.get(msg.conversation_id)
    if (
      mine &&
      msg.sender_id !== userId &&
      !msg.deleted_at &&
      new Date(msg.created_at).getTime() > new Date(mine.last_read_at).getTime()
    ) {
      unreadByConv.set(msg.conversation_id, (unreadByConv.get(msg.conversation_id) || 0) + 1)
    }
  }

  const list = (convRes.data || []).map((c) => {
    const mine = myByConv.get(c.id)
    return {
      ...c,
      is_muted: Boolean(mine?.is_muted),
      is_pinned: Boolean(mine?.is_pinned),
      last_read_at: mine?.last_read_at || c.created_at,
      unread_count: unreadByConv.get(c.id) || 0,
      participants: partsByConv.get(c.id) || [],
      last_message: lastMsgByConv.get(c.id) || null,
    }
  })

  list.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1
    return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
  })

  return list
}

async function hydrateSupabaseMessages(supabase, conversationId) {
  const { data: msgRows, error } = await supabase
    .from("messages")
    .select(
      "id, conversation_id, sender_id, body, message_type, reply_to_id, deleted_at, created_at, sender:profiles!messages_sender_id_fkey(*)"
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(300)

  if (error) throw new Error(error.message)
  const rows = msgRows || []
  const msgIds = rows.map((m) => m.id)

  let reactionsByMsg = new Map()
  if (msgIds.length > 0) {
    const { data: rxRows } = await supabase
      .from("message_reactions")
      .select("id, message_id, user_id, emoji, created_at")
      .in("message_id", msgIds)

    for (const rx of rxRows || []) {
      const list = reactionsByMsg.get(rx.message_id) || []
      list.push(rx)
      reactionsByMsg.set(rx.message_id, list)
    }
  }

  const byId = new Map(rows.map((m) => [m.id, m]))
  return rows.map((m) => {
    const parent = m.reply_to_id ? byId.get(m.reply_to_id) : null
    return {
      id: m.id,
      conversation_id: m.conversation_id,
      sender_id: m.sender_id,
      sender: m.sender || null,
      body: m.deleted_at ? "" : m.body,
      message_type: m.message_type,
      reply_to_id: m.reply_to_id,
      reply_to: parent
        ? {
            id: parent.id,
            sender_id: parent.sender_id,
            sender_username: parent.sender?.username || "unknown",
            sender_full_name: parent.sender?.full_name || "Unknown",
            body: parent.deleted_at ? "" : parent.body,
            message_type: parent.message_type,
            deleted_at: parent.deleted_at,
          }
        : null,
      deleted_at: m.deleted_at,
      created_at: m.created_at,
      reactions: reactionsByMsg.get(m.id) || [],
    }
  })
}

export const chatClient = {
  getMode() {
    return activeMode
  },

  async init() {
    const supabase = await getSupabaseClient()
    if (!supabase) {
      activeMode = "realtime"
      return { mode: "realtime", profile: activeProfile }
    }

    activeMode = "supabase"

    // If redirected directly with an OAuth/email confirmation PKCE code or hash tokens, finalize session
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const hashParams = new URLSearchParams((window.location.hash || "").replace(/^#/, ""))
      const code = params.get("code")
      const accessToken = hashParams.get("access_token")
      const refreshToken = hashParams.get("refresh_token")

      if (code) {
        try {
          await supabase.auth.exchangeCodeForSession(code)
          window.history.replaceState({}, document.title, window.location.pathname)
        } catch {
          // Ignore stale/expired codes in URL
        }
      } else if (accessToken && refreshToken) {
        try {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          window.history.replaceState({}, document.title, window.location.pathname)
        } catch {
          // Ignore stale/expired hash tokens
        }
      }
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session?.user) {
      activeProfile = null
      return { mode: "supabase", profile: null }
    }

    const ensured = await ensureSupabaseProfile(supabase, session.user)
    activeProfile = ensured.profile
    return {
      mode: "supabase",
      profile: ensured.profile,
      needsUsernameSetup: ensured.isNewOAuthUser,
    }
  },

  async checkUsername(rawUsername) {
    const username = normalizeUsername(rawUsername)
    if (!USERNAME_REGEX.test(username)) {
      return {
        available: false,
        reason: "Use 3–24 lowercase letters, numbers, dots, or underscores.",
      }
    }

    const supabase = await getSupabaseClient()
    if (supabase) {
      const { data, error } = await supabase.rpc("is_username_available", {
        p_username: username,
      })

      if (!error) {
        return {
          available: Boolean(data),
          reason: data ? null : "That username is already taken.",
        }
      }

      // Fallback when RPC isn't in schema cache yet: query profiles table directly
      if (isMissingFunctionError(error)) {
        const { data: row, error: tblErr } = await supabase
          .from("profiles")
          .select("id")
          .eq("username", username)
          .maybeSingle()

        if (tblErr) {
          if (isMissingTableError(tblErr)) {
            return { available: true, schemaMissing: true, reason: null }
          }
          return { available: true, reason: null }
        }
        return {
          available: !row,
          reason: row ? "That username is already taken." : null,
        }
      }

      return { available: true, reason: null }
    }

    return apiFetch(`/api/auth/check-username?username=${encodeURIComponent(username)}`)
  },

  async signUp({ full_name, username, email, password, bio = "", avatar_tone = "ink" }) {
    const cleanUsername = normalizeUsername(username)
    const cleanName = String(full_name || "").trim()
    const cleanEmail = String(email || "").trim().toLowerCase()
    const cleanBio = String(bio || "").trim().slice(0, 160)

    if (!USERNAME_REGEX.test(cleanUsername)) {
      throw new Error("Username must be 3–24 lowercase letters, numbers, dots, or underscores.")
    }

    const supabase = await getSupabaseClient()
    if (supabase) {
      const check = await this.checkUsername(cleanUsername)
      if (!check.available && !check.schemaMissing) {
        throw new Error(check.reason || "That @username is already taken.")
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: getAuthCallbackUrl(),
          data: {
            username: cleanUsername,
            full_name: cleanName,
            bio: cleanBio,
            avatar_tone,
          },
        },
      })
      if (error) throw new Error(error.message)

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error(
          "An account with this email already exists. Try signing in or Continue with Google."
        )
      }

      if (!data.session) {
        return {
          needsEmailConfirmation: true,
          profile: null,
        }
      }

      const ensured = await ensureSupabaseProfile(supabase, data.user, {
        username: cleanUsername,
        full_name: cleanName,
        bio: cleanBio,
        avatar_tone,
      })

      activeProfile = ensured.profile
      return {
        needsEmailConfirmation: false,
        profile: ensured.profile,
      }
    }

    const res = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        full_name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        password,
        bio: cleanBio,
        avatar_tone,
      }),
    })
    memoryToken = res.token
    activeProfile = res.profile
    return { needsEmailConfirmation: false, profile: res.profile }
  },

  async signIn({ identifier, password }) {
    const raw = String(identifier || "").trim()
    const supabase = await getSupabaseClient()
    if (supabase) {
      let emailToUse = raw.toLowerCase()
      if (!raw.includes("@") || raw.startsWith("@")) {
        const cleanUsername = normalizeUsername(raw)
        const { data: resolvedEmail, error: rpcErr } = await supabase.rpc(
          "resolve_email_for_username",
          { p_username: cleanUsername }
        )
        if (rpcErr) {
          if (isMissingFunctionError(rpcErr)) {
            throw new Error(
              "Sign in with your email address to continue."
            )
          }
          throw new Error(rpcErr.message)
        }
        if (!resolvedEmail) {
          throw new Error("Invalid username/email or password.")
        }
        emailToUse = resolvedEmail
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password,
      })
      if (error) throw new Error(error.message)

      const ensured = await ensureSupabaseProfile(supabase, data.user)
      activeProfile = ensured.profile
      return {
        profile: ensured.profile,
      }
    }

    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: raw, password }),
    })
    memoryToken = res.token
    activeProfile = res.profile
    return { profile: res.profile }
  },

  async signInWithGoogle() {
    const supabase = await getSupabaseClient()
    if (!supabase) {
      throw new Error(
        "Connect your Supabase project (SUPABASE_URL and SUPABASE_ANON_KEY) with Google enabled in Supabase Auth to use Google Sign-In."
      )
    }

    const redirectTo = getAuthCallbackUrl()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    })

    if (error) {
      if (String(error.message || "").toLowerCase().includes("provider is not enabled")) {
        throw new Error(
          "Enable Google in Supabase Dashboard → Authentication → Providers → Google, then try again."
        )
      }
      throw new Error(error.message)
    }

    if (!data?.url) {
      throw new Error("Could not start Google sign-in.")
    }

    const width = 520
    const height = 660
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))

    try {
      window.localStorage.removeItem("relay_oauth_callback")
    } catch {
      // Ignore storage errors
    }

    const popup = window.open(
      data.url,
      "relay_google_oauth",
      `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
    )

    if (!popup) {
      throw new Error("Popup was blocked by your browser. Allow popups for this site and try again.")
    }

    const startedAt = Date.now()

    const callbackData = await new Promise((resolve, reject) => {
      let settled = false
      let closeGraceTimer = null
      let channel = null

      const cleanup = () => {
        window.removeEventListener("message", onMessage)
        window.removeEventListener("storage", onStorage)
        if (channel) {
          try {
            channel.close()
          } catch {
            // Ignore
          }
          channel = null
        }
        clearInterval(closeWatcher)
        clearTimeout(timeoutId)
        if (closeGraceTimer) clearTimeout(closeGraceTimer)
      }

      const finish = (payload) => {
        if (settled || !payload || payload.type !== "RELAY_OAUTH_CALLBACK") return
        settled = true
        cleanup()
        try {
          window.localStorage.removeItem("relay_oauth_callback")
        } catch {
          // Ignore
        }
        resolve(payload)
      }

      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return
        finish(event.data)
      }

      const onStorage = (event) => {
        if (event.key !== "relay_oauth_callback" || !event.newValue) return
        try {
          const parsed = JSON.parse(event.newValue)
          if (parsed?.ts >= startedAt && parsed?.payload) {
            finish(parsed.payload)
          }
        } catch {
          // Ignore malformed storage payload
        }
      }

      try {
        if (typeof BroadcastChannel !== "undefined") {
          channel = new BroadcastChannel("relay_oauth_channel")
          channel.onmessage = (event) => finish(event.data)
        }
      } catch {
        // Ignore BroadcastChannel failures
      }

      const closeWatcher = setInterval(() => {
        if (settled) return
        // Check localStorage fallback in case storage event was missed
        try {
          const raw = window.localStorage.getItem("relay_oauth_callback")
          if (raw) {
            const parsed = JSON.parse(raw)
            if (parsed?.ts >= startedAt && parsed?.payload) {
              finish(parsed.payload)
              return
            }
          }
        } catch {
          // Ignore
        }

        if (popup.closed && !closeGraceTimer) {
          closeGraceTimer = setTimeout(() => {
            if (!settled) {
              settled = true
              cleanup()
              reject(new Error("Google sign-in window was closed before completing."))
            }
          }, 1200)
        }
      }, 400)

      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true
          cleanup()
          try {
            popup.close()
          } catch {
            // Ignore cross-origin close error
          }
          reject(new Error("Google sign-in timed out. Please try again."))
        }
      }, 180000)

      window.addEventListener("message", onMessage)
      window.addEventListener("storage", onStorage)
    })

    if (callbackData.error) {
      throw new Error(callbackData.error_description || callbackData.error)
    }

    let sessionUser = null
    if (callbackData.code) {
      const { data: exchangeData, error: exErr } = await supabase.auth.exchangeCodeForSession(
        callbackData.code
      )
      if (exErr) throw new Error(exErr.message)
      sessionUser = exchangeData.user || exchangeData.session?.user
    } else if (callbackData.access_token && callbackData.refresh_token) {
      const { data: sessionData, error: sessErr } = await supabase.auth.setSession({
        access_token: callbackData.access_token,
        refresh_token: callbackData.refresh_token,
      })
      if (sessErr) throw new Error(sessErr.message)
      sessionUser = sessionData.user || sessionData.session?.user
    } else {
      const { data: sessCheck } = await supabase.auth.getSession()
      sessionUser = sessCheck.session?.user || null
    }

    if (!sessionUser) {
      throw new Error("Could not verify your Google session. Check your Supabase Redirect URLs.")
    }

    const ensured = await ensureSupabaseProfile(supabase, sessionUser)
    activeProfile = ensured.profile
    return {
      profile: ensured.profile,
      needsUsernameSetup: ensured.isNewOAuthUser,
    }
  },

  async signOut() {
    this.disconnectRealtime()
    const supabase = await getSupabaseClient()
    if (supabase) {
      await supabase.auth.signOut()
    }
    memoryToken = null
    activeProfile = null
  },

  async updateProfile(updates) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const payload = {}
      if (typeof updates.full_name === "string")
        payload.full_name = updates.full_name.trim().slice(0, 60)
      if (typeof updates.username === "string") {
        const nextUsername = normalizeUsername(updates.username)
        if (!USERNAME_REGEX.test(nextUsername)) {
          throw new Error(
            "Username must be 3–24 lowercase letters, numbers, dots, or underscores."
          )
        }
        payload.username = nextUsername
      }
      if (typeof updates.bio === "string") payload.bio = updates.bio.trim().slice(0, 160)
      if (typeof updates.avatar_url === "string") {
        payload.avatar_url = sanitizeAvatarUrl(updates.avatar_url)
      }
      if (typeof updates.avatar_tone === "string") payload.avatar_tone = updates.avatar_tone
      if (typeof updates.status_note === "string") {
        const clean = updates.status_note.trim().slice(0, 60)
        payload.status_note = clean
        payload.status_note_updated_at = clean ? new Date().toISOString() : null
      }

      const { data, error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", activeProfile.id)
        .select("*")
        .single()

      if (error) {
        if (error.code === "23505") {
          throw new Error("That @username is already taken.")
        }
        throw new Error(error.message)
      }
      activeProfile = data
      return data
    }

    const res = await apiFetch("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(updates),
    })
    activeProfile = res.profile
    return res.profile
  },

  async searchUsers(query = "") {
    const clean = String(query || "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase()

    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      let builder = supabase
        .from("profiles")
        .select("*")
        .neq("id", activeProfile.id)
        .order("username", { ascending: true })
        .limit(40)

      const safeFilter = clean.replace(/[^a-z0-9._\s-]/g, "").trim()
      if (safeFilter) {
        builder = builder.or(`username.ilike.%${safeFilter}%,full_name.ilike.%${safeFilter}%`)
      }
      const { data, error } = await builder
      if (error) {
        if (isMissingTableError(error)) return []
        throw new Error(error.message)
      }
      return data || []
    }

    const res = await apiFetch(`/api/users?q=${encodeURIComponent(clean)}`)
    return res.users || []
  },

  async fetchConversations() {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      return hydrateSupabaseConversations(supabase, activeProfile.id)
    }
    const res = await apiFetch("/api/conversations")
    return res.conversations || []
  },

  async getOrCreateDm(otherUserId) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      let convId = null
      const { data, error } = await supabase.rpc("get_or_create_dm", {
        p_other_user_id: otherUserId,
      })

      if (!error && data) {
        convId = data
      } else if (isMissingFunctionError(error)) {
        // Fallback without RPC: check existing DM, otherwise create conversation + participants
        const existingList = await hydrateSupabaseConversations(supabase, activeProfile.id)
        const existingDm = existingList.find(
          (c) =>
            !c.is_group &&
            (c.participants || []).some((p) => p.user_id === otherUserId)
        )
        if (existingDm) return existingDm

        const { data: created, error: convErr } = await supabase
          .from("conversations")
          .insert({ is_group: false, created_by: activeProfile.id })
          .select("id")
          .single()
        if (convErr) throw new Error(convErr.message)
        convId = created.id

        const { error: partErr } = await supabase.from("conversation_participants").insert([
          { conversation_id: convId, user_id: activeProfile.id },
          { conversation_id: convId, user_id: otherUserId },
        ])
        if (partErr) throw new Error(partErr.message)
      } else if (error) {
        throw new Error(error.message)
      }

      const list = await hydrateSupabaseConversations(supabase, activeProfile.id)
      return list.find((c) => c.id === convId) || null
    }
    const res = await apiFetch("/api/conversations/dm", {
      method: "POST",
      body: JSON.stringify({ otherUserId }),
    })
    return res.conversation
  },

  async createGroup({ title, memberIds }) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      let convId = null
      const { data, error } = await supabase.rpc("create_group_conversation", {
        p_title: title || null,
        p_member_ids: memberIds,
      })

      if (!error && data) {
        convId = data
      } else if (isMissingFunctionError(error)) {
        const { data: created, error: convErr } = await supabase
          .from("conversations")
          .insert({
            is_group: true,
            title: title?.trim() || null,
            created_by: activeProfile.id,
          })
          .select("id")
          .single()
        if (convErr) throw new Error(convErr.message)
        convId = created.id

        const uniqueIds = Array.from(new Set([activeProfile.id, ...(memberIds || [])]))
        const { error: partErr } = await supabase
          .from("conversation_participants")
          .insert(uniqueIds.map((uid) => ({ conversation_id: convId, user_id: uid })))
        if (partErr) throw new Error(partErr.message)
      } else if (error) {
        throw new Error(error.message)
      }

      const list = await hydrateSupabaseConversations(supabase, activeProfile.id)
      return list.find((c) => c.id === convId) || null
    }
    const res = await apiFetch("/api/conversations/group", {
      method: "POST",
      body: JSON.stringify({ title, memberIds }),
    })
    return res.conversation
  },

  async updateConversation(conversationId, updates) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      if (typeof updates.is_muted === "boolean" || typeof updates.is_pinned === "boolean") {
        const partPayload = {}
        if (typeof updates.is_muted === "boolean") partPayload.is_muted = updates.is_muted
        if (typeof updates.is_pinned === "boolean") partPayload.is_pinned = updates.is_pinned
        const { error } = await supabase
          .from("conversation_participants")
          .update(partPayload)
          .eq("conversation_id", conversationId)
          .eq("user_id", activeProfile.id)
        if (error) throw new Error(error.message)
      }
      if (typeof updates.title === "string") {
        const { error } = await supabase
          .from("conversations")
          .update({ title: updates.title.trim().slice(0, 60) || null })
          .eq("id", conversationId)
        if (error) throw new Error(error.message)
      }
      const list = await hydrateSupabaseConversations(supabase, activeProfile.id)
      return list.find((c) => c.id === conversationId) || null
    }

    const res = await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    })
    return res.conversation
  },

  async markConversationRead(conversationId) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const now = new Date().toISOString()
      await supabase
        .from("conversation_participants")
        .update({ last_read_at: now })
        .eq("conversation_id", conversationId)
        .eq("user_id", activeProfile.id)
      return now
    }
    const res = await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: "POST",
    })
    return res.last_read_at
  },

  async leaveConversation(conversationId) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const { error } = await supabase
        .from("conversation_participants")
        .delete()
        .eq("conversation_id", conversationId)
        .eq("user_id", activeProfile.id)
      if (error) throw new Error(error.message)
      return true
    }
    await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/leave`, {
      method: "POST",
    })
    return true
  },

  async fetchMessages(conversationId) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      return hydrateSupabaseMessages(supabase, conversationId)
    }
    const res = await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`)
    return res.messages || []
  },

  async uploadAttachment(conversationId, file) {
    if (!file) {
      throw new Error("Select a file to upload.")
    }
    if (file.size <= 0) {
      throw new Error("Cannot upload an empty file.")
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`File exceeds the ${MAX_ATTACHMENT_LABEL} limit.`)
    }

    const mime = file.type || "application/octet-stream"
    const cleanFileName = String(file.name || "attachment")
      .replace(/[/\\?%*:|"<>]/g, "_")
      .trim()
      .slice(0, 120) || "attachment"

    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const storageSafeName = cleanFileName.replace(/[^a-zA-Z0-9._-]/g, "_")
      const uniquePrefix =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      const storagePath = `${conversationId}/${activeProfile.id}/${uniquePrefix}_${storageSafeName}`

      const { error: uploadErr } = await supabase.storage
        .from(SUPABASE_ATTACHMENTS_BUCKET)
        .upload(storagePath, file, {
          upsert: true,
          cacheControl: "3600",
          contentType: mime,
        })

      if (uploadErr) {
        const msg = String(uploadErr.message || "")
        if (msg.toLowerCase().includes("bucket")) {
          throw new Error(
            `Storage bucket "${SUPABASE_ATTACHMENTS_BUCKET}" was not found in Supabase Storage.`
          )
        }
        throw new Error(msg || "Could not upload file to Supabase Storage.")
      }

      const { data: pubData } = supabase.storage
        .from(SUPABASE_ATTACHMENTS_BUCKET)
        .getPublicUrl(storagePath)

      const publicUrl = pubData?.publicUrl || ""
      if (!publicUrl || !publicUrl.startsWith("https://")) {
        throw new Error("Could not generate a public download URL from Supabase Storage.")
      }

      return {
        url: publicUrl,
        name: cleanFileName,
        mime,
        size: file.size,
        storage: "supabase",
      }
    }

    // Local Realtime mode upload
    const headers = {
      "Content-Type": "application/octet-stream",
      "X-File-Name": encodeURIComponent(cleanFileName),
      "X-File-Type": mime,
    }
    if (memoryToken) {
      headers.Authorization = `Bearer ${memoryToken}`
    }
    const res = await fetch("/api/uploads", {
      method: "POST",
      headers,
      body: file,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.url) {
      throw new Error(data.error || "Could not upload file. Please try again.")
    }
    return {
      url: data.url,
      name: data.name || cleanFileName,
      mime: data.mime || mime,
      size: data.size || file.size,
      storage: "server",
    }
  },

  async loadChecklists() {
    if (!activeProfile) return null
    let localLists = null
    try {
      const raw = window.localStorage.getItem(`relay_checklists_${activeProfile.id}`)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) localLists = parsed
      }
    } catch {
      localLists = null
    }

    const supabase = await getSupabaseClient()
    if (supabase) {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        const remote = user?.user_metadata?.relay_checklists
        if (Array.isArray(remote) && remote.length > 0) {
          return remote
        }
      } catch {
        // Fallback to local cache
      }
    }
    return localLists
  },

  async saveChecklists(lists) {
    if (!activeProfile || !Array.isArray(lists)) return
    const trimmed = lists.slice(0, 20)
    try {
      window.localStorage.setItem(
        `relay_checklists_${activeProfile.id}`,
        JSON.stringify(trimmed)
      )
    } catch {
      // Ignore localStorage quota
    }

    const supabase = await getSupabaseClient()
    if (supabase) {
      await supabase.auth
        .updateUser({
          data: {
            relay_checklists: trimmed,
          },
        })
        .catch(() => {})
    }
  },

  async sendMessage(conversationId, { body = "", message_type = "text", reply_to_id = null }) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const cleanBody = message_type === "heart" ? "❤️" : String(body || "").trim().slice(0, 2000)
      const { data, error } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: activeProfile.id,
          body: cleanBody,
          message_type,
          reply_to_id: reply_to_id || null,
        })
        .select("id")
        .single()
      if (error) throw new Error(error.message)

      await this.markConversationRead(conversationId)
      const all = await hydrateSupabaseMessages(supabase, conversationId)
      return all.find((m) => m.id === data.id) || all[all.length - 1]
    }

    const res = await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ body, message_type, reply_to_id }),
    })
    return res.message
  },

  async unsendMessage(messageId) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const { error } = await supabase
        .from("messages")
        .update({ deleted_at: new Date().toISOString(), body: "" })
        .eq("id", messageId)
        .eq("sender_id", activeProfile.id)
      if (error) throw new Error(error.message)
      return true
    }

    const res = await apiFetch(`/api/messages/${encodeURIComponent(messageId)}`, {
      method: "DELETE",
    })
    return res.message
  },

  async toggleReaction(messageId, emoji) {
    const supabase = await getSupabaseClient()
    if (supabase && activeProfile) {
      const { data: existing } = await supabase
        .from("message_reactions")
        .select("id, emoji")
        .eq("message_id", messageId)
        .eq("user_id", activeProfile.id)
        .maybeSingle()

      if (existing && existing.emoji === emoji) {
        const { error } = await supabase.from("message_reactions").delete().eq("id", existing.id)
        if (error) throw new Error(error.message)
      } else {
        const { error } = await supabase
          .from("message_reactions")
          .upsert(
            { message_id: messageId, user_id: activeProfile.id, emoji },
            { onConflict: "message_id,user_id" }
          )
        if (error) throw new Error(error.message)
      }
      return true
    }

    const res = await apiFetch(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
      method: "POST",
      body: JSON.stringify({ emoji }),
    })
    return res.message
  },

  async connectRealtime(profile, handlers) {
    this.disconnectRealtime()
    if (!profile) return

    const supabase = await getSupabaseClient()
    if (supabase) {
      const presenceChannel = supabase.channel("relay:presence", {
        config: { presence: { key: profile.id } },
      })

      const syncPresence = () => {
        const state = presenceChannel.presenceState()
        const onlineIds = new Set()
        for (const [key, presences] of Object.entries(state)) {
          if (Array.isArray(presences) && presences.length > 0) {
            onlineIds.add(key)
            for (const entry of presences) {
              if (entry?.user_id) {
                onlineIds.add(entry.user_id)
              }
            }
          }
        }
        handlers.onPresenceSync?.(Array.from(onlineIds))
      }

      presenceChannel
        .on("presence", { event: "sync" }, syncPresence)
        .on("presence", { event: "join" }, syncPresence)
        .on("presence", { event: "leave" }, syncPresence)
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await presenceChannel.track({
              user_id: profile.id,
              username: profile.username,
              status: "online",
              online_at: new Date().toISOString(),
            })
            supabase
              .from("profiles")
              .update({ last_seen_at: new Date().toISOString() })
              .eq("id", profile.id)
              .then(() => {})
          }
        })
      activeSupabasePresenceChannel = presenceChannel

      const typingChannel = supabase.channel("relay:typing")
      typingChannel
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (payload && payload.userId !== profile.id) {
            handlers.onTypingUpdate?.(payload)
          }
        })
        .subscribe()
      activeSupabaseTypingChannel = typingChannel

      const dbChannel = supabase
        .channel("relay:db")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "messages" },
          (payload) => {
            handlers.onSupabaseDataChange?.("messages", payload)
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "message_reactions" },
          (payload) => {
            handlers.onSupabaseDataChange?.("message_reactions", payload)
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "conversations" },
          (payload) => {
            handlers.onSupabaseDataChange?.("conversations", payload)
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "conversation_participants" },
          (payload) => {
            handlers.onSupabaseDataChange?.("conversation_participants", payload)
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "profiles" },
          (payload) => {
            handlers.onSupabaseDataChange?.("profiles", payload)
          }
        )
        .subscribe()

      activeSupabaseChannels = [presenceChannel, typingChannel, dbChannel]
      return
    }

    if (!memoryToken) return
    activeSocket = io({
      auth: { token: memoryToken },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    })

    activeSocket.on("presence:sync", ({ onlineUserIds }) => {
      handlers.onPresenceSync?.(onlineUserIds || [])
    })
    activeSocket.on("message:new", ({ message }) => {
      handlers.onMessageNew?.(message)
    })
    activeSocket.on("message:updated", ({ message }) => {
      handlers.onMessageUpdated?.(message)
    })
    activeSocket.on("conversation:updated", ({ conversation }) => {
      handlers.onConversationUpdated?.(conversation)
    })
    activeSocket.on("conversation:read", (payload) => {
      handlers.onConversationRead?.(payload)
    })
    activeSocket.on("typing:update", (payload) => {
      handlers.onTypingUpdate?.(payload)
    })
    activeSocket.on("profile:updated", ({ profile: updated }) => {
      handlers.onProfileUpdated?.(updated)
    })
    activeSocket.on("directory:updated", ({ profile: joined }) => {
      handlers.onDirectoryUpdated?.(joined)
    })
  },

  sendTyping(conversationId, isTyping) {
    if (!conversationId || !activeProfile) return
    if (activeMode === "supabase" && activeSupabaseTypingChannel) {
      activeSupabaseTypingChannel.send({
        type: "broadcast",
        event: "typing",
        payload: {
          conversationId,
          userId: activeProfile.id,
          username: activeProfile.username,
          isTyping,
        },
      })
      return
    }
    if (activeSocket?.connected) {
      activeSocket.emit(isTyping ? "typing:start" : "typing:stop", { conversationId })
    }
  },

  disconnectRealtime() {
    if (activeSocket) {
      activeSocket.disconnect()
      activeSocket = null
    }
    const presenceToUntrack = activeSupabasePresenceChannel
    const channelsToRemove = [...activeSupabaseChannels]
    activeSupabasePresenceChannel = null
    activeSupabaseTypingChannel = null
    activeSupabaseChannels = []

    if (presenceToUntrack) {
      presenceToUntrack.untrack().catch(() => {})
    }
    if (channelsToRemove.length > 0) {
      const profileId = activeProfile?.id
      getSupabaseClient().then((supabase) => {
        if (!supabase) return
        if (profileId) {
          supabase
            .from("profiles")
            .update({ last_seen_at: new Date().toISOString() })
            .eq("id", profileId)
            .then(() => {})
        }
        for (const ch of channelsToRemove) {
          supabase.removeChannel(ch)
        }
      })
    }
  },
}
