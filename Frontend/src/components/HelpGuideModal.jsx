import { useEffect, useMemo, useState } from "react"
import { BookOpen, ExternalLink, Heart, Search, X } from "lucide-react"

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "messaging", label: "Messaging" },
  { id: "files", label: "Files" },
  { id: "account", label: "Account" },
  { id: "sync", label: "Sync" },
]

const SCENARIOS = [
  {
    id: "presence",
    category: "sync",
    title: "Online & Offline Presence",
    problem: "A contact appears offline even when they just opened the app, or stays online after closing their tab.",
    solution:
      "Relay syncs live status via Supabase Realtime Presence (sync, join, leave). If a tab was backgrounded, refreshing or switching back re-tracks presence immediately; offline users show their last seen time.",
  },
  {
    id: "start-dm",
    category: "messaging",
    title: "Finding Registered Users & Starting DMs",
    problem: "Can't find a friend's handle or worried about opening duplicate 1:1 conversations.",
    solution:
      "Open the People tab or click New Message (pencil icon) to search every registered @username. Selecting a person automatically reopens your existing 1:1 thread instead of creating duplicates.",
  },
  {
    id: "file-upload",
    category: "files",
    title: "Sending Any-Format Files (5 MB Cap)",
    problem: "A file fails to attach, exceeds size limits, or won't preview across devices.",
    solution:
      "Drag & drop, paste, or tap the paperclip to share images, PDFs, ZIPs, code, audio, or videos up to 5 MB. Files upload directly to Supabase Storage (chat-attachments) with permanent public HTTPS download links.",
  },
  {
    id: "legacy-file",
    category: "files",
    title: "Older Attachment Shows 'Not Available'",
    problem: "A file sent before Supabase Storage was configured cannot be downloaded on GitHub Pages.",
    solution:
      "Older messages that pointed to a temporary local server path cannot be fetched statically. Simply re-upload the file once — every new upload uses a permanent Supabase Storage URL.",
  },
  {
    id: "google-oauth",
    category: "account",
    title: "Google Sign-In Popup or Redirect Issues",
    problem: "Google login popup is blocked or redirects to a blank/error page.",
    solution:
      "Allow popups for this site and verify your deployed origin is listed under Supabase → Authentication → URL Configuration. Relay also supports email + @username sign-in directly.",
  },
  {
    id: "username-handle",
    category: "account",
    title: "Claiming or Changing Your @username",
    problem: "Handle rejected for invalid characters or already taken.",
    solution:
      "Usernames use 3–24 lowercase letters, numbers, dots, or underscores. Click your handle in the top-left corner at any time to update your display name, @username, bio, or avatar.",
  },
  {
    id: "read-receipts",
    category: "messaging",
    title: "Read Receipts (Seen) & Unread Counters",
    problem: "Unread count doesn't clear or 'Seen' doesn't appear under the last sent message.",
    solution:
      "Opening a thread updates your last_read_at timestamp in Supabase. 'Seen' appears under your newest outgoing message as soon as the recipient opens the thread.",
  },
  {
    id: "typing-indicator",
    category: "sync",
    title: "Live Typing Indicators",
    problem: "Typing dots don't clear if the other person closes their browser mid-sentence.",
    solution:
      "Typing signals are broadcast ephemerally and automatically expire after a few seconds of inactivity or the instant a message is sent.",
  },
  {
    id: "replies-reactions",
    category: "messaging",
    title: "Replies, Reactions & Double-Tap Heart",
    problem: "Need to reference an older message or quickly react without cluttering the chat.",
    solution:
      "Double-click any bubble to toggle a heart reaction. Hover or focus any message for Reply, Emoji Reactions, 1-click Copy, and Unsend (on your own messages).",
  },
  {
    id: "unsend",
    category: "messaging",
    title: "Unsending a Sent Message",
    problem: "Sent a typo or wrong file and need to retract it safely without breaking replies.",
    solution:
      "Click the trash icon on your message to unsend it. Relay clears the message content across all devices while keeping reply threads intact as 'Message unsent'.",
  },
  {
    id: "buy-lists",
    category: "messaging",
    title: "Buy Lists & Sharing to WhatsApp",
    problem: "Coordinating shopping items inside plain chat bubbles gets messy fast.",
    solution:
      "Open Lists in the top-left bar to manage animated interactive Buy Lists. Add/Share directly into Relay threads, send formatted lists to WhatsApp, or export as a .png card or .txt file.",
  },
  {
    id: "offline-recovery",
    category: "sync",
    title: "Offline Drops & Draft Safety",
    problem: "Wi-Fi drops right as you hit Send and wipes your message.",
    solution:
      "Relay displays an Offline banner whenever your connection drops, preserves your unsent draft in the composer if a send fails, and automatically re-syncs threads once you reconnect.",
  },
]

export default function HelpGuideModal({ onClose, onOpenSponsor }) {
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("all")

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return SCENARIOS.filter((item) => {
      if (category !== "all" && item.category !== category) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.problem.toLowerCase().includes(q) ||
        item.solution.toLowerCase().includes(q)
      )
    })
  }, [query, category])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instagram DM Reference & Help Guide"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-origin-in w-full max-w-[600px] max-h-[84vh] rounded-[20px] flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-center justify-between shrink-0"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <div>
              <h2 className="font-heading font-semibold text-[15.5px] tracking-tight leading-tight">
                DM Scenarios &amp; Troubleshooting
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                Quick solutions for everyday Instagram-style messaging issues
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
            className="relay-icon-btn w-8 h-8 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Tabs */}
        <div
          className="px-5 py-3 space-y-2.5 shrink-0"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-tertiary)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a scenario (e.g. upload, Google, offline, seen)…"
              aria-label="Search troubleshooting guide"
              className="relay-input w-full h-9 pl-9 pr-8 text-[13px]"
              style={{
                backgroundColor: "var(--surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear help search"
                className="relay-icon-btn w-6 h-6 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="h-7 px-3 rounded-[8px] text-[12px] font-medium transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? "var(--brand)" : "var(--surface-subtle)",
                    color: active ? "var(--brand-fg)" : "var(--text-secondary)",
                  }}
                >
                  {cat.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Scenarios list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[13.5px] font-medium">No matching scenarios</p>
              <p className="mt-1 text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                Try another keyword like &ldquo;presence&rdquo;, &ldquo;file&rdquo;, or
                &ldquo;Google&rdquo;.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <article
                key={item.id}
                className="rounded-[14px] p-3.5 space-y-1.5"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h3 className="font-heading font-semibold text-[13.5px] tracking-tight">
                  {item.title}
                </h3>
                <p className="text-[12.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  <strong style={{ color: "var(--text)" }}>Problem:</strong> {item.problem}
                </p>
                <p className="text-[12.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  <strong style={{ color: "var(--accent)" }}>Solution:</strong> {item.solution}
                </p>
              </article>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 flex items-center justify-between gap-3 shrink-0 text-[12px]"
          style={{
            borderTop: "1px solid var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <a
            href="./privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:underline"
            style={{ color: "var(--text-secondary)" }}
          >
            <span>Privacy Policy</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          {onOpenSponsor && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenSponsor()
              }}
              className="relay-btn-secondary h-8 px-3 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <span>Support Relay</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
