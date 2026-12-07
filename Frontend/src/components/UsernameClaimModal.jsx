import { useEffect, useState } from "react"
import { ArrowRight, Check, Loader2, X } from "lucide-react"
import Avatar from "./Avatar.jsx"
import { chatClient } from "../services/chatClient.js"

export default function UsernameClaimModal({ profile, onComplete }) {
  const [username, setUsername] = useState(profile.username || "")
  const [fullName, setFullName] = useState(profile.full_name || "")
  const [bio, setBio] = useState(profile.bio || "")
  const [status, setStatus] = useState({ state: "idle", reason: null })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const cleaned = username.trim().replace(/^@+/, "").toLowerCase()
    if (!cleaned || cleaned === profile.username) {
      setStatus({ state: "idle", reason: null })
      return
    }
    if (!/^[a-z0-9._]{3,24}$/.test(cleaned)) {
      setStatus({
        state: "invalid",
        reason: "3–24 lowercase letters, numbers, dots, or underscores.",
      })
      return
    }
    let cancelled = false
    setStatus({ state: "checking", reason: null })
    const timer = setTimeout(async () => {
      try {
        const res = await chatClient.checkUsername(cleaned)
        if (!cancelled) {
          setStatus({
            state: res.available ? "available" : "taken",
            reason: res.reason || null,
          })
        }
      } catch {
        if (!cancelled) setStatus({ state: "idle", reason: null })
      }
    }, 260)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [username, profile.username])

  async function handleSubmit(e) {
    e.preventDefault()
    if (status.state === "taken" || status.state === "invalid") {
      setError(status.reason || "Pick a valid available username.")
      return
    }
    setError("")
    setSaving(true)
    try {
      const updated = await chatClient.updateProfile({
        username,
        full_name: fullName,
        bio,
      })
      try {
        window.localStorage.setItem(`relay_username_claimed_${updated.id}`, "1")
      } catch {
        // Ignore storage errors in restricted iframes
      }
      onComplete(updated)
    } catch (err) {
      setError(err?.message || "Could not save your username.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-backdrop-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-username-title"
    >
      <div
        className="w-full max-w-[420px] rounded-[18px] p-6 animate-modal-in"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="flex items-center gap-3.5 mb-5">
          <Avatar profile={{ ...profile, full_name: fullName, username }} size="lg" />
          <div>
            <h2 id="claim-username-title" className="font-heading font-semibold text-[17px]">
              Choose your @username
            </h2>
            <p className="text-[12.5px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
              People will search and message you using this handle.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="animate-shake mb-4 px-3.5 py-2.5 rounded-[10px] text-[12.5px]"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="claim-username-input"
              className="block text-[12px] font-medium mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Username
            </label>
            <div className="relative">
              <span
                className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px]"
                style={{ color: "var(--text-tertiary)" }}
              >
                @
              </span>
              <input
                id="claim-username-input"
                type="text"
                autoFocus
                required
                maxLength={24}
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""))
                }
                className="relay-input w-full h-11 pl-7 pr-9 font-mono text-[13.5px]"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {status.state === "checking" && (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    style={{ color: "var(--text-tertiary)" }}
                  />
                )}
                {status.state === "available" && (
                  <Check className="w-4 h-4" style={{ color: "var(--online)" }} />
                )}
                {(status.state === "taken" || status.state === "invalid") && (
                  <X className="w-4 h-4" style={{ color: "var(--danger)" }} />
                )}
              </span>
            </div>
            {status.state !== "idle" && status.state !== "checking" && (
              <p
                className="mt-1.5 text-[12px]"
                style={{
                  color: status.state === "available" ? "var(--online)" : "var(--danger)",
                }}
              >
                {status.state === "available" ? `@${username} is available` : status.reason}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="claim-fullname-input"
              className="block text-[12px] font-medium mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Display name
            </label>
            <input
              id="claim-fullname-input"
              type="text"
              required
              maxLength={60}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="relay-input w-full h-10 px-3.5 text-[13.5px]"
            />
          </div>

          <div>
            <label
              htmlFor="claim-bio-input"
              className="block text-[12px] font-medium mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Bio <span style={{ color: "var(--text-tertiary)" }}>(optional)</span>
            </label>
            <input
              id="claim-bio-input"
              type="text"
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A short line about you"
              className="relay-input w-full h-10 px-3.5 text-[13.5px]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="relay-btn-primary w-full h-11 px-5 text-[14px] font-medium inline-flex items-center justify-center gap-2 mt-1"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>Continue to messages</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
