export function getInitials(name, username) {
  const source = (name || username || "?").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export function formatInboxTime(iso) {
  if (!iso) return ""
  const date = new Date(iso)
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return "now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay < 7) return `${diffDay}d`
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

export function formatMessageTime(iso) {
  if (!iso) return ""
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  })
}

export function formatDateDivider(iso) {
  if (!iso) return ""
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)

  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  if (sameDay(d, today)) return "Today"
  if (sameDay(d, yesterday)) return "Yesterday"
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
}

export function formatRelativeLastSeen(iso) {
  if (!iso) return "Offline"
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMin < 2) return "Active recently"
  if (diffMin < 60) return `Active ${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `Active ${diffHr}h ago`
  return "Offline"
}

export function isSameDay(aIso, bIso) {
  if (!aIso || !bIso) return false
  const a = new Date(aIso)
  const b = new Date(bIso)
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function isNoteActive(profile) {
  if (!profile?.status_note || !profile?.status_note_updated_at) return false
  const ageMs = Date.now() - new Date(profile.status_note_updated_at).getTime()
  return ageMs < 24 * 60 * 60 * 1000
}

export function getConversationDisplay(conversation, currentUserId) {
  if (!conversation) {
    return { title: "", subtitle: "", otherProfile: null, members: [] }
  }
  const members = (conversation.participants || []).map((p) => p.profile).filter(Boolean)
  const others = members.filter((p) => p.id !== currentUserId)

  if (conversation.is_group) {
    const title =
      conversation.title ||
      others
        .slice(0, 3)
        .map((p) => p.full_name.split(" ")[0])
        .join(", ") ||
      "Group chat"
    return {
      title,
      subtitle: `${members.length} members`,
      otherProfile: others[0] || members[0] || null,
      members,
      others,
    }
  }

  const peer = others[0] || members[0] || null
  return {
    title: peer?.full_name || "Direct message",
    subtitle: peer ? `@${peer.username}` : "",
    otherProfile: peer,
    members,
    others,
  }
}

export const AVATAR_TONE_STYLES = {
  ink: { bg: "#17181C", fg: "#FFFFFF" },
  blue: { bg: "#0053E3", fg: "#FFFFFF" },
  slate: { bg: "#334155", fg: "#FFFFFF" },
  stone: { bg: "#57534E", fg: "#FFFFFF" },
  zinc: { bg: "#3F3F46", fg: "#FFFFFF" },
  indigo: { bg: "#3730A3", fg: "#FFFFFF" },
}
