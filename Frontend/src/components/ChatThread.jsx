import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileText,
  FileVideo,
  Heart,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  PanelRight,
  Paperclip,
  Reply,
  Share2,
  Smile,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react"
import Avatar from "./Avatar.jsx"
import ThinkingOrbsLoader from "./ThinkingOrbsLoader.jsx"
import {
  formatDateDivider,
  formatMessageTime,
  formatRelativeLastSeen,
  getConversationDisplay,
  isSameDay,
} from "../utils/formatters.js"
import {
  formatBytes,
  getAttachmentDownloadUrl,
  getAttachmentKind,
  getFileExtension,
  getMessagePreviewText,
  isRelativeLegacyUploadUrl,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_LABEL,
  parseMessageAttachment,
  parseSharedChecklist,
} from "../utils/attachments.js"
import { downloadChecklistText, getWhatsAppShareUrl } from "../utils/checklists.js"

const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"]
const COMPOSER_EMOJIS = ["😊", "😂", "❤️", "🔥", "👏", "🙌", "✨", "👀", "💯", "🎉", "👍", "🙏"]

function pickFileIcon(mime = "", ext = "") {
  const lowerMime = String(mime || "").toLowerCase()
  const lowerExt = String(ext || "").toLowerCase()
  if (lowerMime.startsWith("image/")) return FileImage
  if (lowerMime.startsWith("video/")) return FileVideo
  if (lowerMime.startsWith("audio/")) return FileAudio
  if (
    lowerMime.includes("zip") ||
    lowerMime.includes("tar") ||
    lowerMime.includes("rar") ||
    lowerMime.includes("7z") ||
    ["zip", "rar", "7z", "tar", "gz"].includes(lowerExt)
  ) {
    return FileArchive
  }
  if (
    lowerMime.includes("json") ||
    lowerMime.includes("javascript") ||
    lowerMime.includes("xml") ||
    ["js", "jsx", "ts", "tsx", "py", "json", "css", "html", "sql", "md", "yml"].includes(lowerExt)
  ) {
    return FileCode
  }
  if (
    lowerMime.includes("pdf") ||
    lowerMime.startsWith("text/") ||
    lowerMime.includes("word") ||
    lowerMime.includes("document") ||
    ["pdf", "doc", "docx", "txt", "csv", "rtf"].includes(lowerExt)
  ) {
    return FileText
  }
  return FileIcon
}

function ImageAttachmentPreview({ attachment, isMine, onOpenLightbox }) {
  const [failed, setFailed] = useState(false)
  const downloadHref = getAttachmentDownloadUrl(attachment)

  if (failed) {
    const isExpiredPreview = isRelativeLegacyUploadUrl(attachment.url)
    return isExpiredPreview ? (
      <div
        className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px]"
        style={{
          backgroundColor: isMine ? "rgba(255,255,255,0.1)" : "var(--surface)",
          color: isMine ? "var(--bubble-out-fg)" : "var(--text-secondary)",
        }}
      >
        <FileImage className="w-4 h-4 shrink-0 opacity-75" />
        <div className="min-w-0">
          <div className="text-[12.5px] font-medium truncate">{attachment.name}</div>
          <div className="text-[11px] opacity-75">
            Sent before cloud storage — re-send file
          </div>
        </div>
      </div>
    ) : (
      <a
        href={downloadHref}
        download={attachment.name}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] transition-opacity hover:opacity-85"
        style={{
          backgroundColor: isMine ? "rgba(255,255,255,0.12)" : "var(--surface)",
          color: isMine ? "var(--bubble-out-fg)" : "var(--text)",
        }}
      >
        <FileImage className="w-4 h-4 shrink-0" />
        <span className="text-[12.5px] font-medium truncate">{attachment.name}</span>
        <Download className="w-3.5 h-3.5 shrink-0 ml-auto" />
      </a>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox(attachment)}
      className="block overflow-hidden rounded-[12px] text-left focus-visible:outline-none"
      aria-label={`View image ${attachment.name}`}
    >
      <img
        src={attachment.url}
        alt={attachment.name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-h-[280px] max-w-full w-auto object-cover rounded-[12px] block"
        loading="lazy"
      />
    </button>
  )
}

function MessageAttachmentContent({ attachment, isMine, onOpenLightbox }) {
  const Icon = pickFileIcon(attachment.mime, attachment.ext)
  const downloadHref = getAttachmentDownloadUrl(attachment)

  return (
    <div className="space-y-1.5 min-w-[200px] max-w-[320px]">
      {attachment.kind === "image" && (
        <ImageAttachmentPreview
          attachment={attachment}
          isMine={isMine}
          onOpenLightbox={onOpenLightbox}
        />
      )}

      {attachment.kind === "video" && (
        <video
          src={attachment.url}
          controls
          preload="metadata"
          className="max-h-[260px] w-full rounded-[12px] bg-black"
        />
      )}

      {attachment.kind === "audio" && (
        <div
          className="p-2.5 rounded-[12px] space-y-2"
          style={{
            backgroundColor: isMine ? "rgba(255,255,255,0.12)" : "var(--surface)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileAudio className="w-4 h-4 shrink-0" />
            <span className="text-[12.5px] font-medium truncate">{attachment.name}</span>
          </div>
          <audio src={attachment.url} controls preload="metadata" className="w-full h-8" />
        </div>
      )}

      {attachment.kind === "file" && (
        <a
          href={downloadHref}
          download={attachment.name}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 px-3 py-2.5 rounded-[12px] transition-opacity hover:opacity-85"
          style={{
            backgroundColor: isMine ? "rgba(255,255,255,0.12)" : "var(--surface)",
            border: isMine
              ? "1px solid rgba(255,255,255,0.16)"
              : "1px solid var(--border-subtle)",
            color: isMine ? "var(--bubble-out-fg)" : "var(--text)",
          }}
        >
          <div
            className="w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: isMine ? "rgba(255,255,255,0.14)" : "var(--surface-subtle)",
            }}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium truncate">{attachment.name}</div>
            <div
              className="text-[11px] font-mono tabular-nums mt-0.5 flex items-center gap-1.5"
              style={{
                color: isMine ? "rgba(255,255,255,0.75)" : "var(--text-tertiary)",
              }}
            >
              <span>{attachment.ext}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(attachment.size)}</span>
            </div>
          </div>
          <Download className="w-4 h-4 shrink-0 opacity-80" />
        </a>
      )}

      {attachment.kind !== "file" && (
        <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] font-mono tabular-nums opacity-75">
          <span className="truncate">{attachment.name}</span>
          <a
            href={downloadHref}
            download={attachment.name}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 shrink-0 hover:underline"
            style={{ color: "inherit" }}
          >
            <span>{formatBytes(attachment.size)}</span>
            <Download className="w-3 h-3" />
          </a>
        </div>
      )}

      {attachment.caption && (
        <div className="text-[14px] leading-[1.48] whitespace-pre-wrap break-words pt-0.5">
          {attachment.caption}
        </div>
      )}
    </div>
  )
}

function SharedChecklistBubble({ checklist, isMine, onSaveSharedChecklist }) {
  const [localItems, setLocalItems] = useState(() => checklist.items)
  const doneCount = localItems.filter((i) => i.checked).length
  const totalCount = localItems.length
  const listForExport = { title: checklist.title, items: localItems }

  function toggleLocal(idx) {
    setLocalItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, checked: !item.checked } : item))
    )
  }

  return (
    <div className="min-w-[230px] max-w-[320px] space-y-2.5 p-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ListChecks className="w-4 h-4 shrink-0" />
          <span className="font-heading font-semibold text-[13.5px] truncate">
            {checklist.title}
          </span>
        </div>
        <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
          {doneCount}/{totalCount}
        </span>
      </div>

      <div className="space-y-1.5">
        {localItems.slice(0, 8).map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => toggleLocal(idx)}
            className="w-full flex items-center gap-2 text-left text-[13px] transition-opacity hover:opacity-85"
          >
            <span
              className={`w-4 h-4 rounded-[5px] flex items-center justify-center shrink-0 ${
                item.checked ? "animate-check-bounce" : ""
              }`}
              style={{
                backgroundColor: item.checked
                  ? isMine
                    ? "rgba(255,255,255,0.92)"
                    : "var(--accent)"
                  : "transparent",
                border: item.checked
                  ? "none"
                  : isMine
                  ? "1.5px solid rgba(255,255,255,0.45)"
                  : "1.5px solid var(--border)",
              }}
            >
              {item.checked && (
                <svg
                  className="w-3 h-3"
                  viewBox="0 0 16 16"
                  fill="none"
                  style={{ color: isMine ? "var(--bubble-out)" : "#ffffff" }}
                  aria-hidden="true"
                >
                  <path
                    d="M3.2 8.4L6.5 11.6L12.8 4.6"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-check-stroke"
                  />
                </svg>
              )}
            </span>
            <span
              className="truncate flex-1"
              style={{
                textDecoration: item.checked ? "line-through" : "none",
                opacity: item.checked ? 0.6 : 1,
              }}
            >
              {item.title}
              {item.qty > 1 ? ` ×${item.qty}` : ""}
            </span>
          </button>
        ))}
        {localItems.length > 8 && (
          <div className="text-[11px] font-mono opacity-70">
            +{localItems.length - 8} more items
          </div>
        )}
      </div>

      <div
        className="pt-2 flex items-center justify-between gap-2 text-[11.5px] font-medium"
        style={{
          borderTop: isMine
            ? "1px solid rgba(255,255,255,0.16)"
            : "1px solid var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => onSaveSharedChecklist?.(listForExport)}
          className="hover:underline whitespace-nowrap"
        >
          Save to Lists
        </button>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={getWhatsAppShareUrl(listForExport)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:underline whitespace-nowrap"
            style={{ color: "inherit" }}
          >
            <Share2 className="w-3 h-3" />
            <span>WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={() => downloadChecklistText(listForExport)}
            className="inline-flex items-center gap-1 hover:underline whitespace-nowrap"
          >
            <Download className="w-3 h-3" />
            <span>.txt</span>
          </button>
        </div>
      </div>
    </div>
  )
}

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
  onSendAttachment,
  onSaveSharedChecklist,
  onUnsendMessage,
  onToggleReaction,
  onTypingChange,
  onOpenCompose,
  onNotify,
}) {
  const [draft, setDraft] = useState("")
  const [replyTarget, setReplyTarget] = useState(null)
  const [openReactionForId, setOpenReactionForId] = useState(null)
  const [showEmojiTray, setShowEmojiTray] = useState(false)
  const [sending, setSending] = useState(false)
  const [pendingFile, setPendingFile] = useState(null)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState("")
  const [fileError, setFileError] = useState("")
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [lightboxAttachment, setLightboxAttachment] = useState(null)
  const [copiedMsgId, setCopiedMsgId] = useState(null)
  const [showScrollDown, setShowScrollDown] = useState(false)

  const streamRef = useRef(null)
  const scrollEndRef = useRef(null)
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const isTypingSentRef = useRef(false)
  const messageRefs = useRef(new Map())

  const display = useMemo(
    () => getConversationDisplay(conversation, currentUser.id),
    [conversation, currentUser.id]
  )

  // Manage local Object URL for pending image preview
  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl("")
      return
    }
    if (getAttachmentKind(pendingFile.type) === "image") {
      const objUrl = URL.createObjectURL(pendingFile)
      setPendingPreviewUrl(objUrl)
      return () => URL.revokeObjectURL(objUrl)
    }
    setPendingPreviewUrl("")
  }, [pendingFile])

  // Reset composer state when switching conversations
  useEffect(() => {
    setReplyTarget(null)
    setOpenReactionForId(null)
    setShowEmojiTray(false)
    setPendingFile(null)
    setFileError("")
    setLightboxAttachment(null)
    setShowScrollDown(false)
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

  // Close popovers on Escape
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") {
        setOpenReactionForId(null)
        setShowEmojiTray(false)
        setLightboxAttachment(null)
      }
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [])

  function stageSelectedFile(file) {
    setFileError("")
    if (!file) return
    if (file.size <= 0) {
      setFileError("Cannot attach an empty file.")
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFileError(
        `"${file.name}" is ${formatBytes(file.size)}. Maximum file size is ${MAX_ATTACHMENT_LABEL}.`
      )
      return
    }
    setPendingFile(file)
    textareaRef.current?.focus()
  }

  function handleFileInputChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file) stageSelectedFile(file)
  }

  function handlePaste(e) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.kind === "file") {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          stageSelectedFile(file)
          return
        }
      }
    }
  }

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

  async function submitMessage() {
    const clean = draft.trim()
    if ((!clean && !pendingFile) || !conversation || sending) return

    setSending(true)
    setFileError("")
    const replyId = replyTarget?.id || null
    const fileToSend = pendingFile

    if (isTypingSentRef.current) {
      isTypingSentRef.current = false
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      onTypingChange(conversation.id, false)
    }

    try {
      if (fileToSend && onSendAttachment) {
        const ok = await onSendAttachment(conversation.id, {
          file: fileToSend,
          caption: clean,
          reply_to_id: replyId,
        })
        if (ok) {
          setPendingFile(null)
          setDraft("")
          setReplyTarget(null)
          setShowEmojiTray(false)
        }
      } else if (clean) {
        const ok = await onSendMessage(conversation.id, {
          body: clean,
          message_type: "text",
          reply_to_id: replyId,
        })
        if (ok !== false) {
          setDraft("")
          setReplyTarget(null)
          setShowEmojiTray(false)
        }
      }
    } finally {
      setSending(false)
      textareaRef.current?.focus()
    }
  }

  async function handleCopyMessage(msg, attachment) {
    const textToCopy = attachment
      ? attachment.caption
        ? `${attachment.caption}\n${attachment.url}`
        : attachment.url
      : msg.body || ""
    if (!textToCopy) return
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopiedMsgId(msg.id)
      onNotify?.("Copied to clipboard")
      setTimeout(() => {
        setCopiedMsgId((cur) => (cur === msg.id ? null : cur))
      }, 1600)
    } catch {
      onNotify?.("Could not copy message")
    }
  }

  function handleStreamScroll(e) {
    const el = e.currentTarget
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollDown(distanceFromBottom > 180)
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
      submitMessage()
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
          className="mt-1.5 text-[13.5px] max-w-[320px] leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          Select a thread from your inbox or start a new conversation with any{" "}
          <span className="font-mono">@username</span>. Share text, reactions, or any file up to{" "}
          <span className="font-mono tabular-nums">{MAX_ATTACHMENT_LABEL}</span>.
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

  const canSend = draft.trim().length > 0 || Boolean(pendingFile)
  const PendingIcon = pendingFile
    ? pickFileIcon(pendingFile.type, getFileExtension(pendingFile.name))
    : FileIcon

  return (
    <main
      className="flex-1 h-full flex flex-col min-w-0 relative"
      style={{ backgroundColor: "var(--bg)" }}
      onClick={() => {
        if (openReactionForId) setOpenReactionForId(null)
        if (showEmojiTray) setShowEmojiTray(false)
      }}
      onDragOver={(e) => {
        e.preventDefault()
        if (!isDraggingFile) setIsDraggingFile(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setIsDraggingFile(false)
        const droppedFile = e.dataTransfer?.files?.[0]
        if (droppedFile) stageSelectedFile(droppedFile)
      }}
    >
      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div
          className="absolute inset-3 z-30 rounded-[18px] flex flex-col items-center justify-center pointer-events-none"
          style={{
            backgroundColor: "var(--surface)",
            opacity: 0.94,
            border: "2px dashed var(--accent)",
          }}
        >
          <Paperclip className="w-7 h-7 mb-2" style={{ color: "var(--accent)" }} />
          <div className="font-heading font-semibold text-[15px]">Drop file to attach</div>
          <div
            className="text-[12.5px] mt-1 font-mono tabular-nums"
            style={{ color: "var(--text-secondary)" }}
          >
            Any format · up to {MAX_ATTACHMENT_LABEL}
          </div>
        </div>
      )}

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
      <div
        ref={streamRef}
        onScroll={handleStreamScroll}
        className="flex-1 overflow-y-auto px-4 md:px-6 py-5"
      >
        {loadingMessages ? (
          <div className="h-full flex items-center justify-center">
            <ThinkingOrbsLoader compact label="Loading conversation…" />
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
              const attachment = !msg.deleted_at ? parseMessageAttachment(msg.body) : null
              const sharedChecklist =
                !msg.deleted_at && !attachment ? parseSharedChecklist(msg.body) : null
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
                          title="Reply"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {!isHeartOnly && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg, attachment)}
                            aria-label="Copy message"
                            title="Copy"
                            className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="w-3.5 h-3.5" style={{ color: "var(--online)" }} />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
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
                              : getMessagePreviewText(msg.reply_to)}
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
                        ) : attachment ? (
                          <div
                            onDoubleClick={() => onToggleReaction(msg.id, "❤️")}
                            title={`${formatMessageTime(msg.created_at)} · Double-click to react`}
                            className={`p-2 ${radiusClass}`}
                            style={{
                              backgroundColor: isMine
                                ? "var(--bubble-out)"
                                : "var(--bubble-in)",
                              color: isMine
                                ? "var(--bubble-out-fg)"
                                : "var(--bubble-in-fg)",
                            }}
                          >
                            <MessageAttachmentContent
                              attachment={attachment}
                              isMine={isMine}
                              onOpenLightbox={setLightboxAttachment}
                            />
                          </div>
                        ) : sharedChecklist ? (
                          <div
                            onDoubleClick={() => onToggleReaction(msg.id, "❤️")}
                            title={`${formatMessageTime(msg.created_at)} · Double-click to react`}
                            className={`px-3 py-2.5 ${radiusClass}`}
                            style={{
                              backgroundColor: isMine
                                ? "var(--bubble-out)"
                                : "var(--bubble-in)",
                              color: isMine
                                ? "var(--bubble-out-fg)"
                                : "var(--bubble-in-fg)",
                            }}
                          >
                            <SharedChecklistBubble
                              checklist={sharedChecklist}
                              isMine={isMine}
                              onSaveSharedChecklist={onSaveSharedChecklist}
                            />
                          </div>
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
                          title="Reply"
                          className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {!isHeartOnly && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg, attachment)}
                            aria-label="Copy message"
                            title="Copy"
                            className="relay-icon-btn w-7 h-7 flex items-center justify-center"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="w-3.5 h-3.5" style={{ color: "var(--online)" }} />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}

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

      {/* Floating Jump-to-Latest button when scrolled up */}
      {showScrollDown && (
        <button
          type="button"
          onClick={() =>
            scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
          }
          aria-label="Jump to latest messages"
          className="animate-origin-in absolute bottom-20 right-5 z-20 h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium transition-transform hover:scale-105"
          style={{
            backgroundColor: "var(--surface)",
            color: "var(--text)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>Latest</span>
        </button>
      )}

      {/* Composer Footer */}
      <footer
        className="px-4 md:px-6 py-3 shrink-0"
        style={{
          backgroundColor: "var(--surface)",
          borderTop: "1px solid var(--border-subtle)",
        }}
      >
        <div className="max-w-[780px] mx-auto">
          {/* File size / validation error banner */}
          {fileError && (
            <div
              role="alert"
              className="animate-origin-in mb-2 px-3.5 py-2 rounded-[12px] flex items-center justify-between gap-3 text-[12.5px]"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <span>{fileError}</span>
              <button
                type="button"
                onClick={() => setFileError("")}
                aria-label="Dismiss file error"
                className="w-6 h-6 flex items-center justify-center rounded-full shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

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
                  {getMessagePreviewText(replyTarget)}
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

          {/* Staged file attachment preview */}
          {pendingFile && (
            <div
              className="animate-origin-in mb-2 px-3 py-2 rounded-[12px] flex items-center justify-between gap-3"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {pendingPreviewUrl ? (
                  <img
                    src={pendingPreviewUrl}
                    alt={pendingFile.name}
                    className="w-10 h-10 rounded-[8px] object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--surface)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <PendingIcon className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate">{pendingFile.name}</div>
                  <div
                    className="text-[11.5px] font-mono tabular-nums flex items-center gap-1.5"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <span>{getFileExtension(pendingFile.name)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(pendingFile.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Max {MAX_ATTACHMENT_LABEL}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingFile(null)}
                disabled={sending}
                aria-label="Remove attachment"
                className="relay-icon-btn w-7 h-7 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Input container */}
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

            <input
              ref={fileInputRef}
              type="file"
              accept="*/*"
              onChange={handleFileInputChange}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />

            <div
              className="flex items-end gap-1.5 px-2 py-1.5 rounded-[22px] transition-colors"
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

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                aria-label={`Attach any file up to ${MAX_ATTACHMENT_LABEL}`}
                title={`Attach any file (max ${MAX_ATTACHMENT_LABEL})`}
                className="relay-icon-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              >
                <Paperclip className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={2000}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                placeholder={
                  pendingFile
                    ? "Add a caption (optional)…"
                    : `Message ${display.title}…`
                }
                aria-label="Message input"
                className="flex-1 bg-transparent resize-none border-0 focus:outline-none py-2 text-[14px] leading-[1.4] max-h-28"
                style={{ color: "var(--text)" }}
              />

              {canSend ? (
                <button
                  type="button"
                  onClick={submitMessage}
                  disabled={sending}
                  aria-label="Send message"
                  className="relay-btn-primary h-9 px-4 text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  {sending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{pendingFile ? "Uploading" : "Sending"}</span>
                    </>
                  ) : (
                    <>
                      <span>Send</span>
                      <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </>
                  )}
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

      {/* Clean image lightbox viewer */}
      {lightboxAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxAttachment.name}
          onClick={() => setLightboxAttachment(null)}
          className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[86vh] flex flex-col items-center gap-3"
          >
            <img
              src={lightboxAttachment.url}
              alt={lightboxAttachment.name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[76vh] rounded-[14px] object-contain"
            />
            <div className="flex items-center gap-4 text-[12.5px] text-white/85 font-mono tabular-nums">
              <span className="truncate max-w-[260px]">{lightboxAttachment.name}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(lightboxAttachment.size)}</span>
              <a
                href={getAttachmentDownloadUrl(lightboxAttachment)}
                download={lightboxAttachment.name}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-white hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxAttachment(null)}
                aria-label="Close preview"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
