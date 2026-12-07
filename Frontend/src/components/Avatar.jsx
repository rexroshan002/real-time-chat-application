import { useState } from "react"
import { AVATAR_TONE_STYLES, getInitials } from "../utils/formatters.js"

const SIZE_MAP = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-[11px]",
  md: "w-10 h-10 text-xs",
  lg: "w-12 h-12 text-sm",
  xl: "w-16 h-16 text-lg",
}

const DOT_MAP = {
  xs: "w-2 h-2 border",
  sm: "w-2.5 h-2.5 border-[1.5px]",
  md: "w-3 h-3 border-2",
  lg: "w-3.5 h-3.5 border-2",
  xl: "w-4 h-4 border-2",
}

export default function Avatar({
  profile,
  profiles = null,
  size = "md",
  isOnline = false,
  showOfflineDot = false,
  className = "",
}) {
  const [imgFailed, setImgFailed] = useState(false)

  // Group dual stacked avatar
  if (Array.isArray(profiles) && profiles.length >= 2) {
    const first = profiles[0]
    const second = profiles[1]
    const boxSize = size === "lg" ? "w-12 h-12" : size === "sm" ? "w-8 h-8" : "w-10 h-10"
    const subSize = size === "lg" ? "w-8 h-8 text-[11px]" : size === "sm" ? "w-5 h-5 text-[9px]" : "w-7 h-7 text-[10px]"
    const toneA = AVATAR_TONE_STYLES[first?.avatar_tone] || AVATAR_TONE_STYLES.ink
    const toneB = AVATAR_TONE_STYLES[second?.avatar_tone] || AVATAR_TONE_STYLES.slate

    return (
      <div className={`relative shrink-0 ${boxSize} ${className}`}>
        <div
          className={`absolute top-0 right-0 rounded-full flex items-center justify-center font-heading font-semibold select-none ${subSize}`}
          style={{
            backgroundColor: toneA.bg,
            color: toneA.fg,
            boxShadow: "0 0 0 2px var(--surface)",
          }}
        >
          {getInitials(first?.full_name, first?.username)}
        </div>
        <div
          className={`absolute bottom-0 left-0 rounded-full flex items-center justify-center font-heading font-semibold select-none ${subSize}`}
          style={{
            backgroundColor: toneB.bg,
            color: toneB.fg,
            boxShadow: "0 0 0 2px var(--surface)",
          }}
        >
          {getInitials(second?.full_name, second?.username)}
        </div>
      </div>
    )
  }

  const tone = AVATAR_TONE_STYLES[profile?.avatar_tone] || AVATAR_TONE_STYLES.ink
  const safeAvatarUrl =
    typeof profile?.avatar_url === "string" && /^https?:\/\//i.test(profile.avatar_url)
      ? profile.avatar_url
      : ""
  const hasValidImg = Boolean(safeAvatarUrl && !imgFailed)

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {hasValidImg ? (
        <img
          src={safeAvatarUrl}
          alt={profile.full_name || profile.username || "User avatar"}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`rounded-full object-cover ${SIZE_MAP[size] || SIZE_MAP.md}`}
          style={{ backgroundColor: "var(--surface-raised)" }}
        />
      ) : (
        <div
          className={`rounded-full flex items-center justify-center font-heading font-semibold select-none tracking-tight ${
            SIZE_MAP[size] || SIZE_MAP.md
          }`}
          style={{ backgroundColor: tone.bg, color: tone.fg }}
          aria-hidden="true"
        >
          {getInitials(profile?.full_name, profile?.username)}
        </div>
      )}
      {isOnline ? (
        <span
          className={`absolute bottom-0 right-0 rounded-full ${DOT_MAP[size] || DOT_MAP.md}`}
          style={{
            backgroundColor: "var(--online)",
            borderColor: "var(--surface)",
          }}
          aria-label="Online"
          title="Online"
        />
      ) : showOfflineDot ? (
        <span
          className={`absolute bottom-0 right-0 rounded-full ${DOT_MAP[size] || DOT_MAP.md}`}
          style={{
            backgroundColor: "var(--border)",
            borderColor: "var(--surface)",
          }}
          aria-label="Offline"
          title="Offline"
        />
      ) : null}
    </div>
  )
}
