import { useEffect, useState } from "react"
import { Check, Copy, Database, Loader2, LogOut, RefreshCw } from "lucide-react"
import ThemeSwitcher from "./ThemeSwitcher.jsx"
import bundledSchemaSql from "../../../supabase/schema.sql?raw"

export default function SchemaSetupScreen({ onVerify, onSignOut }) {
  const [sql, setSql] = useState(bundledSchemaSql || "")
  const [copied, setCopied] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (sql) return
    fetch("/api/schema-sql")
      .then((res) => (res.ok ? res.text() : ""))
      .then((text) => {
        if (text) setSql(text)
      })
      .catch(() => {})
  }, [sql])

  async function handleCopy() {
    if (!sql) return
    try {
      await navigator.clipboard.writeText(sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError("Could not copy automatically. Select and copy the SQL below.")
    }
  }

  async function handleCheck() {
    setChecking(true)
    setError("")
    try {
      const ok = await onVerify()
      if (!ok) {
        setError(
          "Tables were not found yet. Paste the SQL into Supabase Dashboard → SQL Editor, click Run, and try again."
        )
      }
    } catch (err) {
      setError(err?.message || "Could not verify database tables yet.")
    } finally {
      setChecking(false)
    }
  }

  return (
    <div
      className="h-full w-full flex flex-col overflow-y-auto"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      <header className="w-full max-w-[780px] mx-auto px-6 h-16 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span
            className="w-6 h-6 rounded-[7px] flex items-center justify-center font-heading font-bold text-xs"
            style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
          >
            R
          </span>
          <span className="font-heading font-semibold text-[15px] tracking-tight">Relay</span>
        </div>
        <div className="flex items-center gap-3">
          <ThemeSwitcher compact />
          <button
            type="button"
            onClick={onSignOut}
            className="relay-icon-btn h-8 px-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[780px] mx-auto px-6 py-8">
        <div
          className="rounded-[18px] p-6"
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-soft)",
          }}
        >
          <div className="flex items-start gap-3.5 mb-5">
            <div
              className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-heading font-semibold text-[20px] tracking-tight">
                Initialize your Supabase tables
              </h1>
              <p
                className="mt-1 text-[13.5px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Your Supabase Auth sign-in succeeded, but the <span className="font-mono">profiles</span>,{" "}
                <span className="font-mono">conversations</span>, and{" "}
                <span className="font-mono">messages</span> tables are not created in your Supabase
                project yet. Copy and run this SQL once in Supabase Dashboard → SQL Editor.
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-3.5 py-2.5 rounded-[10px] text-[13px]"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              {error}
            </div>
          )}

          <div
            className="rounded-[12px] overflow-hidden"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div
              className="px-3.5 py-2 flex items-center justify-between text-[12px]"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <span className="font-mono" style={{ color: "var(--text-secondary)" }}>
                supabase/schema.sql
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="relay-btn-secondary h-7 px-3 text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy SQL"}</span>
              </button>
            </div>
            <pre className="p-3.5 text-[11.5px] font-mono overflow-auto max-h-[280px] leading-relaxed m-0">
              {sql || "Loading SQL schema…"}
            </pre>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCheck}
              disabled={checking}
              className="relay-btn-primary h-10 px-5 text-[13.5px] font-medium inline-flex items-center gap-2"
            >
              {checking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>I ran the SQL — Continue</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
