import { useEffect, useState } from "react"
import { Check, Loader2, Search, Users, X } from "lucide-react"
import Avatar from "./Avatar.jsx"
import { chatClient } from "../services/chatClient.js"

export default function ComposeModal({
  onlineUserIds,
  onClose,
  onStartDm,
  onCreateGroup,
}) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState([])
  const [groupTitle, setGroupTitle] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const users = await chatClient.searchUsers(query)
        if (!cancelled) setResults(users)
      } catch (err) {
        if (!cancelled) setError(err?.message || "Could not load users.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  function toggleUser(user) {
    setSelected((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, user]
    )
  }

  async function handleStart() {
    if (selected.length === 0 || submitting) return
    setSubmitting(true)
    setError("")
    try {
      if (selected.length === 1) {
        await onStartDm(selected[0])
      } else {
        await onCreateGroup({
          title: groupTitle.trim(),
          memberIds: selected.map((u) => u.id),
        })
      }
      onClose()
    } catch (err) {
      setError(err?.message || "Unable to start conversation.")
    } finally {
      setSubmitting(false)
    }
  }

  const isGroup = selected.length >= 2

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-backdrop-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="compose-modal-title"
    >
      <div
        className="w-full max-w-[460px] rounded-[18px] overflow-hidden animate-modal-in flex flex-col max-h-[82vh]"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-14 px-5 flex items-center justify-between shrink-0"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <h2 id="compose-modal-title" className="font-heading font-semibold text-[15px]">
            New message
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="relay-icon-btn w-8 h-8 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & selected recipients */}
        <div
          className="px-5 py-3.5 space-y-2.5 shrink-0"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-tertiary)" }}
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by @username or name"
              className="relay-input w-full h-10 pl-9 pr-3 text-[13.5px]"
              style={{
                backgroundColor: "var(--surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selected.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => toggleUser(user)}
                  className="inline-flex items-center gap-1.5 h-7 pl-2.5 pr-2 rounded-full text-[12px] font-mono transition-colors"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <span>@{user.username}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          {isGroup && (
            <div className="animate-origin-in pt-1">
              <input
                type="text"
                maxLength={60}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Group name (optional)"
                className="relay-input w-full h-9 px-3 text-[13px]"
              />
            </div>
          )}
        </div>

        {error && (
          <div
            className="mx-5 mt-3 px-3 py-2 rounded-[10px] text-[12.5px]"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {error}
          </div>
        )}

        {/* User list */}
        <div className="flex-1 overflow-y-auto px-3 py-2 min-h-[220px]">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: "var(--text-tertiary)" }} />
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <Users
                className="w-6 h-6 mx-auto mb-2.5"
                style={{ color: "var(--text-tertiary)" }}
              />
              <p className="text-[13.5px] font-medium">
                {query.trim() ? "No accounts found" : "No other accounts yet"}
              </p>
              <p
                className="mt-1 text-[12.5px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {query.trim()
                  ? "Check the spelling of the @username and try again."
                  : "Create another account in a second tab or invite someone to join Relay."}
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {results.map((user) => {
                const isSelected = selected.some((u) => u.id === user.id)
                const isOnline = onlineUserIds.has(user.id)
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => toggleUser(user)}
                    className="w-full px-3 py-2.5 rounded-[12px] flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        profile={user}
                        size="md"
                        isOnline={isOnline}
                        showOfflineDot
                      />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate">
                          {user.full_name}
                        </div>
                        <div className="text-[12px] flex items-center gap-1.5 truncate">
                          <span
                            className="font-mono truncate"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            @{user.username}
                          </span>
                          <span aria-hidden="true" style={{ color: "var(--text-tertiary)" }}>
                            ·
                          </span>
                          <span
                            className="text-[11px] font-medium shrink-0"
                            style={{
                              color: isOnline ? "var(--online)" : "var(--text-tertiary)",
                            }}
                          >
                            {isOnline ? "Online" : "Offline"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: isSelected ? "var(--brand)" : "transparent",
                        border: isSelected
                          ? "1px solid var(--brand)"
                          : "1.5px solid var(--border)",
                        color: "var(--brand-fg)",
                      }}
                    >
                      {isSelected && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3.5 flex items-center justify-end gap-2.5 shrink-0"
          style={{ borderTop: "1px solid var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="relay-btn-secondary h-9 px-4 text-[13px] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selected.length === 0 || submitting}
            onClick={handleStart}
            className="relay-btn-primary h-9 px-5 text-[13px] font-medium inline-flex items-center gap-2"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isGroup ? `Create group (${selected.length + 1})` : "Start chat"}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
