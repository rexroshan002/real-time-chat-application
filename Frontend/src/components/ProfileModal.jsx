import { useEffect, useState } from "react"
import { Loader2, LogOut, X } from "lucide-react"
import Avatar from "./Avatar.jsx"
import ThemeSwitcher from "./ThemeSwitcher.jsx"
import { AVATAR_TONE_STYLES } from "../utils/formatters.js"

const TONES = Object.keys(AVATAR_TONE_STYLES)

export default function ProfileModal({
  profile,
  onClose,
  onSaveProfile,
  onSignOut,
}) {
  const [fullName, setFullName] = useState(profile.full_name || "")
  const [username, setUsername] = useState(profile.username || "")
  const [bio, setBio] = useState(profile.bio || "")
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || "")
  const [avatarTone, setAvatarTone] = useState(profile.avatar_tone || "ink")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setSaving(true)
    try {
      await onSaveProfile({
        full_name: fullName,
        username,
        bio,
        avatar_url: avatarUrl,
        avatar_tone: avatarTone,
      })
      onClose()
    } catch (err) {
      setError(err?.message || "Could not update profile.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-backdrop-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div
        className="w-full max-w-[440px] rounded-[18px] overflow-hidden animate-modal-in"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-14 px-5 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <h2 id="profile-modal-title" className="font-heading font-semibold text-[15px]">
            Account & profile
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <Avatar
              profile={{
                ...profile,
                full_name: fullName,
                username,
                avatar_url: avatarUrl,
                avatar_tone: avatarTone,
              }}
              size="xl"
            />
            <div className="min-w-0 flex-1">
              <div className="font-heading font-semibold text-[15px] truncate">
                {fullName || profile.full_name}
              </div>
              <div className="font-mono text-[12.5px] truncate" style={{ color: "var(--text-tertiary)" }}>
                @{username || profile.username}
              </div>
              <div className="flex items-center gap-2 mt-2.5">
                {TONES.map((t) => {
                  const active = avatarTone === t
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAvatarTone(t)}
                      aria-label={`Use ${t} tone`}
                      className="w-5 h-5 rounded-full transition-transform"
                      style={{
                        backgroundColor: AVATAR_TONE_STYLES[t].bg,
                        transform: active ? "scale(1.15)" : "scale(1)",
                        boxShadow: active
                          ? "0 0 0 2px var(--surface), 0 0 0 4px var(--accent)"
                          : "none",
                      }}
                    />
                  )
                })}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="animate-shake px-3.5 py-2.5 rounded-[10px] text-[12.5px]"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-[12px] font-medium mb-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                Display name
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                maxLength={60}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="relay-input w-full h-10 px-3 text-[13.5px]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-username"
                className="block text-[12px] font-medium mb-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                Username
              </label>
              <div className="relative">
                <span
                  className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[12.5px]"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  @
                </span>
                <input
                  id="profile-username"
                  type="text"
                  required
                  maxLength={24}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""))
                  }
                  className="relay-input w-full h-10 pl-7 pr-3 font-mono text-[13px]"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="profile-bio"
                className="text-[12px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Bio
              </label>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-tertiary)" }}
              >
                {bio.length}/160
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={2}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A short line about you"
              className="relay-input w-full px-3 py-2 text-[13.5px] resize-none"
            />
          </div>

          <div>
            <label
              htmlFor="profile-avatar-url"
              className="block text-[12px] font-medium mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Avatar image URL <span style={{ color: "var(--text-tertiary)" }}>(optional)</span>
            </label>
            <input
              id="profile-avatar-url"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://…"
              className="relay-input w-full h-10 px-3 text-[13px]"
            />
          </div>

          <div
            className="pt-3 flex items-center justify-between"
            style={{ borderTop: "1px solid var(--border-subtle)" }}
          >
            <span className="text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
              Appearance
            </span>
            <ThemeSwitcher />
          </div>

          <div
            className="pt-4 flex items-center justify-between gap-2"
            style={{ borderTop: "1px solid var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={onSignOut}
              className="relay-icon-btn h-9 px-3 inline-flex items-center gap-1.5 text-[13px] font-medium"
              style={{ color: "var(--danger)" }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="relay-btn-secondary h-9 px-4 text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="relay-btn-primary h-9 px-5 text-[13px] font-medium inline-flex items-center gap-2"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
