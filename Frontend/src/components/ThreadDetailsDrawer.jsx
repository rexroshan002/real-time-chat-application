import { useMemo, useState } from "react"
import {
  Bell,
  BellOff,
  Check,
  LogOut,
  Pin,
  Search,
  X,
} from "lucide-react"
import Avatar from "./Avatar.jsx"
import {
  formatMessageTime,
  formatRelativeLastSeen,
  getConversationDisplay,
} from "../utils/formatters.js"
import { getMessagePreviewText } from "../utils/attachments.js"

export default function ThreadDetailsDrawer({
  currentUser,
  conversation,
  messages,
  onlineUserIds,
  onClose,
  onUpdateConversation,
  onLeaveConversation,
  onStartDmWithUser,
  onJumpToMessage,
}) {
  const [searchQuery, setSearchQuery] = useState("")
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(conversation?.title || "")
  const [confirmLeave, setConfirmLeave] = useState(false)

  const display = useMemo(
    () => getConversationDisplay(conversation, currentUser.id),
    [conversation, currentUser.id]
  )

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return messages
      .filter((m) => !m.deleted_at && getMessagePreviewText(m).toLowerCase().includes(q))
      .slice(-20)
      .reverse()
  }, [messages, searchQuery])

  if (!conversation) return null

  const isPeerOnline =
    !conversation.is_group &&
    display.otherProfile &&
    onlineUserIds.has(display.otherProfile.id)

  async function saveTitle(e) {
    e.preventDefault()
    await onUpdateConversation(conversation.id, { title: titleDraft })
    setEditingTitle(false)
  }

  return (
    <aside
      className="h-full w-full sm:w-[304px] shrink-0 flex flex-col animate-origin-in"
      style={{
        backgroundColor: "var(--surface)",
        borderLeft: "1px solid var(--border-subtle)",
      }}
    >
      <div
        className="h-14 px-4 flex items-center justify-between shrink-0"
        style={{ borderBottom: "1px solid var(--border-subtle)" }}
      >
        <span className="font-heading font-semibold text-[14px]">Details</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="relay-icon-btn w-8 h-8 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        {/* Profile / Group Header */}
        <div className="flex flex-col items-center text-center">
          {conversation.is_group ? (
            <Avatar profiles={display.others} size="lg" />
          ) : (
            <Avatar
              profile={display.otherProfile}
              size="xl"
              isOnline={Boolean(isPeerOnline)}
            />
          )}

          {conversation.is_group && editingTitle ? (
            <form onSubmit={saveTitle} className="mt-3 flex items-center gap-1.5 w-full">
              <input
                type="text"
                maxLength={60}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="Group name"
                className="relay-input flex-1 h-8 px-2.5 text-[13px]"
                autoFocus
              />
              <button
                type="submit"
                aria-label="Save group name"
                className="relay-btn-primary w-8 h-8 flex items-center justify-center shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="mt-3">
              <h3 className="font-heading font-semibold text-[15.5px]">{display.title}</h3>
              <p className="font-mono text-[12px] mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                {conversation.is_group
                  ? `${display.members.length} members`
                  : `@${display.otherProfile?.username || ""} · ${
                      isPeerOnline
                        ? "Active now"
                        : formatRelativeLastSeen(display.otherProfile?.last_seen_at)
                    }`}
              </p>
              {conversation.is_group && (
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(conversation.title || "")
                    setEditingTitle(true)
                  }}
                  className="mt-2 text-[12px] font-medium hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  Rename group
                </button>
              )}
            </div>
          )}

          {!conversation.is_group && display.otherProfile?.bio && (
            <p
              className="mt-2.5 text-[12.5px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {display.otherProfile.bio}
            </p>
          )}
        </div>

        {/* Thread preferences */}
        <div
          className="pt-5 space-y-2"
          style={{ borderTop: "1px solid var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() =>
              onUpdateConversation(conversation.id, {
                is_muted: !conversation.is_muted,
              })
            }
            className="w-full px-3 py-2.5 rounded-[12px] flex items-center justify-between text-[13px] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span className="inline-flex items-center gap-2.5">
              {conversation.is_muted ? (
                <BellOff className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
              ) : (
                <Bell className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
              )}
              <span>Mute messages</span>
            </span>
            <span
              className="text-[12px] font-mono"
              style={{
                color: conversation.is_muted ? "var(--accent)" : "var(--text-tertiary)",
              }}
            >
              {conversation.is_muted ? "Muted" : "Off"}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateConversation(conversation.id, {
                is_pinned: !conversation.is_pinned,
              })
            }
            className="w-full px-3 py-2.5 rounded-[12px] flex items-center justify-between text-[13px] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Pin className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
              <span>Pin to top</span>
            </span>
            <span
              className="text-[12px] font-mono"
              style={{
                color: conversation.is_pinned ? "var(--accent)" : "var(--text-tertiary)",
              }}
            >
              {conversation.is_pinned ? "Pinned" : "Off"}
            </span>
          </button>
        </div>

        {/* Search inside thread */}
        <div
          className="pt-5"
          style={{ borderTop: "1px solid var(--border-subtle)" }}
        >
          <label
            htmlFor="thread-search-input"
            className="block text-[12px] font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Search in conversation
          </label>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-tertiary)" }}
            />
            <input
              id="thread-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find messages…"
              className="relay-input w-full h-9 pl-8 pr-3 text-[13px]"
              style={{
                backgroundColor: "var(--surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          {searchQuery.trim() && (
            <div className="mt-2.5 space-y-1 max-h-48 overflow-y-auto">
              {searchResults.length === 0 ? (
                <p className="text-[12px] py-2" style={{ color: "var(--text-tertiary)" }}>
                  No matching messages.
                </p>
              ) : (
                searchResults.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onJumpToMessage(m.id)}
                    className="w-full px-2.5 py-2 rounded-[10px] text-left transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span style={{ color: "var(--text-secondary)" }}>
                        @{m.sender?.username || "user"}
                      </span>
                      <span className="tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                        {formatMessageTime(m.created_at)}
                      </span>
                    </div>
                    <p className="text-[12.5px] truncate mt-0.5">
                      {getMessagePreviewText(m)}
                    </p>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Members section */}
        <div
          className="pt-5"
          style={{ borderTop: "1px solid var(--border-subtle)" }}
        >
          <div
            className="text-[12px] font-medium mb-2.5"
            style={{ color: "var(--text-secondary)" }}
          >
            Members ({display.members.length})
          </div>
          <div className="space-y-1">
            {display.members.map((member) => {
              const isMe = member.id === currentUser.id
              return (
                <div
                  key={member.id}
                  className="px-2 py-1.5 rounded-[10px] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      profile={member}
                      size="sm"
                      isOnline={isMe || onlineUserIds.has(member.id)}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">
                        {member.full_name}
                        {isMe && (
                          <span
                            className="ml-1.5 text-[11px] font-normal"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            (you)
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[11.5px] font-mono truncate"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        @{member.username}
                      </div>
                    </div>
                  </div>
                  {!isMe && conversation.is_group && (
                    <button
                      type="button"
                      onClick={() => onStartDmWithUser(member)}
                      className="text-[12px] font-medium shrink-0 hover:underline"
                      style={{ color: "var(--accent)" }}
                    >
                      DM
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Footer Leave action */}
      <div
        className="p-4 shrink-0"
        style={{ borderTop: "1px solid var(--border-subtle)" }}
      >
        {confirmLeave ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="relay-btn-secondary flex-1 h-9 text-[12.5px] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmLeave(false)
                onLeaveConversation(conversation.id)
              }}
              className="flex-1 h-9 rounded-full text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--danger)" }}
            >
              Leave
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="w-full h-9 px-3 rounded-[10px] flex items-center justify-center gap-2 text-[13px] font-medium transition-colors"
            style={{
              color: "var(--danger)",
              backgroundColor: "var(--danger-soft)",
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{conversation.is_group ? "Leave group" : "Leave conversation"}</span>
          </button>
        )}
      </div>
    </aside>
  )
}
