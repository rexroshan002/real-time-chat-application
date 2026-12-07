import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowUp,
  Heart,
  MessageSquarePlus,
  PanelRight,
  Reply,
  Smile,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react"
import Avatar from "./Avatar.jsx"
import {
  formatDateDivider,
  formatMessageTime,
  formatRelativeLastSeen,
  getConversationDisplay,
  isSameDay,
} from "../utils/formatters.js"

const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"]
const COMPOSER_EMOJIS = ["😊", "😂", "❤️", "🔥", "👏", "🙌", "✨", "👀", "💯", "🎉", "👍", "🙏"]

export default function ChatThread({
  currentUser,
  conversation,
  messages,
  loadingMessages,
  onlineUserIds,
  typingUsers,
  highlightedMessageId,
  showDetails,
  onBackMobile,
  onToggleDetails,
  onSendMessage,
  onUnsendMessage,
  onToggleReaction,
  onTypingChange,
  onOpenCompose,
}) {
  const [draft, setDraft] = useState("")
  const [replyTarget, setReplyTarget] = useState(null)
  const [openReactionForId, setOpenReactionForId] = useState(null)
  const [showEmojiTray, setShowEmojiTray] = useState(false)
  const [sending, setSending] = useState(false)

  const scrollEndRef = useRef(null)
  const textareaRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const isTypingSentRef = useRef(false)
  const messageRefs = useRef(new Map())

  const display = useMemo(
    () => getConversationDisplay(conversation, currentUser.id),
    [conversation, currentUser.id]
  )

  // Reset composer state when switching conversations
  useEffect(() => {
    setReplyTarget(null)
    setOpenReactionForId(null)
    setShowEmojiTray(false)
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = null
    }
  }, [conversation?.id])

  // Auto-scroll smoothly when new messages or typing state change
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages.length, typingUsers.length, conversation?.id])

  // Jump to highlighted message (from reply quote or search drawer)
  useEffect(() => {
    if (!highlightedMessageId) return
    const node = messageRefs.current.get(highlightedMessageId)
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [highlightedMessageId])

  // Close popovers on outside click / Escape
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") {
        setOpenReactionForId(null)
        setShowEmojiTray(false)
      }
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [])

  function handleDraftChange(val) {
    setDraft(val)
    if (!conversation) return

    if (val.trim().length > 0) {
      if (!isTypingSentRef.current) {
        isTypingSentRef.current = true
        onTypingChange(conversation.id, true)
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = setTimeout(() => {
        isTypingSentRef.current = false
        onTypingChange(conversation.id, false)
      }, 2200)
    } else if (isTypingSentRef.current) {
      isTypingSentRef.current = false
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      onTypingChange(conversation.id, false)
    }
  }

  async function submitTextMessage() {
    const clean = draft.trim()
    if (!clean || !conversation || sending) return
    setSending(true)
    setDraft("")
    const replyId = replyTarget?.id || null
    setReplyTarget(null)
    setShowEmojiTray(false)

    if (isTypingSentRef.current) {
      isTypingSentRef.current = false
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      onTypingChange(conversation.id, false)
    }

    try {
      await onSendMessage(conversation.id, {
        body: clean,
        message_type: "text",
        reply_to_id: replyId,
      })
    } finally {
      setSending(false)
      textareaRef.current?.focus()
    }
  }

  async function submitQuickHeart() {
    if (!conversation || sending) return
    setSending(true)
    const replyId = replyTarget?.id || null
    setReplyTarget(null)
    try {
      await onSendMessage(conversation.id, {
        body: "❤️",
        message_type: "heart",
        reply_to_id: replyId,
      })
    } finally {
      setSending(false)
    }
  }

  function handleComposerKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      submitTextMessage()
    }
  }

  function jumpToMessage(id) {
    const node = messageRefs.current.get(id)
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" })
      node.classList.add("ring-2", "ring-[var(--accent)]")
      setTimeout(() => {
        node.classList.remove("ring-2", "ring-[var(--accent)]")
      }, 1200)
    }
  }

  // Compute read receipt for the latest outgoing message (always before early return)
  const lastOutgoingMsg = useMemo(
    () =>
      [...messages]
        .reverse()
        .find((m) => m.sender_id === currentUser.id && !m.deleted_at) || null,
    [messages, currentUser.id]
  )

  const seenByPeers = useMemo(() => {
    if (!lastOutgoingMsg || !conversation) return []
    const sentAt = new Date(lastOutgoingMsg.created_at).getTime()
    return (conversation.participants || [])
      .filter((p) => p.user_id !== currentUser.id)
      .filter((p) => new Date(p.last_read_at).getTime() >= sentAt)
      .map((p) => p.profile)
      .filter(Boolean)
  }, [lastOutgoingMsg, conversation, currentUser.id])

  // Empty state when no conversation is selected
  if (!conversation) {
    return (
      <main
        className="flex-1 h-full flex flex-col items-center justify-center px-6 text-center"
        style={{ backgroundColor: "var(--bg)" }}
      >
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-soft)",
          }}
        >
          <MessageSquarePlus className="w-5 h-5" style={{ color: "var(--text)" }} />
        </div>
        <h2 className="font-heading font-semibold text-[18px] tracking-tight">
          Your messages
        </h2>
        <p
          className="mt-1.5 text-[13.5px] max-w-[300px] leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          Select a thread from your inbox or start a new conversation with any{" "}
          <span className="font-mono">@username</span>.
        </p>
        <button
          type="button"
          onClick={onOpenCompose}
          className="relay-btn-primary mt-5 h-10 px-5 text-[13.5px] font-medium"
        >
          New message
        </button>
      </main>
    )
  }

  const isPeerOnline =
    !conversation.is_group &&
    display.otherProfile &&
    onlineUserIds.has(display.otherProfile.id)

  const headerStatus = conversation.is_group
    ? `${display.members.length} members`
    : isPeerOnline
    ? "Active now"
    : formatRelativeLastSeen(display.otherProfile?.last_seen_at)

  return (
    <main
      className="flex-1 h-full flex flex-col min-w-0"
      style={{ backgroundColor: "var(--bg)" }}
      onClick={() => {
        if (openReactionForId) setOpenReactionForId(null)
        if (showEmojiTray) setShowEmojiTray(false)
      }}
    >
      {/* Thread Header */}
      <header
        className="h-14 px-4 flex items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: "var(--surface)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to inbox"
            className="relay-icon-btn md:hidden w-9 h-9 flex items-center justify-center -ml-1.5 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {conversation.is_group ? (
            <Avatar profiles={display.others} size="sm" />
          ) : (
            <Avatar
              profile={display.otherProfile}
              size="sm"
              isOnline={Boolean(isPeerOnline)}
            />
          )}

          <div className="min-w-0">
            <div className="font-heading font-semibold text-[14.5px] leading-tight truncate">
              {display.title}
            </div>
            <div
              className="text-[12px] leading-tight mt-0.5 flex items-center gap-1.5 truncate"
              style={{ color: isPeerOnline ? "var(--online)" : "var(--text-secondary)" }}
            >
              {!conversation.is_group && display.otherProfile && (
                <>
                  <span className="font-mono" style={{ color: "var(--text-tertiary)" }}>
                    @{display.otherProfile.username}
                  </span>
                  <span aria-hidden="true" style={{ color: "var(--text-tertiary)" }}>
                    ·
                  </span>
                </>
              )}
              <span>{headerStatus}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleDetails}
          aria-label={showDetails ? "Hide conversation details" : "Show conversation details"}
          aria-pressed={showDetails}
          className="relay-icon-btn w-9 h-9 flex items-center justify-center shrink-0"
          style={{
            backgroundColor: showDetails ? "var(--surface-raised)" : undefined,
            color: showDetails ? "var(--text)" : undefined,
          }}
        >
          <PanelRight className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>
      </header>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5">
        {loadingMessages ? (
          <div className="space-y-4 max-w-[760px] mx-auto">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex ${i % 2 === 1 ? "justify-end" : "justify-start"}`}
              >
                <div
                  className="h-10 rounded-[18px] animate-pulse"
                  style={{
                    width: i % 2 === 1 ? "46%" : "58%",
                    backgroundColor: "var(--surface-raised)",
                  }}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="max-w-[780px] mx-auto flex flex-col">
            {/* Quiet profile intro header at top of conversation (Instagram DM style) */}
            <div className="flex flex-col items-center text-center pt-4 pb-8">
              {conversation.is_group ? (
                <Avatar profiles={display.others} size="lg" />
              ) : (
                <Avatar
                  profile={display.otherProfile}
                  size="xl"
                  isOnline={Boolean(isPeerOnline)}
                />
              )}
              <h3 className="mt-3 font-heading font-semibold text-[16px] tracking-tight">
                {display.title}
              </h3>
              <p className="text-[12.5px] font-mono mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                {display.subtitle}
              </p>
              {!conversation.is_group && display.otherProfile?.bio && (
                <p
                  className="mt-2 text-[13px] max-w-[340px] leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {display.otherProfile.bio}
                </p>
              )}
            </div>

            {messages.map((msg, idx) => {
              const prev = messages[idx - 1]
              const next = messages[idx + 1]
              const isMine = msg.sender_id === currentUser.id
              const showDateDivider = !prev || !isSameDay(prev.created_at, msg.created_at)

              const closeToPrev =
                prev &&
                !showDateDivider &&
                prev.sender_id === msg.sender_id &&
                new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() <
                  3 * 60 * 1000
              const closeToNext =
                next &&
                isSameDay(msg.created_at, next.created_at) &&
                next.sender_id === msg.sender_id &&
                new Date(next.created_at).getTime() - new Date(msg.created_at).getTime() <
                  3 * 60 * 1000

              // Grouped bubble radii (Instagram DM geometry)
              let radiusClass = "rounded-[18px]"
              if (isMine) {
                if (closeToPrev && closeToNext) {
                  radiusClass = "rounded-[18px] rounded-r-[6px]"
                } else if (closeToPrev) {
                  radiusClass = "rounded-[18px] rounded-tr-[6px]"
                } else if (closeToNext) {
                  radiusClass = "rounded-[18px] rounded-br-[6px]"
                }
              } else {
                if (closeToPrev && closeToNext) {
                  radiusClass = "rounded-[18px] rounded-l-[6px]"
                } else if (closeToPrev) {
                  radiusClass = "rounded-[18px] rounded-tl-[6px]"
                } else if (closeToNext) {
                  radiusClass = "rounded-[18px] rounded-bl-[6px]"
                }
              }

              // Aggregate reactions by emoji
              const reactionGroups = []
              if (msg.reactions && msg.reactions.length > 0) {
                const map = new Map()
                for (const r of msg.reactions) {
                  const entry = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false }
                  entry.count += 1
                  if (r.user_id === currentUser.id) entry.mine = true
                  map.set(r.emoji, entry)
                }
                reactionGroups.push(...map.values())
              }

              const isHeartOnly = !msg.deleted_at && msg.message_type === "heart"
              const isHighlighted = highlightedMessageId === msg.id

              return (
                <div key={msg.id}>
                  {showDateDivider && (
                    <div className="my-5 flex items-center justify-center">
                      <span
                        className="text-[11.5px] font-mono tabular-nums"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        {formatDateDivider(msg.created_at)}
                      </span>
                    </div>
                  )}

                  <div
                    ref={(el) => {
                      if (el) messageRefs.current.set(msg.id, el)
                      else messageRefs.current.delete(msg.id)
                    }}
                    className={`group animate-msg-in flex items-end gap-2 transition-shadow rounded-[14px] ${
                      isMine ? "justify-end" : "justify-start"
                    } ${closeToPrev ? "mt-[3px]" : "mt-3"} ${
                      reactionGroups.length > 0 ? "mb-3.5" : ""
                    } ${isHighlighted ? "ring-2 ring-[var(--accent)]" : ""}`}
                  >
                    {/* Incoming avatar slot (shown on last message of cluster) */}
                    {!isMine && (
                      <div className="w-7 shrink-0 flex items-end">
                        {!closeToNext && <Avatar profile={msg.sender} size="xs" />}
                      </div>
                    )}

                    {/* Action toolbar (left side for outgoing) */}
                    {isMine && !msg.deleted_at && (
                      <div className="relative flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity self-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenReactionForId((cur) => (cur === msg.id ? null : msg.id))
                          }}
                          aria-label="React to message"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <SmilePlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(msg)
                            textareaRef.current?.focus()
                          }}
                          aria-label="Reply to message"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUnsendMessage(msg.id)}
                          aria-label="Unsend message"
                          title="Unsend"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center hover:text-[var(--danger)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        {openReactionForId === msg.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="animate-origin-in absolute bottom-9 right-0 z-20 flex items-center gap-1 px-2 py-1.5 rounded-full"
                            style={{
                              backgroundColor: "var(--surface)",
                              border: "1px solid var(--border)",
                              boxShadow: "var(--shadow-popover)",
                            }}
                          >
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  onToggleReaction(msg.id, emoji)
                                  setOpenReactionForId(null)
                                }}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[15px] transition-transform hover:scale-125"
                                aria-label={`React with ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bubble Column */}
                    <div
                      className={`max-w-[74%] sm:max-w-[66%] flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      {/* Sender handle in group chats */}
                      {!isMine && conversation.is_group && !closeToPrev && (
                        <span
                          className="text-[11px] font-mono mb-1 ml-1"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          @{msg.sender?.username || "member"}
                        </span>
                      )}

                      {/* Reply quote reference */}
                      {msg.reply_to && !msg.deleted_at && (
                        <button
                          type="button"
                          onClick={() => jumpToMessage(msg.reply_to.id)}
                          className="mb-1 px-2.5 py-1.5 rounded-[12px] text-left text-[12px] max-w-full truncate transition-opacity hover:opacity-80"
                          style={{
                            backgroundColor: "var(--surface-subtle)",
                            color: "var(--text-secondary)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          <span className="font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                            @{msg.reply_to.sender_username}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>
                            {msg.reply_to.deleted_at
                              ? "Unsent message"
                              : msg.reply_to.message_type === "heart"
                              ? "❤️"
                              : msg.reply_to.body}
                          </span>
                        </button>
                      )}

                      {/* Message surface */}
                      <div className="relative">
                        {msg.deleted_at ? (
                          <div
                            className={`px-3.5 py-2 text-[13px] italic ${radiusClass}`}
                            style={{
                              backgroundColor: "transparent",
                              color: "var(--text-tertiary)",
                              border: "1px dashed var(--border)",
                            }}
                          >
                            Message unsent
                          </div>
                        ) : isHeartOnly ? (
                          <button
                            type="button"
                            onDoubleClick={() => onToggleReaction(msg.id, "❤️")}
                            title={`${formatMessageTime(msg.created_at)} · Double-click to react`}
                            className="py-1 px-1 select-none transition-transform active:scale-95"
                            aria-label="Heart message"
                          >
                            <Heart className="w-10 h-10 fill-rose-500 text-rose-500" />
                          </button>
                        ) : (
                          <div
                            onDoubleClick={() => onToggleReaction(msg.id, "❤️")}
                            title={`${formatMessageTime(msg.created_at)} · Double-click to react`}
                            className={`px-3.5 py-2 text-[14px] leading-[1.48] whitespace-pre-wrap break-words select-text cursor-default ${radiusClass}`}
                            style={{
                              backgroundColor: isMine
                                ? "var(--bubble-out)"
                                : "var(--bubble-in)",
                              color: isMine
                                ? "var(--bubble-out-fg)"
                                : "var(--bubble-in-fg)",
                            }}
                          >
                            {msg.body}
                          </div>
                        )}

                        {/* Reactions pill cluster anchored on bubble corner */}
                        {reactionGroups.length > 0 && (
                          <div
                            className={`absolute -bottom-3 ${
                              isMine ? "left-2" : "right-2"
                            } flex items-center gap-1`}
                          >
                            {reactionGroups.map((rg) => (
                              <button
                                key={rg.emoji}
                                type="button"
                                onClick={() => onToggleReaction(msg.id, rg.emoji)}
                                className="animate-pop h-5 px-1.5 rounded-full text-[11px] flex items-center gap-0.5 transition-transform hover:scale-105"
                                style={{
                                  backgroundColor: rg.mine
                                    ? "var(--accent-soft)"
                                    : "var(--surface)",
                                  border: rg.mine
                                    ? "1px solid var(--accent)"
                                    : "1px solid var(--border)",
                                  color: "var(--text)",
                                  boxShadow: "var(--shadow-soft)",
                                }}
                                aria-label={`Toggle ${rg.emoji} reaction`}
                              >
                                <span>{rg.emoji}</span>
                                {rg.count > 1 && (
                                  <span className="font-mono text-[10px] tabular-nums">
                                    {rg.count}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action toolbar (right side for incoming) */}
                    {!isMine && !msg.deleted_at && (
                      <div className="relative flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity self-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenReactionForId((cur) => (cur === msg.id ? null : msg.id))
                          }}
                          aria-label="React to message"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <SmilePlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(msg)
                            textareaRef.current?.focus()
                          }}
                          aria-label="Reply to message"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>

                        {openReactionForId === msg.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="animate-origin-in absolute bottom-9 left-0 z-20 flex items-center gap-1 px-2 py-1.5 rounded-full"
                            style={{
                              backgroundColor: "var(--surface)",
                              border: "1px solid var(--border)",
                              boxShadow: "var(--shadow-popover)",
                            }}
                          >
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  onToggleReaction(msg.id, emoji)
                                  setOpenReactionForId(null)
                                }}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[15px] transition-transform hover:scale-125"
                                aria-label={`React with ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Read receipt directly beneath latest outgoing message */}
                  {lastOutgoingMsg?.id === msg.id && seenByPeers.length > 0 && (
                    <div className="flex justify-end mt-1.5 pr-1">
                      <span
                        className="text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        {conversation.is_group
                          ? `Seen by ${seenByPeers.map((p) => `@${p.username}`).join(", ")}`
                          : `Seen · ${formatMessageTime(msg.created_at)}`}
                      </span>
                    </div>
                  )}
                </div>
              )
            })}

            {/* Live typing indicator */}
            {typingUsers.length > 0 && (
              <div className="animate-msg-in flex items-end gap-2 mt-3">
                <div className="w-7 shrink-0" />
                <div className="flex flex-col items-start gap-1">
                  <div
                    className="px-3.5 py-2.5 rounded-[18px] rounded-bl-[6px] inline-flex items-center gap-1"
                    style={{ backgroundColor: "var(--bubble-in)" }}
                    aria-live="polite"
                  >
                    <span
                      className="typing-dot w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: "var(--text-secondary)" }}
                    />
                    <span
                      className="typing-dot w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: "var(--text-secondary)" }}
                    />
                    <span
                      className="typing-dot w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: "var(--text-secondary)" }}
                    />
                  </div>
                  <span
                    className="text-[11px] font-mono ml-1"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {typingUsers.map((t) => `@${t.username}`).join(", ")} typing
                  </span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} className="h-2" />
          </div>
        )}
      </div>

      {/* Composer Footer */}
      <footer
        className="px-4 md:px-6 py-3 shrink-0"
        style={{
          backgroundColor: "var(--surface)",
          borderTop: "1px solid var(--border-subtle)",
        }}
      >
        <div className="max-w-[780px] mx-auto">
          {/* Active reply banner */}
          {replyTarget && (
            <div
              className="animate-origin-in mb-2 px-3.5 py-2 rounded-[12px] flex items-center justify-between gap-3"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                  Replying to{" "}
                  <span className="font-mono font-medium" style={{ color: "var(--text)" }}>
                    @{replyTarget.sender?.username || "message"}
                  </span>
                </div>
                <div
                  className="text-[12.5px] truncate mt-0.5"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {replyTarget.message_type === "heart" ? "❤️" : replyTarget.body}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Cancel reply"
                className="relay-icon-btn w-7 h-7 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Input pill container */}
          <div className="relative">
            {showEmojiTray && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-origin-in absolute bottom-14 left-0 z-20 p-2 rounded-[16px] grid grid-cols-6 gap-1"
                style={{
                  backgroundColor: "var(--surface)",
                  border: "1px solid var(--border)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {COMPOSER_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      handleDraftChange(`${draft}${emoji}`)
                      textareaRef.current?.focus()
                    }}
                    className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[18px] transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <div
              className="flex items-end gap-2 px-2 py-1.5 rounded-[22px] transition-colors"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border)",
              }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowEmojiTray((v) => !v)
                }}
                aria-label="Insert emoji"
                className="relay-icon-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              >
                <Smile className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={2000}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={`Message ${display.title}…`}
                aria-label="Message input"
                className="flex-1 bg-transparent resize-none border-0 focus:outline-none py-2 text-[14px] leading-[1.4] max-h-28"
                style={{ color: "var(--text)" }}
              />

              {draft.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={submitTextMessage}
                  disabled={sending}
                  aria-label="Send message"
                  className="relay-btn-primary h-9 px-4 text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  <span>Send</span>
                  <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={submitQuickHeart}
                  disabled={sending}
                  aria-label="Send heart"
                  title="Send heart"
                  className="relay-icon-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:text-rose-500"
                >
                  <Heart className="w-[19px] h-[19px]" strokeWidth={1.8} />
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}
