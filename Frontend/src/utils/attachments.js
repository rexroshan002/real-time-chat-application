export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024 // 5 MB per file (safe for Supabase Free 1 GB storage / 5 GB egress)
export const MAX_ATTACHMENT_LABEL = "5 MB"
export const ATTACHMENT_PREFIX = "::relay_file::"

const SAFE_INLINE_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
])

const SAFE_INLINE_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/ogg"])

const SAFE_INLINE_AUDIO_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
])

const EXT_TO_MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  pdf: "application/pdf",
  zip: "application/zip",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
  md: "text/markdown",
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

function parseReadableSizeToBytes(sizeLabel = "") {
  const match = String(sizeLabel || "")
    .trim()
    .match(/^([\d.]+)\s*(B|KB|MB|GB)$/i)
  if (!match) return 0
  const val = parseFloat(match[1])
  const unit = match[2].toUpperCase()
  if (Number.isNaN(val)) return 0
  if (unit === "B") return Math.round(val)
  if (unit === "KB") return Math.round(val * 1024)
  if (unit === "MB") return Math.round(val * 1024 * 1024)
  if (unit === "GB") return Math.round(val * 1024 * 1024 * 1024)
  return 0
}

export function isSafeAttachmentUrl(raw) {
  if (!raw || typeof raw !== "string") return false
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (/^\/api\/uploads\/[0-9a-f-]{36}$/i.test(trimmed)) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export function getFileExtension(name = "") {
  const base = String(name || "").trim()
  const idx = base.lastIndexOf(".")
  if (idx <= 0 || idx === base.length - 1) return "FILE"
  return base.slice(idx + 1, idx + 8).toUpperCase().replace(/[^A-Z0-9]/g, "") || "FILE"
}

export function inferMimeFromName(name = "") {
  const ext = getFileExtension(name).toLowerCase()
  return EXT_TO_MIME[ext] || "application/octet-stream"
}

export function getAttachmentKind(mime = "", name = "") {
  const clean = String(mime || "").toLowerCase().split(";")[0].trim()
  const effective =
    clean && clean !== "application/octet-stream" ? clean : inferMimeFromName(name)
  if (SAFE_INLINE_IMAGE_TYPES.has(effective)) return "image"
  if (SAFE_INLINE_VIDEO_TYPES.has(effective)) return "video"
  if (SAFE_INLINE_AUDIO_TYPES.has(effective)) return "audio"
  return "file"
}

export function isRelativeLegacyUploadUrl(url = "") {
  return typeof url === "string" && /^\/api\/uploads\/[0-9a-f-]{36}$/i.test(url.trim())
}

export function getAttachmentDownloadUrl(attachment) {
  if (!attachment?.url) return ""
  try {
    const parsed = new URL(attachment.url, window.location.origin)
    if (parsed.pathname.includes("/storage/v1/object/")) {
      parsed.searchParams.set("download", attachment.name || "attachment")
      return parsed.toString()
    }
    return attachment.url
  } catch {
    return attachment.url
  }
}

// Clean human-readable Markdown link format so messages stay readable everywhere
// and never look like raw JSON even on older clients or exported text.
export function encodeAttachmentBody({ name, size, url, caption = "" }) {
  const safeName = String(name || "attachment")
    .replace(/[\r\n\t[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 110)
  const sizeText = formatBytes(size)
  const cleanUrl = String(url || "").trim()
  const header = `[${safeName || "attachment"} · ${sizeText}](${cleanUrl})`
  const cleanCaption = String(caption || "").trim()
  if (!cleanCaption) return header.slice(0, 1950)
  const remaining = Math.max(0, 1950 - header.length - 1)
  return `${header}\n${cleanCaption.slice(0, remaining)}`
}

const CLEAN_ATTACHMENT_REGEX = /^\[([^\]\n]{1,140})\s+·\s+([\d.]+\s*(?:B|KB|MB|GB))\]\(([^)\s]+)\)(?:\n([\s\S]*))?$/i

export function parseMessageAttachment(body) {
  if (typeof body !== "string" || !body.trim()) return null

  // 1. New clean human-readable Markdown attachment format
  const mdMatch = body.match(CLEAN_ATTACHMENT_REGEX)
  if (mdMatch) {
    const [, rawName, sizeLabel, rawUrl, rawCaption] = mdMatch
    if (!isSafeAttachmentUrl(rawUrl)) return null
    const name = rawName.trim().slice(0, 120) || "attachment"
    const size = parseReadableSizeToBytes(sizeLabel)
    const mime = inferMimeFromName(name)
    return {
      name,
      mime,
      size,
      url: rawUrl.trim(),
      caption: typeof rawCaption === "string" ? rawCaption.trim() : "",
      kind: getAttachmentKind(mime, name),
      ext: getFileExtension(name),
    }
  }

  // 2. Backwards-compatible parser for legacy ::relay_file::{...} messages already in DB
  if (body.startsWith(ATTACHMENT_PREFIX)) {
    try {
      const parsed = JSON.parse(body.slice(ATTACHMENT_PREFIX.length))
      if (!parsed || typeof parsed !== "object" || !isSafeAttachmentUrl(parsed.url)) {
        return null
      }
      const name = String(parsed.name || "attachment").slice(0, 120)
      const mime = String(parsed.mime || inferMimeFromName(name)).slice(0, 120)
      const size = Math.max(0, Number(parsed.size) || 0)
      const caption = typeof parsed.caption === "string" ? parsed.caption.trim() : ""
      return {
        name,
        mime,
        size,
        url: parsed.url,
        caption,
        kind: getAttachmentKind(mime, name),
        ext: getFileExtension(name),
      }
    } catch {
      return null
    }
  }

  return null
}

// Shared shopping checklist message format (clean plain text readable in Relay & WhatsApp)
export function parseSharedChecklist(body) {
  if (typeof body !== "string") return null
  const lines = body.trim().split("\n").map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return null
  const headerMatch = lines[0].match(/^(?:🛒\s*)?Shopping List:\s*(.+?)(?:\s*\((\d+)\/(\d+)\s*bought\))?$/i)
  if (!headerMatch) return null

  const items = []
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]
    const itemMatch = line.match(/^([☑☐✓○])\s+(.+?)(?:\s+×(\d+))?(?:\s+·\s+(.+))?$/)
    if (!itemMatch) continue
    const [, mark, rawTitle, rawQty, rawNote] = itemMatch
    items.push({
      id: `imp_${i}_${rawTitle.slice(0, 12)}`,
      title: rawTitle.trim(),
      checked: mark === "☑" || mark === "✓",
      qty: rawQty ? Math.max(1, parseInt(rawQty, 10) || 1) : 1,
      category: rawNote ? rawNote.trim() : "General",
    })
  }
  if (items.length === 0) return null
  return {
    title: headerMatch[1].trim(),
    items,
  }
}

export function getMessagePreviewText(msg) {
  if (!msg) return ""
  if (msg.deleted_at) return "Unsent a message"
  if (msg.message_type === "heart") return "Sent a heart"

  const checklist = parseSharedChecklist(msg.body)
  if (checklist) {
    const done = checklist.items.filter((i) => i.checked).length
    return `Shopping List · ${checklist.title} (${done}/${checklist.items.length})`
  }

  const attachment = parseMessageAttachment(msg.body)
  if (attachment) {
    if (attachment.caption) return `${attachment.name} — ${attachment.caption}`
    if (attachment.kind === "image") return `Photo · ${attachment.name}`
    if (attachment.kind === "video") return `Video · ${attachment.name}`
    if (attachment.kind === "audio") return `Audio · ${attachment.name}`
    return `File · ${attachment.name}`
  }
  return msg.body || ""
}
