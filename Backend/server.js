import http from "http"
import fs from "fs"
import path from "path"
import crypto from "crypto"
import { fileURLToPath } from "url"
import express from "express"
import dotenv from "dotenv"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { Server as SocketIOServer } from "socket.io"

dotenv.config()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const frontendDistPath = path.resolve(__dirname, "../Frontend/dist")
const uploadDir = path.resolve(__dirname, ".uploads")
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 // 5 MB max per file
const MAX_TOTAL_UPLOAD_BYTES = 100 * 1024 * 1024 // 100 MB bounded disk cache
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SAFE_INLINE_MEDIA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
])

fs.mkdirSync(uploadDir, { recursive: true })
const uploadedFiles = new Map() // id -> { id, name, mime, size, createdAt }
let totalUploadBytes = 0

function sanitizeDownloadFilename(raw) {
  const decoded = String(raw || "attachment")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/[\r\n\t\x00-\x1f]/g, "")
    .trim()
    .slice(0, 120)
  return decoded || "attachment"
}

function evictOldUploadsIfNeeded(incomingSize) {
  while (
    (uploadedFiles.size >= 60 || totalUploadBytes + incomingSize > MAX_TOTAL_UPLOAD_BYTES) &&
    uploadedFiles.size > 0
  ) {
    const oldestKey = uploadedFiles.keys().next().value
    const oldest = uploadedFiles.get(oldestKey)
    uploadedFiles.delete(oldestKey)
    if (oldest) {
      totalUploadBytes = Math.max(0, totalUploadBytes - oldest.size)
      const targetPath = path.resolve(uploadDir, oldest.id)
      if (targetPath.startsWith(uploadDir + path.sep)) {
        fs.unlink(targetPath, () => {})
      }
    }
  }
}

const PORT = Number(process.env.PORT) || 3000
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex")

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim()
const SUPABASE_ANON_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ""
).trim()

const USERNAME_REGEX = /^[a-z0-9._]{3,24}$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AVATAR_TONES = new Set(["ink", "blue", "slate", "stone", "zinc", "indigo"])

function sanitizeAvatarUrl(raw) {
  if (!raw || typeof raw !== "string") return ""
  const trimmed = raw.trim()
  if (!trimmed) return ""
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500)
    }
    return ""
  } catch {
    return ""
  }
}

function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
}

function isValidUsername(username) {
  return USERNAME_REGEX.test(username)
}

function toPublicProfile(user) {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    bio: user.bio,
    avatar_url: user.avatar_url,
    avatar_tone: user.avatar_tone,
    status_note: user.status_note,
    status_note_updated_at: user.status_note_updated_at,
    last_seen_at: user.last_seen_at,
    created_at: user.created_at,
  }
}

// Server-authoritative in-memory store used seamlessly when Supabase Secrets are not yet set.
// Once SUPABASE_URL & SUPABASE_ANON_KEY are configured, the client connects directly to Supabase.
const store = {
  users: new Map(), // id -> user record (with passwordHash)
  usersByUsername: new Map(), // username -> id
  usersByEmail: new Map(), // email -> id
  conversations: new Map(), // id -> { id, is_group, title, created_by, last_message_at, created_at }
  participants: new Map(), // conversation_id -> Map<user_id, { conversation_id, user_id, last_read_at, is_muted, is_pinned, joined_at }>
  messages: new Map(), // id -> { id, conversation_id, sender_id, body, message_type, reply_to_id, deleted_at, created_at }
  conversationMessages: new Map(), // conversation_id -> string[] (ordered message ids)
  reactions: new Map(), // message_id -> Map<user_id, { id, message_id, user_id, emoji, created_at }>
}

const onlineSockets = new Map() // userId -> Set<socketId>

function getOnlineUserIds() {
  return Array.from(onlineSockets.keys())
}

function getConversationParticipantIds(conversationId) {
  const partMap = store.participants.get(conversationId)
  return partMap ? Array.from(partMap.keys()) : []
}

function isMember(conversationId, userId) {
  const partMap = store.participants.get(conversationId)
  return Boolean(partMap && partMap.has(userId))
}

function formatMessage(msg) {
  const sender = store.users.get(msg.sender_id)
  const reactionMap = store.reactions.get(msg.id)
  const reactions = reactionMap ? Array.from(reactionMap.values()) : []
  let reply_to = null
  if (msg.reply_to_id) {
    const parent = store.messages.get(msg.reply_to_id)
    if (parent) {
      const parentSender = store.users.get(parent.sender_id)
      reply_to = {
        id: parent.id,
        sender_id: parent.sender_id,
        sender_username: parentSender?.username || "unknown",
        sender_full_name: parentSender?.full_name || "Unknown",
        body: parent.deleted_at ? "" : parent.body,
        message_type: parent.message_type,
        deleted_at: parent.deleted_at,
      }
    }
  }
  return {
    id: msg.id,
    conversation_id: msg.conversation_id,
    sender_id: msg.sender_id,
    sender: sender ? toPublicProfile(sender) : null,
    body: msg.deleted_at ? "" : msg.body,
    message_type: msg.message_type,
    reply_to_id: msg.reply_to_id,
    reply_to,
    deleted_at: msg.deleted_at,
    created_at: msg.created_at,
    reactions,
  }
}

function formatConversationForUser(conversationId, viewerId) {
  const conv = store.conversations.get(conversationId)
  if (!conv) return null
  const partMap = store.participants.get(conversationId)
  if (!partMap || !partMap.has(viewerId)) return null

  const myPart = partMap.get(viewerId)
  const participants = Array.from(partMap.values())
    .map((p) => {
      const u = store.users.get(p.user_id)
      return u
        ? {
            ...p,
            profile: toPublicProfile(u),
          }
        : null
    })
    .filter(Boolean)

  const msgIds = store.conversationMessages.get(conversationId) || []
  const lastMsgObj = msgIds.length > 0 ? store.messages.get(msgIds[msgIds.length - 1]) : null

  const lastReadTime = new Date(myPart.last_read_at).getTime()
  let unread_count = 0
  for (let i = msgIds.length - 1; i >= 0; i -= 1) {
    const m = store.messages.get(msgIds[i])
    if (!m) continue
    if (new Date(m.created_at).getTime() <= lastReadTime) break
    if (m.sender_id !== viewerId && !m.deleted_at) {
      unread_count += 1
    }
  }

  return {
    id: conv.id,
    is_group: conv.is_group,
    title: conv.title,
    created_by: conv.created_by,
    last_message_at: conv.last_message_at,
    created_at: conv.created_at,
    is_muted: myPart.is_muted,
    is_pinned: myPart.is_pinned,
    last_read_at: myPart.last_read_at,
    unread_count,
    participants,
    last_message: lastMsgObj ? formatMessage(lastMsgObj) : null,
  }
}

const app = express()
const httpServer = http.createServer(app)
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: false,
  },
})

app.use(express.json({ limit: "256kb" }))

// Runtime Supabase configuration discovery (never exposes service role key)
app.get("/api/config", (_req, res) => {
  res.json({
    supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),
    supabaseUrl: SUPABASE_URL || null,
    supabaseAnonKey: SUPABASE_ANON_KEY || null,
  })
})

async function requireUploadAuth(req, res, next) {
  const header = req.headers.authorization || ""
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Sign in to upload files." })
  }
  const token = header.slice(7).trim()
  if (!token) {
    return res.status(401).json({ error: "Sign in to upload files." })
  }

  // 1. Check local session token first
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const user = store.users.get(payload.sub)
    if (user) {
      req.uploadUserId = user.id
      return next()
    }
  } catch {
    // Not a local JWT; verify against Supabase Auth if configured
  }

  // 2. Verify Supabase user access token server-side
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      const verifyUrl = `${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/user`
      const upstream = await fetch(verifyUrl, {
        signal: controller.signal,
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      })
      if (upstream.ok) {
        const userJson = await upstream.json().catch(() => null)
        if (userJson?.id) {
          req.uploadUserId = userJson.id
          return next()
        }
      }
    } catch {
      // Upstream verification failed
    } finally {
      clearTimeout(timer)
    }
  }

  return res.status(401).json({ error: "Invalid or expired session token." })
}

// Authenticated any-format file upload (5 MB max) used as seamless fallback when Supabase Storage bucket isn't provisioned yet
app.post(
  "/api/uploads",
  requireUploadAuth,
  express.raw({ type: "*/*", limit: MAX_UPLOAD_BYTES }),
  (req, res) => {
    const buf = req.body
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      return res.status(400).json({ error: "Select a non-empty file to upload." })
    }
    if (buf.length > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: "File exceeds the 5 MB upload limit." })
    }

    let rawName = String(req.headers["x-file-name"] || "attachment")
    try {
      rawName = decodeURIComponent(rawName)
    } catch {
      // Keep raw string if malformed URI component
    }
    const name = sanitizeDownloadFilename(rawName)
    const rawMime = String(req.headers["x-file-type"] || "application/octet-stream")
      .split(";")[0]
      .trim()
      .toLowerCase()
      .slice(0, 120)
    const mime = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(rawMime)
      ? rawMime
      : "application/octet-stream"

    const id = crypto.randomUUID()
    const targetPath = path.resolve(uploadDir, id)
    if (!targetPath.startsWith(uploadDir + path.sep)) {
      return res.status(400).json({ error: "Invalid upload path." })
    }

    evictOldUploadsIfNeeded(buf.length)
    try {
      fs.writeFileSync(targetPath, buf)
    } catch {
      return res.status(500).json({ error: "Could not store uploaded file." })
    }

    uploadedFiles.set(id, {
      id,
      name,
      mime,
      size: buf.length,
      createdAt: Date.now(),
    })
    totalUploadBytes += buf.length

    return res.status(201).json({
      id,
      url: `/api/uploads/${id}`,
      name,
      mime,
      size: buf.length,
      storage: "server",
    })
  }
)

app.get("/api/uploads/:id", (req, res) => {
  const id = String(req.params.id || "")
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ error: "Invalid file ID." })
  }
  const meta = uploadedFiles.get(id)
  const targetPath = path.resolve(uploadDir, id)
  if (!meta || !targetPath.startsWith(uploadDir + path.sep) || !fs.existsSync(targetPath)) {
    return res.status(404).json({ error: "File not found." })
  }

  const safeInline = SAFE_INLINE_MEDIA_MIMES.has(meta.mime)
  const safeName = meta.name.replace(/"/g, "'")
  res.setHeader("Access-Control-Allow-Origin", "*")
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin")
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.setHeader("Content-Security-Policy", "sandbox")
  res.setHeader("Cache-Control", "private, max-age=86400")
  res.setHeader("Content-Type", safeInline ? meta.mime : "application/octet-stream")
  res.setHeader(
    "Content-Disposition",
    `${safeInline ? "inline" : "attachment"}; filename="${safeName}"`
  )
  return res.sendFile(targetPath)
})

// Friendly JSON error when raw payload exceeds 5 MB
app.use((err, _req, res, next) => {
  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({ error: "File exceeds the 5 MB upload limit." })
  }
  return next(err)
})

function requireAuth(req, res, next) {
  const header = req.headers.authorization || ""
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" })
  }
  const token = header.slice(7).trim()
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const user = store.users.get(payload.sub)
    if (!user) {
      return res.status(401).json({ error: "Session expired. Please sign in again." })
    }
    req.user = user
    next()
  } catch {
    return res.status(401).json({ error: "Invalid or expired session token" })
  }
}

function emitToParticipants(conversationId, event, payload) {
  const participantIds = getConversationParticipantIds(conversationId)
  for (const uid of participantIds) {
    io.to(`user:${uid}`).emit(event, payload)
  }
}

// Auth routes
app.get("/api/auth/check-username", (req, res) => {
  const username = normalizeUsername(req.query.username)
  if (!isValidUsername(username)) {
    return res.json({
      available: false,
      reason: "Use 3–24 lowercase letters, numbers, dots, or underscores.",
    })
  }
  const taken = store.usersByUsername.has(username)
  return res.json({
    available: !taken,
    reason: taken ? "That username is already taken." : null,
  })
})

app.post("/api/auth/signup", async (req, res) => {
  try {
    const fullName = String(req.body?.full_name || "").trim()
    const username = normalizeUsername(req.body?.username)
    const email = String(req.body?.email || "").trim().toLowerCase()
    const password = String(req.body?.password || "")
    const bio = String(req.body?.bio || "").trim().slice(0, 160)
    const requestedTone = String(req.body?.avatar_tone || "ink")
    const avatar_tone = AVATAR_TONES.has(requestedTone) ? requestedTone : "ink"

    if (fullName.length < 1 || fullName.length > 60) {
      return res.status(400).json({ error: "Enter a display name (1–60 characters)." })
    }
    if (!isValidUsername(username)) {
      return res
        .status(400)
        .json({ error: "Username must be 3–24 lowercase letters, numbers, dots, or underscores." })
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." })
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: "Password must be at least 6 characters." })
    }
    if (store.usersByUsername.has(username)) {
      return res.status(409).json({ error: "That @username is already taken." })
    }
    if (store.usersByEmail.has(email)) {
      return res.status(409).json({ error: "An account with this email already exists." })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const now = new Date().toISOString()
    const user = {
      id: crypto.randomUUID(),
      username,
      email,
      full_name: fullName,
      bio,
      avatar_url: "",
      avatar_tone,
      status_note: "",
      status_note_updated_at: null,
      last_seen_at: now,
      created_at: now,
      passwordHash,
    }

    store.users.set(user.id, user)
    store.usersByUsername.set(username, user.id)
    store.usersByEmail.set(email, user.id)

    const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "7d" })
    io.emit("directory:updated", { profile: toPublicProfile(user) })

    return res.status(201).json({
      token,
      profile: toPublicProfile(user),
    })
  } catch (err) {
    console.error("Signup error:", err)
    return res.status(500).json({ error: "Unable to create account right now." })
  }
})

app.post("/api/auth/login", async (req, res) => {
  try {
    const rawIdentifier = String(req.body?.identifier || "").trim()
    const password = String(req.body?.password || "")

    if (!rawIdentifier || !password) {
      return res.status(400).json({ error: "Enter your username or email and password." })
    }

    let userId = null
    if (rawIdentifier.includes("@") && !rawIdentifier.startsWith("@")) {
      userId = store.usersByEmail.get(rawIdentifier.toLowerCase()) || null
    } else {
      userId = store.usersByUsername.get(normalizeUsername(rawIdentifier)) || null
    }

    const user = userId ? store.users.get(userId) : null
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false
    if (!user || !valid) {
      return res.status(401).json({ error: "Invalid username/email or password." })
    }

    user.last_seen_at = new Date().toISOString()
    const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "7d" })
    return res.json({
      token,
      profile: toPublicProfile(user),
    })
  } catch (err) {
    console.error("Login error:", err)
    return res.status(500).json({ error: "Unable to sign in right now." })
  }
})

app.get("/api/auth/me", requireAuth, (req, res) => {
  return res.json({ profile: toPublicProfile(req.user) })
})

app.patch("/api/profile", requireAuth, (req, res) => {
  const user = req.user
  const updates = req.body || {}

  if (typeof updates.username === "string") {
    const nextUsername = normalizeUsername(updates.username)
    if (!isValidUsername(nextUsername)) {
      return res
        .status(400)
        .json({ error: "Username must be 3–24 lowercase letters, numbers, dots, or underscores." })
    }
    const existingOwner = store.usersByUsername.get(nextUsername)
    if (existingOwner && existingOwner !== user.id) {
      return res.status(409).json({ error: "That @username is already taken." })
    }
    if (nextUsername !== user.username) {
      store.usersByUsername.delete(user.username)
      user.username = nextUsername
      store.usersByUsername.set(nextUsername, user.id)
    }
  }

  if (typeof updates.full_name === "string") {
    const nextName = updates.full_name.trim()
    if (nextName.length < 1 || nextName.length > 60) {
      return res.status(400).json({ error: "Display name must be 1–60 characters." })
    }
    user.full_name = nextName
  }

  if (typeof updates.bio === "string") {
    user.bio = updates.bio.trim().slice(0, 160)
  }

  if (typeof updates.avatar_url === "string") {
    user.avatar_url = sanitizeAvatarUrl(updates.avatar_url)
  }

  if (typeof updates.avatar_tone === "string" && AVATAR_TONES.has(updates.avatar_tone)) {
    user.avatar_tone = updates.avatar_tone
  }

  if (typeof updates.status_note === "string") {
    const cleanNote = updates.status_note.trim().slice(0, 60)
    user.status_note = cleanNote
    user.status_note_updated_at = cleanNote ? new Date().toISOString() : null
  }

  const profile = toPublicProfile(user)
  io.emit("profile:updated", { profile })
  return res.json({ profile })
})

app.get("/api/users", requireAuth, (req, res) => {
  const q = String(req.query.q || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()

  const profiles = []
  for (const user of store.users.values()) {
    if (user.id === req.user.id) continue
    if (
      !q ||
      user.username.includes(q) ||
      user.full_name.toLowerCase().includes(q)
    ) {
      profiles.push(toPublicProfile(user))
    }
  }
  profiles.sort((a, b) => a.username.localeCompare(b.username))
  return res.json({ users: profiles.slice(0, 50) })
})

app.get("/api/conversations", requireAuth, (req, res) => {
  const list = []
  for (const convId of store.conversations.keys()) {
    if (isMember(convId, req.user.id)) {
      const formatted = formatConversationForUser(convId, req.user.id)
      if (formatted) list.push(formatted)
    }
  }
  list.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1
    return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
  })
  return res.json({ conversations: list })
})

app.post("/api/conversations/dm", requireAuth, (req, res) => {
  const otherUserId = String(req.body?.otherUserId || "").trim()
  if (!otherUserId || otherUserId === req.user.id || !store.users.has(otherUserId)) {
    return res.status(400).json({ error: "Select a valid user to message." })
  }

  for (const [convId, conv] of store.conversations.entries()) {
    if (conv.is_group) continue
    const partMap = store.participants.get(convId)
    if (partMap && partMap.size === 2 && partMap.has(req.user.id) && partMap.has(otherUserId)) {
      return res.json({ conversation: formatConversationForUser(convId, req.user.id) })
    }
  }

  const now = new Date().toISOString()
  const convId = crypto.randomUUID()
  store.conversations.set(convId, {
    id: convId,
    is_group: false,
    title: null,
    created_by: req.user.id,
    last_message_at: now,
    created_at: now,
  })

  const partMap = new Map()
  for (const uid of [req.user.id, otherUserId]) {
    partMap.set(uid, {
      conversation_id: convId,
      user_id: uid,
      last_read_at: now,
      is_muted: false,
      is_pinned: false,
      joined_at: now,
    })
  }
  store.participants.set(convId, partMap)
  store.conversationMessages.set(convId, [])

  for (const uid of [req.user.id, otherUserId]) {
    io.to(`user:${uid}`).emit("conversation:updated", {
      conversation: formatConversationForUser(convId, uid),
    })
  }

  return res.status(201).json({ conversation: formatConversationForUser(convId, req.user.id) })
})

app.post("/api/conversations/group", requireAuth, (req, res) => {
  const title = String(req.body?.title || "").trim().slice(0, 60)
  const rawIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : []
  const uniqueMembers = new Set([req.user.id])

  for (const id of rawIds) {
    if (typeof id === "string" && store.users.has(id)) {
      uniqueMembers.add(id)
    }
  }

  if (uniqueMembers.size < 3) {
    return res.status(400).json({ error: "Select at least two people to start a group chat." })
  }

  const now = new Date().toISOString()
  const convId = crypto.randomUUID()
  store.conversations.set(convId, {
    id: convId,
    is_group: true,
    title: title || null,
    created_by: req.user.id,
    last_message_at: now,
    created_at: now,
  })

  const partMap = new Map()
  for (const uid of uniqueMembers) {
    partMap.set(uid, {
      conversation_id: convId,
      user_id: uid,
      last_read_at: now,
      is_muted: false,
      is_pinned: false,
      joined_at: now,
    })
  }
  store.participants.set(convId, partMap)
  store.conversationMessages.set(convId, [])

  for (const uid of uniqueMembers) {
    io.to(`user:${uid}`).emit("conversation:updated", {
      conversation: formatConversationForUser(convId, uid),
    })
  }

  return res.status(201).json({ conversation: formatConversationForUser(convId, req.user.id) })
})

app.patch("/api/conversations/:id", requireAuth, (req, res) => {
  const convId = req.params.id
  if (!isMember(convId, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }

  const conv = store.conversations.get(convId)
  const partMap = store.participants.get(convId)
  const myPart = partMap.get(req.user.id)
  const updates = req.body || {}

  if (typeof updates.is_muted === "boolean") {
    myPart.is_muted = updates.is_muted
  }
  if (typeof updates.is_pinned === "boolean") {
    myPart.is_pinned = updates.is_pinned
  }
  if (typeof updates.title === "string" && conv.is_group) {
    conv.title = updates.title.trim().slice(0, 60) || null
    for (const uid of partMap.keys()) {
      io.to(`user:${uid}`).emit("conversation:updated", {
        conversation: formatConversationForUser(convId, uid),
      })
    }
  }

  return res.json({ conversation: formatConversationForUser(convId, req.user.id) })
})

app.post("/api/conversations/:id/read", requireAuth, (req, res) => {
  const convId = req.params.id
  if (!isMember(convId, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }
  const partMap = store.participants.get(convId)
  const myPart = partMap.get(req.user.id)
  const readAt = new Date().toISOString()
  myPart.last_read_at = readAt

  emitToParticipants(convId, "conversation:read", {
    conversation_id: convId,
    user_id: req.user.id,
    last_read_at: readAt,
  })
  return res.json({ last_read_at: readAt })
})

app.post("/api/conversations/:id/leave", requireAuth, (req, res) => {
  const convId = req.params.id
  if (!isMember(convId, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }
  const partMap = store.participants.get(convId)
  partMap.delete(req.user.id)
  for (const uid of partMap.keys()) {
    io.to(`user:${uid}`).emit("conversation:updated", {
      conversation: formatConversationForUser(convId, uid),
    })
  }
  return res.json({ left: true })
})

app.get("/api/conversations/:id/messages", requireAuth, (req, res) => {
  const convId = req.params.id
  if (!isMember(convId, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }
  const msgIds = store.conversationMessages.get(convId) || []
  const messages = msgIds
    .map((id) => store.messages.get(id))
    .filter(Boolean)
    .map(formatMessage)

  return res.json({ messages })
})

app.post("/api/conversations/:id/messages", requireAuth, (req, res) => {
  const convId = req.params.id
  if (!isMember(convId, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }

  const messageType = req.body?.message_type === "heart" ? "heart" : "text"
  const rawBody = typeof req.body?.body === "string" ? req.body.body.trim() : ""
  const body = messageType === "heart" ? "❤️" : rawBody.slice(0, 2000)

  if (messageType === "text" && !body) {
    return res.status(400).json({ error: "Message cannot be empty." })
  }

  let reply_to_id = null
  if (typeof req.body?.reply_to_id === "string" && req.body.reply_to_id) {
    const target = store.messages.get(req.body.reply_to_id)
    if (target && target.conversation_id === convId) {
      reply_to_id = target.id
    }
  }

  const now = new Date().toISOString()
  const msg = {
    id: crypto.randomUUID(),
    conversation_id: convId,
    sender_id: req.user.id,
    body,
    message_type: messageType,
    reply_to_id,
    deleted_at: null,
    created_at: now,
  }

  store.messages.set(msg.id, msg)
  const list = store.conversationMessages.get(convId) || []
  list.push(msg.id)
  store.conversationMessages.set(convId, list)

  const conv = store.conversations.get(convId)
  conv.last_message_at = now
  const myPart = store.participants.get(convId)?.get(req.user.id)
  if (myPart) myPart.last_read_at = now

  const formatted = formatMessage(msg)
  emitToParticipants(convId, "message:new", { message: formatted })
  for (const uid of getConversationParticipantIds(convId)) {
    io.to(`user:${uid}`).emit("conversation:updated", {
      conversation: formatConversationForUser(convId, uid),
    })
  }

  return res.status(201).json({ message: formatted })
})

app.delete("/api/messages/:id", requireAuth, (req, res) => {
  const msg = store.messages.get(req.params.id)
  if (!msg) {
    return res.status(404).json({ error: "Message not found." })
  }
  if (msg.sender_id !== req.user.id) {
    return res.status(403).json({ error: "You can only unsend your own messages." })
  }
  msg.deleted_at = new Date().toISOString()
  msg.body = ""
  store.reactions.delete(msg.id)

  const formatted = formatMessage(msg)
  emitToParticipants(msg.conversation_id, "message:updated", { message: formatted })
  for (const uid of getConversationParticipantIds(msg.conversation_id)) {
    io.to(`user:${uid}`).emit("conversation:updated", {
      conversation: formatConversationForUser(msg.conversation_id, uid),
    })
  }
  return res.json({ message: formatted })
})

app.post("/api/messages/:id/reactions", requireAuth, (req, res) => {
  const msg = store.messages.get(req.params.id)
  if (!msg || msg.deleted_at) {
    return res.status(404).json({ error: "Message not found." })
  }
  if (!isMember(msg.conversation_id, req.user.id)) {
    return res.status(403).json({ error: "Access denied to this conversation." })
  }

  const emoji = String(req.body?.emoji || "").trim()
  if (!emoji || emoji.length > 8) {
    return res.status(400).json({ error: "Invalid reaction." })
  }

  let map = store.reactions.get(msg.id)
  if (!map) {
    map = new Map()
    store.reactions.set(msg.id, map)
  }

  const existing = map.get(req.user.id)
  if (existing && existing.emoji === emoji) {
    map.delete(req.user.id)
  } else {
    map.set(req.user.id, {
      id: existing?.id || crypto.randomUUID(),
      message_id: msg.id,
      user_id: req.user.id,
      emoji,
      created_at: new Date().toISOString(),
    })
  }

  const formatted = formatMessage(msg)
  emitToParticipants(msg.conversation_id, "message:updated", { message: formatted })
  return res.json({ message: formatted })
})

// Authenticated Socket.IO real-time layer
io.use((socket, next) => {
  const token = socket.handshake.auth?.token
  if (!token) return next(new Error("Unauthorized"))
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const user = store.users.get(payload.sub)
    if (!user) return next(new Error("Unauthorized"))
    socket.userId = user.id
    next()
  } catch {
    next(new Error("Unauthorized"))
  }
})

io.on("connection", (socket) => {
  const userId = socket.userId
  socket.join(`user:${userId}`)

  if (!onlineSockets.has(userId)) {
    onlineSockets.set(userId, new Set())
  }
  onlineSockets.get(userId).add(socket.id)

  io.emit("presence:sync", { onlineUserIds: getOnlineUserIds() })

  socket.on("typing:start", ({ conversationId }) => {
    if (!conversationId || !isMember(conversationId, userId)) return
    const user = store.users.get(userId)
    for (const uid of getConversationParticipantIds(conversationId)) {
      if (uid !== userId) {
        io.to(`user:${uid}`).emit("typing:update", {
          conversationId,
          userId,
          username: user?.username || "",
          isTyping: true,
        })
      }
    }
  })

  socket.on("typing:stop", ({ conversationId }) => {
    if (!conversationId || !isMember(conversationId, userId)) return
    const user = store.users.get(userId)
    for (const uid of getConversationParticipantIds(conversationId)) {
      if (uid !== userId) {
        io.to(`user:${uid}`).emit("typing:update", {
          conversationId,
          userId,
          username: user?.username || "",
          isTyping: false,
        })
      }
    }
  })

  socket.on("disconnect", () => {
    const set = onlineSockets.get(userId)
    if (set) {
      set.delete(socket.id)
      if (set.size === 0) {
        onlineSockets.delete(userId)
        const user = store.users.get(userId)
        if (user) {
          user.last_seen_at = new Date().toISOString()
        }
      }
    }
    io.emit("presence:sync", { onlineUserIds: getOnlineUserIds() })
  })
})

// OAuth popup callback handler (iframe-safe postMessage back to opener)
app.get(["/auth/callback", "/auth/callback/"], (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8")
  res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Signing in — Relay</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #070707;
        color: #f5f5f5;
      }
      .card {
        padding: 20px 24px;
        border-radius: 14px;
        border: 1px solid #292a2e;
        background: #111214;
        font-size: 14px;
        color: #a1a1aa;
      }
    </style>
  </head>
  <body>
    <div class="card" id="status">Completing sign-in…</div>
    <script>
      (function () {
        var searchParams = new URLSearchParams(window.location.search || "");
        var hashParams = new URLSearchParams((window.location.hash || "").replace(/^#/, ""));
        var payload = {
          type: "RELAY_OAUTH_CALLBACK",
          code: searchParams.get("code") || "",
          access_token: hashParams.get("access_token") || "",
          refresh_token: hashParams.get("refresh_token") || "",
          error: searchParams.get("error") || hashParams.get("error") || "",
          error_description:
            searchParams.get("error_description") || hashParams.get("error_description") || ""
        };
        var delivered = false;
        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(payload, window.location.origin);
            delivered = true;
          } catch (e) {}
        }
        try {
          if (typeof BroadcastChannel !== "undefined") {
            var bc = new BroadcastChannel("relay_oauth_channel");
            bc.postMessage(payload);
            bc.close();
          }
        } catch (e) {}
        try {
          window.localStorage.setItem(
            "relay_oauth_callback",
            JSON.stringify({ payload: payload, ts: Date.now() })
          );
        } catch (e) {}
        if (delivered || window.name === "relay_google_oauth") {
          document.getElementById("status").textContent = "Signed in. Closing window…";
          setTimeout(function () { window.close(); }, 250);
          setTimeout(function () {
            if (!window.closed) {
              document.getElementById("status").textContent = "Signed in. You can close this window.";
            }
          }, 900);
        } else {
          window.location.replace("/" + window.location.search + window.location.hash);
        }
      })();
    </script>
  </body>
</html>`)
})

app.use(express.static(frontendDistPath))

app.get(["/404", "/404.html"], (_req, res) => {
  const notFoundPath = path.join(frontendDistPath, "404.html")
  if (fs.existsSync(notFoundPath)) {
    return res.status(404).sendFile(notFoundPath)
  }
  return res.status(404).send("Page not found")
})

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) {
    return next()
  }
  res.sendFile(path.join(frontendDistPath, "index.html"))
})

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint not found" })
})

app.use((err, req, res, _next) => {
  console.error("Unhandled server error:", err)
  if (req.path.startsWith("/api")) {
    return res.status(500).json({ error: "Unexpected server error. Please try again." })
  }
  const notFoundPath = path.join(frontendDistPath, "404.html")
  if (fs.existsSync(notFoundPath)) {
    return res.status(500).sendFile(notFoundPath)
  }
  return res.status(500).send("Something went wrong.")
})

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Relay server running on http://0.0.0.0:${PORT}`)
})