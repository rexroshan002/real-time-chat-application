import { useMemo, useState } from "react"
import {
  BellOff,
  ChevronDown,
  Heart,
  HelpCircle,
  ListChecks,
  LogOut,
  Pin,
  Plus,
  Search,
  SquarePen,
  X,
} from "lucide-react"
import Avatar from "./Avatar.jsx"
import RelayLogo from "./RelayLogo.jsx"
import ThemeSwitcher from "./ThemeSwitcher.jsx"
import UserDirectoryList from "./UserDirectoryList.jsx"
import {
  formatInboxTime,
  getConversationDisplay,
  isNoteActive,
} from "../utils/formatters.js"
import { getMessagePreviewText } from "../utils/attachments.js"

const FILTER_TABS = [
  { id: "all", label: "Primary" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
  { id: "people", label: "People" },
]

export default function InboxSidebar({
  currentUser,
  conversations,
  directoryUsers,
  directoryVersion = 0,
  selectedConversationId,
  onlineUserIds,
  typingByConversation,
  activeView = "chats",
  checklistCount = 0,
  onToggleListsView,
  onSelectConversation,
  onStartDmWithUser,
  onOpenCompose,
  onOpenProfile,
  onOpenNote,
  onOpenHelp,
  onOpenSponsor,
  onSignOut,
}) {
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("all")

  const normalizedSearch = search.trim().replace(/^@+/, "").toLowerCase()

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (filter === "unread" && (!conv.unread_count || conv.unread_count === 0)) {
        return false
      }
      if (filter === "groups" && !conv.is_group) {
        return false
      }
      if (!normalizedSearch) return true
      const display = getConversationDisplay(conv, currentUser.id)
      const inTitle = display.title.toLowerCase().includes(normalizedSearch)
      const inSubtitle = display.subtitle.toLowerCase().includes(normalizedSearch)
      const inMembers = display.members.some(
        (m) =>
          m.username.toLowerCase().includes(normalizedSearch) ||
          m.full_name.toLowerCase().includes(normalizedSearch)
      )
      const inLast = (conv.last_message?.body || "").toLowerCase().includes(normalizedSearch)
      return inTitle || inSubtitle || inMembers || inLast
    })
  }, [conversations, filter, normalizedSearch, currentUser.id])

  // Active 24h notes from contacts & directory users (no feed, no camera)
  const peerNotes = useMemo(() => {
    const seen = new Map()
    for (const conv of conversations) {
      for (const p of conv.participants || []) {
        if (p.profile && p.profile.id !== currentUser.id && isNoteActive(p.profile)) {
          seen.set(p.profile.id, p.profile)
        }
      }
    }
    for (const u of directoryUsers) {
      if (u.id !== currentUser.id && isNoteActive(u)) {
        seen.set(u.id, u)
      }
    }
    return Array.from(seen.values())
  }, [conversations, directoryUsers, currentUser.id])

  // Directory people matching search when searching inside inbox tabs
  const matchingPeople = useMemo(() => {
    if (!normalizedSearch) return []
    return directoryUsers
      .filter(
        (u) =>
          u.id !== currentUser.id &&
          (u.username.toLowerCase().includes(normalizedSearch) ||
            u.full_name.toLowerCase().includes(normalizedSearch))
      )
      .slice(0, 6)
  }, [directoryUsers, normalizedSearch, currentUser.id])

  const totalUnread = useMemo(
    () => conversations.reduce((acc, c) => acc + (c.unread_count > 0 ? 1 : 0), 0),
    [conversations]
  )

  const onlinePeerCount = useMemo(() => {
    let count = 0
    for (const id of onlineUserIds) {
      if (id !== currentUser.id) count += 1
    }
    return count
  }, [onlineUserIds, currentUser.id])

  async function handleStartDmAndSwitchToInbox(user) {
    await onStartDmWithUser(user)
    setFilter("all")
    setSearch("")
  }

  return (
    <aside
      className="h-full w-full md:w-[344px] lg:w-[364px] shrink-0 flex flex-col"
      style={{
        backgroundColor: "var(--surface)",
        borderRight: "1px solid var(--border-subtle)",
      }}
    >
      {/* Top header */}
      <div
        className="h-14 px-4 flex items-center justify-between shrink-0"
        style={{ borderBottom: "1px solid var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <RelayLogo size={24} className="shrink-0" />
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-2 min-w-0 py-1 px-1.5 rounded-[10px] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <Avatar profile={currentUser} size="xs" isOnline />
            <span className="font-heading font-semibold text-[14.5px] tracking-tight truncate">
              {currentUser.username}
            </span>
            <ChevronDown
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-tertiary)" }}
            />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleListsView}
            aria-label="Buy Lists"
            aria-pressed={activeView === "lists"}
            title={`Buy Lists (${checklistCount})`}
            className="relay-icon-btn h-9 px-2.5 flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap"
            style={{
              backgroundColor: activeView === "lists" ? "var(--brand)" : undefined,
              color: activeView === "lists" ? "var(--brand-fg)" : undefined,
            }}
          >
            <ListChecks className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            <span>Lists</span>
          </button>

          <button
            type="button"
            onClick={onOpenCompose}
            aria-label="New message"
            title="New message"
            className="relay-icon-btn w-9 h-9 flex items-center justify-center shrink-0"
          >
            <SquarePen className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Segmented Inbox & People Directory Tabs */}
      <div className="px-4 pt-3 pb-2 shrink-0">
        <div
          className="grid grid-cols-4 p-0.5 rounded-[10px]"
          style={{
            backgroundColor: "var(--surface-subtle)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className="h-7 rounded-[8px] text-[12px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap px-1"
                style={{
                  backgroundColor: active ? "var(--surface)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-secondary)",
                  boxShadow: active ? "var(--shadow-soft)" : "none",
                }}
              >
                <span>{tab.label}</span>
                {tab.id === "unread" && totalUnread > 0 && (
                  <span
                    className="font-mono text-[10.5px] tabular-nums"
                    style={{ color: "var(--accent)" }}
                  >
                    {totalUnread}
                  </span>
                )}
                {tab.id === "people" && onlinePeerCount > 0 && (
                  <span
                    className="font-mono text-[10.5px] tabular-nums"
                    style={{ color: "var(--online)" }}
                  >
                    {onlinePeerCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {filter === "people" ? (
        <UserDirectoryList
          onlineUserIds={onlineUserIds}
          directoryVersion={directoryVersion}
          onStartDm={handleStartDmAndSwitchToInbox}
        />
      ) : (
        <>
          {/* Inbox search bar */}
          <div className="px-4 pt-1 pb-2 shrink-0">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-tertiary)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search @username or threads"
                aria-label="Search conversations or users"
                className="relay-input w-full h-9 pl-9 pr-8 text-[13px]"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="relay-icon-btn w-6 h-6 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 24h Status Notes Strip (Instagram DM Notes, monochrome Transitions aesthetic) */}
          {!normalizedSearch && (
            <div
              className="px-4 pt-2 pb-3 flex items-start gap-3.5 overflow-x-auto shrink-0"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              {/* Current user's note */}
              <button
                type="button"
                onClick={onOpenNote}
                className="group flex flex-col items-center w-[66px] shrink-0 text-center focus-visible:outline-none"
              >
                <div className="relative pt-4">
                  <div
                    className="absolute -top-0.5 left-1/2 -translate-x-1/2 max-w-[74px] px-2 py-0.5 rounded-[10px] text-[10.5px] leading-tight truncate transition-transform group-hover:-translate-y-0.5"
                    style={{
                      backgroundColor: isNoteActive(currentUser)
                        ? "var(--surface-raised)"
                        : "var(--surface-subtle)",
                      color: isNoteActive(currentUser)
                        ? "var(--text)"
                        : "var(--text-tertiary)",
                      border: "1px solid var(--border-subtle)",
                      boxShadow: "var(--shadow-soft)",
                    }}
                    title={isNoteActive(currentUser) ? currentUser.status_note : "Share a note"}
                  >
                    {isNoteActive(currentUser) ? currentUser.status_note : "Note…"}
                  </div>
                  <div className="relative">
                    <Avatar profile={currentUser} size="lg" />
                    {!isNoteActive(currentUser) && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: "var(--brand)",
                          color: "var(--brand-fg)",
                          boxShadow: "0 0 0 2px var(--surface)",
                        }}
                      >
                        <Plus className="w-2.5 h-2.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className="mt-1.5 text-[11px] truncate w-full"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Your note
                </span>
              </button>

              {/* Contacts' active notes */}
              {peerNotes.map((peer) => (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => handleStartDmAndSwitchToInbox(peer)}
                  className="group flex flex-col items-center w-[66px] shrink-0 text-center"
                  title={`${peer.full_name} (@${peer.username}): ${peer.status_note}`}
                >
                  <div className="relative pt-4">
                    <div
                      className="absolute -top-0.5 left-1/2 -translate-x-1/2 max-w-[74px] px-2 py-0.5 rounded-[10px] text-[10.5px] leading-tight truncate transition-transform group-hover:-translate-y-0.5"
                      style={{
                        backgroundColor: "var(--surface)",
                        color: "var(--text)",
                        border: "1px solid var(--border)",
                        boxShadow: "var(--shadow-soft)",
                      }}
                    >
                      {peer.status_note}
                    </div>
                    <Avatar
                      profile={peer}
                      size="lg"
                      isOnline={onlineUserIds.has(peer.id)}
                      showOfflineDot
                    />
                  </div>
                  <span
                    className="mt-1.5 text-[11px] truncate w-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {peer.username}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Conversation list + directory search results */}
          <div className="flex-1 overflow-y-auto px-2 py-2">
            {filteredConversations.length > 0 ? (
              <div className="space-y-0.5">
                {filteredConversations.map((conv) => {
                  const display = getConversationDisplay(conv, currentUser.id)
                  const selected = conv.id === selectedConversationId
                  const isPeerOnline =
                    !conv.is_group &&
                    display.otherProfile &&
                    onlineUserIds.has(display.otherProfile.id)
                  const groupOnlineCount = conv.is_group
                    ? (display.others || []).filter((m) => onlineUserIds.has(m.id)).length
                    : 0
                  const typingUsers = typingByConversation[conv.id] || []
                  const hasUnread = conv.unread_count > 0 && !selected

                  const presenceText = conv.is_group
                    ? groupOnlineCount > 0
                      ? `${groupOnlineCount} online`
                      : "Offline"
                    : isPeerOnline
                    ? "Online"
                    : "Offline"
                  const presenceIsActive = conv.is_group
                    ? groupOnlineCount > 0
                    : Boolean(isPeerOnline)

                  let previewText = display.subtitle
                  if (typingUsers.length > 0) {
                    previewText = conv.is_group
                      ? `${typingUsers[0].username} is typing…`
                      : "Typing…"
                  } else if (conv.last_message) {
                    const prefix =
                      conv.last_message.sender_id === currentUser.id
                        ? "You: "
                        : conv.is_group && conv.last_message.sender?.username
                        ? `${conv.last_message.sender.username}: `
                        : ""
                    previewText = `${prefix}${getMessagePreviewText(conv.last_message)}`
                  }

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="w-full px-2.5 py-2.5 rounded-[12px] flex items-center gap-3 text-left transition-colors"
                      style={{
                        backgroundColor: selected
                          ? "var(--surface-raised)"
                          : "transparent",
                      }}
                    >
                      {conv.is_group ? (
                        <Avatar profiles={display.others} size="md" />
                      ) : (
                        <Avatar
                          profile={display.otherProfile}
                          size="md"
                          isOnline={Boolean(isPeerOnline)}
                          showOfflineDot
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[13.5px] truncate ${
                                hasUnread ? "font-semibold" : "font-medium"
                              }`}
                              style={{ color: "var(--text)" }}
                            >
                              {display.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-[11px]"
                              style={{ color: "var(--text-tertiary)" }}
                            >
                              ·
                            </span>
                            <span
                              className="text-[11px] font-medium shrink-0"
                              style={{
                                color: presenceIsActive
                                  ? "var(--online)"
                                  : "var(--text-tertiary)",
                              }}
                            >
                              {presenceText}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {conv.is_pinned && (
                              <Pin
                                className="w-3 h-3"
                                style={{ color: "var(--text-tertiary)" }}
                              />
                            )}
                            {conv.is_muted && (
                              <BellOff
                                className="w-3 h-3"
                                style={{ color: "var(--text-tertiary)" }}
                              />
                            )}
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{
                                color: hasUnread
                                  ? "var(--accent)"
                                  : "var(--text-tertiary)",
                              }}
                            >
                              {formatInboxTime(conv.last_message_at)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p
                            className={`text-[12.5px] truncate ${
                              hasUnread ? "font-medium" : ""
                            }`}
                            style={{
                              color:
                                typingUsers.length > 0
                                  ? "var(--accent)"
                                  : hasUnread
                                  ? "var(--text)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {previewText}
                          </p>
                          {hasUnread && (
                            <span
                              className="min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-mono font-medium tabular-nums flex items-center justify-center shrink-0 animate-pop"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "#FFFFFF",
                              }}
                            >
                              {conv.unread_count > 99 ? "99+" : conv.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="px-4 py-10 text-center">
                <p className="text-[13.5px] font-medium" style={{ color: "var(--text)" }}>
                  {normalizedSearch
                    ? "No matching threads"
                    : filter === "unread"
                    ? "All caught up"
                    : filter === "groups"
                    ? "No group threads yet"
                    : "No conversations yet"}
                </p>
                <p
                  className="mt-1 text-[12.5px] leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {normalizedSearch
                    ? "Try searching another @username."
                    : "Browse People to find registered users and start a direct message."}
                </p>
                {!normalizedSearch && filter === "all" && (
                  <button
                    type="button"
                    onClick={() => setFilter("people")}
                    className="relay-btn-secondary mt-4 h-8 px-3.5 text-[12.5px] font-medium"
                  >
                    Browse people
                  </button>
                )}
              </div>
            )}

            {/* People directory results when searching inside inbox */}
            {matchingPeople.length > 0 && (
              <div
                className="mt-4 pt-3 px-1"
                style={{ borderTop: "1px solid var(--border-subtle)" }}
              >
                <div
                  className="px-2 pb-1.5 text-[11.5px] font-medium"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  People
                </div>
                <div className="space-y-0.5">
                  {matchingPeople.map((person) => {
                    const isOnline = onlineUserIds.has(person.id)
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleStartDmAndSwitchToInbox(person)}
                        className="w-full px-2.5 py-2 rounded-[10px] flex items-center gap-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                      >
                        <Avatar
                          profile={person}
                          size="sm"
                          isOnline={isOnline}
                          showOfflineDot
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium truncate">
                            {person.full_name}
                          </div>
                          <div className="text-[12px] flex items-center gap-1.5 truncate">
                            <span
                              className="font-mono truncate"
                              style={{ color: "var(--text-tertiary)" }}
                            >
                              @{person.username}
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
                        <span
                          className="text-[12px] font-medium shrink-0"
                          style={{ color: "var(--accent)" }}
                        >
                          Message
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Quiet bottom bar */}
      <div
        className="h-12 px-3 flex items-center justify-between gap-2 shrink-0"
        style={{ borderTop: "1px solid var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1">
          <ThemeSwitcher compact />
          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="DM Guide & Troubleshooting"
              title="DM Guide & Troubleshooting"
              className="relay-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          )}
          {onOpenSponsor && (
            <button
              type="button"
              onClick={onOpenSponsor}
              aria-label="Support Relay"
              title="Support Relay"
              className="relay-icon-btn w-8 h-8 flex items-center justify-center shrink-0 hover:text-rose-500"
            >
              <Heart className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="relay-icon-btn h-8 px-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  )
}
