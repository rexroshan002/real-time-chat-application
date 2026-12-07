import { useCallback, useEffect, useMemo, useState } from "react"
import { Loader2, MessageSquarePlus, RefreshCw, Search, Users, X } from "lucide-react"
import Avatar from "./Avatar.jsx"
import { chatClient } from "../services/chatClient.js"
import { formatRelativeLastSeen } from "../utils/formatters.js"

export default function UserDirectoryList({
  onlineUserIds,
  directoryVersion = 0,
  onStartDm,
}) {
  const [query, setQuery] = useState("")
  const [availabilityFilter, setAvailabilityFilter] = useState("all") // "all" | "online"
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [startingUserId, setStartingUserId] = useState(null)

  const fetchUsers = useCallback(async (searchText) => {
    setLoading(true)
    setError("")
    try {
      const data = await chatClient.searchUsers(searchText)
      setUsers(data)
    } catch (err) {
      setError(err?.message || "Could not load registered users.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers(query)
    }, 180)
    return () => clearTimeout(timer)
  }, [query, directoryVersion, fetchUsers])

  const onlineCount = useMemo(
    () => users.filter((u) => onlineUserIds.has(u.id)).length,
    [users, onlineUserIds]
  )

  const visibleUsers = useMemo(() => {
    const filtered =
      availabilityFilter === "online"
        ? users.filter((u) => onlineUserIds.has(u.id))
        : users

    return [...filtered].sort((a, b) => {
      const aOnline = onlineUserIds.has(a.id) ? 1 : 0
      const bOnline = onlineUserIds.has(b.id) ? 1 : 0
      if (aOnline !== bOnline) return bOnline - aOnline
      return a.username.localeCompare(b.username)
    })
  }, [users, availabilityFilter, onlineUserIds])

  async function handleStartConversation(user) {
    if (startingUserId) return
    setStartingUserId(user.id)
    try {
      await onStartDm(user)
    } finally {
      setStartingUserId(null)
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Dedicated search & availability controls */}
      <div className="px-4 pt-2 pb-2.5 space-y-2.5 shrink-0">
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-tertiary)" }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find people by @username or name"
            aria-label="Search registered users"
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
              aria-label="Clear user search"
              className="relay-icon-btn w-6 h-6 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div
            className="inline-flex items-center p-0.5 rounded-[9px]"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setAvailabilityFilter("all")}
              className="h-6 px-2.5 rounded-[7px] text-[11.5px] font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor:
                  availabilityFilter === "all" ? "var(--surface)" : "transparent",
                color:
                  availabilityFilter === "all" ? "var(--text)" : "var(--text-secondary)",
                boxShadow: availabilityFilter === "all" ? "var(--shadow-soft)" : "none",
              }}
            >
              All ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter("online")}
              className="h-6 px-2.5 rounded-[7px] text-[11.5px] font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              style={{
                backgroundColor:
                  availabilityFilter === "online" ? "var(--surface)" : "transparent",
                color:
                  availabilityFilter === "online" ? "var(--text)" : "var(--text-secondary)",
                boxShadow:
                  availabilityFilter === "online" ? "var(--shadow-soft)" : "none",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "var(--online)" }}
                aria-hidden="true"
              />
              <span className="tabular-nums">Online ({onlineCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => fetchUsers(query)}
            aria-label="Refresh user list"
            title="Refresh user list"
            className="relay-icon-btn w-7 h-7 flex items-center justify-center shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Results list */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {error ? (
          <div
            className="mx-2 my-3 px-3.5 py-3 rounded-[12px] text-[12.5px] flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => fetchUsers(query)}
              className="underline font-medium shrink-0"
            >
              Retry
            </button>
          </div>
        ) : loading && users.length === 0 ? (
          <div className="space-y-1.5 px-2 py-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <div
                  className="w-10 h-10 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: "var(--surface-raised)" }}
                />
                <div className="flex-1 space-y-1.5">
                  <div
                    className="h-3.5 w-28 rounded animate-pulse"
                    style={{ backgroundColor: "var(--surface-raised)" }}
                  />
                  <div
                    className="h-3 w-36 rounded animate-pulse"
                    style={{ backgroundColor: "var(--surface-subtle)" }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : visibleUsers.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Users
              className="w-5 h-5 mx-auto mb-2.5"
              style={{ color: "var(--text-tertiary)" }}
            />
            <p className="text-[13.5px] font-medium" style={{ color: "var(--text)" }}>
              {query.trim()
                ? "No matching accounts"
                : availabilityFilter === "online"
                ? "No one else is online right now"
                : "No other users registered yet"}
            </p>
            <p
              className="mt-1 text-[12.5px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {query.trim()
                ? "Try a different @username or display name."
                : availabilityFilter === "online"
                ? "Switch back to All to message offline contacts."
                : "Registered accounts appear here automatically so you can start a DM."}
            </p>
            {(query.trim() || availabilityFilter === "online") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("")
                  setAvailabilityFilter("all")
                }}
                className="relay-btn-secondary mt-3.5 h-8 px-3.5 text-[12px] font-medium"
              >
                Show all users
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {visibleUsers.map((user) => {
              const isOnline = onlineUserIds.has(user.id)
              const isStarting = startingUserId === user.id
              const statusLabel = isOnline
                ? "Online"
                : formatRelativeLastSeen(user.last_seen_at)

              return (
                <div
                  key={user.id}
                  className="w-full px-2.5 py-2.5 rounded-[12px] flex items-center justify-between gap-2.5 transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => handleStartConversation(user)}
                    disabled={Boolean(startingUserId)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <Avatar
                      profile={user}
                      size="md"
                      isOnline={isOnline}
                      showOfflineDot
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium truncate" style={{ color: "var(--text)" }}>
                        {user.full_name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] mt-0.5 truncate">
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
                          className="shrink-0 font-medium"
                          style={{
                            color: isOnline ? "var(--online)" : "var(--text-tertiary)",
                          }}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      {user.bio && (
                        <p
                          className="text-[11.5px] truncate mt-0.5"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {user.bio}
                        </p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartConversation(user)}
                    disabled={Boolean(startingUserId)}
                    aria-label={`Message ${user.full_name}`}
                    className="relay-btn-secondary h-8 px-3 text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                  >
                    {isStarting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                    )}
                    <span>Message</span>
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
