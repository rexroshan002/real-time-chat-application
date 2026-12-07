import { useEffect, useState } from "react"
import { Loader2, X } from "lucide-react"
import Avatar from "./Avatar.jsx"
import { isNoteActive } from "../utils/formatters.js"

export default function NoteModal({ profile, onClose, onSaveNote }) {
  const [note, setNote] = useState(isNoteActive(profile) ? profile.status_note : "")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  async function handleSave(nextVal) {
    setSaving(true)
    try {
      await onSaveNote(nextVal)
      onClose()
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
      aria-labelledby="note-modal-title"
    >
      <div
        className="w-full max-w-[360px] rounded-[18px] overflow-hidden animate-modal-in"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-13 px-5 py-3.5 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <h2 id="note-modal-title" className="font-heading font-semibold text-[14.5px]">
            Your 24-hour note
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

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSave(note.trim())
          }}
          className="p-5"
        >
          <div className="flex flex-col items-center mb-5">
            <div
              className="px-3.5 py-2 rounded-[14px] text-[13px] mb-2 max-w-[240px] text-center break-words"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border)",
                color: note.trim() ? "var(--text)" : "var(--text-tertiary)",
              }}
            >
              {note.trim() || "Share a short thought…"}
            </div>
            <Avatar profile={profile} size="lg" />
          </div>

          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="status-note-input"
              className="text-[12px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Note
            </label>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-tertiary)" }}
            >
              {note.length}/60
            </span>
          </div>
          <input
            id="status-note-input"
            type="text"
            autoFocus
            maxLength={60}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Shipping v2, grabbing coffee…"
            className="relay-input w-full h-10 px-3 text-[13.5px]"
          />

          <div className="mt-5 flex items-center justify-between gap-2">
            {isNoteActive(profile) ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave("")}
                className="relay-icon-btn h-9 px-3 text-[12.5px] font-medium"
                style={{ color: "var(--danger)" }}
              >
                Clear note
              </button>
            ) : (
              <span />
            )}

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
                className="relay-btn-primary h-9 px-5 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Share</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
