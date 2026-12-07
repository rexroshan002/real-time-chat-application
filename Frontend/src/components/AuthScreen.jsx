import { useEffect, useState } from "react"
import { ArrowRight, Check, Eye, EyeOff, Heart, Loader2, X } from "lucide-react"
import ThemeSwitcher from "./ThemeSwitcher.jsx"
import { chatClient } from "../services/chatClient.js"
import { AVATAR_TONE_STYLES } from "../utils/formatters.js"

const TONES = Object.keys(AVATAR_TONE_STYLES)

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  )
}

export default function AuthScreen({ onAuthenticated, onNeedsSchemaSetup }) {
  const [mode, setMode] = useState("login") // "login" | "signup"
  const [identifier, setIdentifier] = useState("")
  const [fullName, setFullName] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [bio, setBio] = useState("")
  const [avatarTone, setAvatarTone] = useState("ink")
  const [showPassword, setShowPassword] = useState(false)

  const [usernameStatus, setUsernameStatus] = useState({ state: "idle", reason: null })
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState("")
  const [errorKey, setErrorKey] = useState(0)
  const [confirmationSent, setConfirmationSent] = useState(false)

  useEffect(() => {
    if (mode !== "signup") return
    const cleaned = username.trim().replace(/^@+/, "").toLowerCase()
    if (!cleaned) {
      setUsernameStatus({ state: "idle", reason: null })
      return
    }
    if (!/^[a-z0-9._]{3,24}$/.test(cleaned)) {
      setUsernameStatus({
        state: "invalid",
        reason: "3–24 lowercase letters, numbers, dots, or underscores.",
      })
      return
    }

    let cancelled = false
    setUsernameStatus({ state: "checking", reason: null })
    const timer = setTimeout(async () => {
      try {
        const res = await chatClient.checkUsername(cleaned)
        if (!cancelled) {
          if (res.schemaMissing) {
            setUsernameStatus({ state: "idle", reason: null })
          } else {
            setUsernameStatus({
              state: res.available ? "available" : "taken",
              reason: res.reason || null,
            })
          }
        }
      } catch {
        if (!cancelled) setUsernameStatus({ state: "idle", reason: null })
      }
    }, 280)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [username, mode])

  function triggerError(msg) {
    setError(msg)
    setErrorKey((k) => k + 1)
  }

  async function handleGoogleSignIn() {
    if (googleLoading || submitting) return
    setError("")
    setConfirmationSent(false)
    setGoogleLoading(true)
    try {
      const res = await chatClient.signInWithGoogle()
      if (res.needsSchemaSetup) {
        onNeedsSchemaSetup()
      } else if (res.profile) {
        onAuthenticated(res.profile, { needsUsernameSetup: res.needsUsernameSetup })
      }
    } catch (err) {
      triggerError(err?.message || "Google sign-in failed. Please try again.")
    } finally {
      setGoogleLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setConfirmationSent(false)
    setSubmitting(true)

    try {
      if (mode === "login") {
        const res = await chatClient.signIn({ identifier, password })
        if (res.needsSchemaSetup) {
          onNeedsSchemaSetup()
        } else if (res.profile) {
          onAuthenticated(res.profile)
        }
      } else {
        if (usernameStatus.state === "taken" || usernameStatus.state === "invalid") {
          triggerError(usernameStatus.reason || "Choose a valid, available username.")
          setSubmitting(false)
          return
        }
        const res = await chatClient.signUp({
          full_name: fullName,
          username,
          email,
          password,
          bio,
          avatar_tone: avatarTone,
        })
        if (res.needsEmailConfirmation) {
          setConfirmationSent(true)
        } else if (res.needsSchemaSetup) {
          onNeedsSchemaSetup()
        } else if (res.profile) {
          onAuthenticated(res.profile)
        }
      }
    } catch (err) {
      triggerError(err?.message || "Authentication failed. Check your credentials and try again.")
    } finally {
      setSubmitting(false)
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError("")
    setConfirmationSent(false)
  }

  return (
    <div
      className="h-full w-full flex flex-col overflow-y-auto"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      {/* Minimal top header */}
      <header className="w-full max-w-[1160px] mx-auto px-6 h-16 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span
            className="w-6 h-6 rounded-[7px] flex items-center justify-center font-heading font-bold text-xs"
            style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
            aria-hidden="true"
          >
            R
          </span>
          <span className="font-heading font-semibold text-[15px] tracking-tight">Relay</span>
        </div>
        <ThemeSwitcher />
      </header>

      {/* Main split content */}
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-6 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left: Auth Form */}
        <section className="lg:col-span-5 w-full max-w-[420px] mx-auto lg:mx-0">
          <div className="mb-7">
            <h1 className="font-heading font-semibold text-[32px] leading-[1.12] tracking-[-0.025em] [text-wrap:balance]">
              {mode === "login" ? "Sign in to Relay" : "Claim your @username"}
            </h1>
            <p className="mt-2.5 text-[14px] leading-[1.55]" style={{ color: "var(--text-secondary)" }}>
              {mode === "login"
                ? "Direct messaging built for focus. Sign in with Google, username, or email."
                : "Create your handle for direct messages, group threads, reactions, and live notes."}
            </p>
          </div>

          {/* Segmented mode switch */}
          <div
            className="grid grid-cols-2 p-1 rounded-[12px] mb-5"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="h-9 rounded-[9px] text-[13px] font-medium transition-colors"
              style={{
                backgroundColor: mode === "login" ? "var(--surface)" : "transparent",
                color: mode === "login" ? "var(--text)" : "var(--text-secondary)",
                boxShadow: mode === "login" ? "var(--shadow-soft)" : "none",
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className="h-9 rounded-[9px] text-[13px] font-medium transition-colors"
              style={{
                backgroundColor: mode === "signup" ? "var(--surface)" : "transparent",
                color: mode === "signup" ? "var(--text)" : "var(--text-secondary)",
                boxShadow: mode === "signup" ? "var(--shadow-soft)" : "none",
              }}
            >
              Create account
            </button>
          </div>

          {/* Google OAuth button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || submitting}
            className="w-full h-11 px-4 rounded-full text-[13.5px] font-medium inline-flex items-center justify-center gap-2.5 transition-colors hover:bg-[var(--surface-hover)] active:scale-[0.99] disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              color: "var(--text)",
              border: "1px solid var(--border)",
              boxShadow: "var(--shadow-soft)",
            }}
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <GoogleMark />
            )}
            <span>Continue with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1" style={{ backgroundColor: "var(--border-subtle)" }} />
            <span className="text-[11.5px] font-mono" style={{ color: "var(--text-tertiary)" }}>
              or
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: "var(--border-subtle)" }} />
          </div>

          {confirmationSent && (
            <div
              className="mb-5 px-4 py-3 rounded-[12px] text-[13px] leading-relaxed"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--text)",
                border: "1px solid var(--border-subtle)",
              }}
              role="status"
            >
              Check your inbox to confirm <strong>{email}</strong>, then sign in with{" "}
              <span className="font-mono">@{username.replace(/^@+/, "").toLowerCase()}</span>.
            </div>
          )}

          {error && (
            <div
              key={errorKey}
              role="alert"
              className="animate-shake mb-5 px-3.5 py-2.5 rounded-[12px] text-[13px] flex items-start gap-2"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <X className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "login" ? (
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-[12px] font-medium mb-1.5"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Username or email
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="@maya or maya@studio.dev"
                  className="relay-input w-full h-11 px-3.5 text-[14px]"
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="signup-fullname"
                      className="block text-[12px] font-medium mb-1.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Display name
                    </label>
                    <input
                      id="signup-fullname"
                      type="text"
                      required
                      maxLength={60}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Maya Lin"
                      className="relay-input w-full h-11 px-3.5 text-[14px]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signup-username"
                      className="block text-[12px] font-medium mb-1.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Username
                    </label>
                    <div className="relative">
                      <span
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] select-none"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        @
                      </span>
                      <input
                        id="signup-username"
                        type="text"
                        required
                        maxLength={24}
                        autoComplete="username"
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""))
                        }
                        placeholder="maya.lin"
                        className="relay-input w-full h-11 pl-7 pr-8 font-mono text-[13px]"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2">
                        {usernameStatus.state === "checking" && (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            style={{ color: "var(--text-tertiary)" }}
                          />
                        )}
                        {usernameStatus.state === "available" && (
                          <Check className="w-4 h-4" style={{ color: "var(--online)" }} />
                        )}
                        {(usernameStatus.state === "taken" ||
                          usernameStatus.state === "invalid") && (
                          <X className="w-4 h-4" style={{ color: "var(--danger)" }} />
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {usernameStatus.state !== "idle" && usernameStatus.state !== "checking" && (
                  <p
                    className="text-[12px] -mt-2"
                    style={{
                      color:
                        usernameStatus.state === "available" ? "var(--online)" : "var(--danger)",
                    }}
                  >
                    {usernameStatus.state === "available"
                      ? `@${username} is available`
                      : usernameStatus.reason}
                  </p>
                )}

                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-[12px] font-medium mb-1.5"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Email
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maya@studio.dev"
                    className="relay-input w-full h-11 px-3.5 text-[14px]"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[12px] font-medium mb-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="relay-input w-full h-11 pl-3.5 pr-10 text-[14px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="relay-icon-btn absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === "signup" && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 pt-0.5">
                <div className="sm:col-span-7">
                  <label
                    htmlFor="signup-bio"
                    className="block text-[12px] font-medium mb-1.5"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Short bio <span style={{ color: "var(--text-tertiary)" }}>(optional)</span>
                  </label>
                  <input
                    id="signup-bio"
                    type="text"
                    maxLength={160}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Design systems & coffee"
                    className="relay-input w-full h-10 px-3.5 text-[13px]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <span
                    className="block text-[12px] font-medium mb-1.5"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Avatar tone
                  </span>
                  <div className="flex items-center gap-1.5 h-10">
                    {TONES.map((t) => {
                      const active = avatarTone === t
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setAvatarTone(t)}
                          aria-label={`Select ${t} avatar tone`}
                          aria-pressed={active}
                          className="w-6 h-6 rounded-full flex items-center justify-center transition-transform"
                          style={{
                            backgroundColor: AVATAR_TONE_STYLES[t].bg,
                            transform: active ? "scale(1.12)" : "scale(1)",
                            boxShadow: active
                              ? "0 0 0 2px var(--bg), 0 0 0 4px var(--accent)"
                              : "none",
                          }}
                        />
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="relay-btn-primary w-full h-11 px-5 text-[14px] font-medium inline-flex items-center justify-center gap-2 mt-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{mode === "login" ? "Continue" : "Create account"}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-[12px] leading-relaxed" style={{ color: "var(--text-tertiary)" }}>
            Open a second browser window with another <span className="font-mono">@username</span> to
            message, react, and see typing indicators update in real time.
          </p>
        </section>

        {/* Right: Quiet architectural thread preview */}
        <aside className="hidden lg:block lg:col-span-7">
          <div
            className="rounded-[20px] p-6 transition-colors"
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border-subtle)",
              boxShadow: "var(--shadow-soft)",
            }}
          >
            <div
              className="flex items-center justify-between pb-4 mb-5"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center font-heading font-semibold text-xs"
                  style={{ backgroundColor: "#17181C", color: "#FFFFFF" }}
                >
                  ML
                </div>
                <div>
                  <div className="font-heading font-semibold text-[14px] leading-tight">
                    Maya Lin
                  </div>
                  <div className="font-mono text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                    @maya.lin · Online
                  </div>
                </div>
              </div>
              <span
                className="text-[12px] font-mono tabular-nums"
                style={{ color: "var(--text-tertiary)" }}
              >
                Direct thread
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col items-start gap-1">
                <div
                  className="px-3.5 py-2.5 text-[13.5px] leading-[1.45] max-w-[78%] rounded-[18px] rounded-bl-[6px]"
                  style={{ backgroundColor: "var(--bubble-in)", color: "var(--bubble-in-fg)" }}
                >
                  Just pushed the new spring curve for the message drawer. Feels way calmer now.
                </div>
                <div
                  className="px-3.5 py-2.5 text-[13.5px] leading-[1.45] max-w-[78%] rounded-[18px] rounded-tl-[6px]"
                  style={{ backgroundColor: "var(--bubble-in)", color: "var(--bubble-in-fg)" }}
                >
                  No feed, no camera clutter — just threads, replies, and quick notes.
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 pt-1">
                <div
                  className="px-3 py-1.5 rounded-[12px] text-[12px] mb-0.5 max-w-[72%]"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  Replying to <span className="font-mono">@maya.lin</span> · “Feels way calmer now.”
                </div>
                <div className="relative">
                  <div
                    className="px-3.5 py-2.5 text-[13.5px] leading-[1.45] rounded-[18px] rounded-br-[6px]"
                    style={{ backgroundColor: "var(--bubble-out)", color: "var(--bubble-out-fg)" }}
                  >
                    Love the monochrome palette. Double-tap to react works smoothly too.
                  </div>
                  <div
                    className="absolute -bottom-2.5 left-2 px-1.5 py-0.5 rounded-full text-[11px] flex items-center gap-0.5"
                    style={{
                      backgroundColor: "var(--surface)",
                      border: "1px solid var(--border-subtle)",
                      boxShadow: "var(--shadow-soft)",
                    }}
                  >
                    <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                  </div>
                </div>
                <span
                  className="text-[11px] mt-2 font-mono tabular-nums"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Seen · 11:42 AM
                </span>
              </div>
            </div>

            <div
              className="mt-6 pt-4 flex items-center justify-between text-[12px]"
              style={{
                borderTop: "1px solid var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <span>Username handles · Threaded replies · Reactions · Live presence</span>
              <span className="font-mono" style={{ color: "var(--accent)" }}>
                Realtime
              </span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  )
}
