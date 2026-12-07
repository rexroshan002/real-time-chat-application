import { Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "../context/ThemeContext.jsx"

const OPTIONS = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "System", Icon: Monitor },
]

export default function ThemeSwitcher({ compact = false }) {
  const { preference, setPreference } = useTheme()

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center p-0.5 rounded-full"
      style={{
        backgroundColor: "var(--surface-subtle)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      {OPTIONS.map(({ id, label, Icon }) => {
        const active = preference === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => setPreference(id)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full transition-colors whitespace-nowrap shrink-0"
            style={{
              height: compact ? "26px" : "28px",
              padding: compact ? "0 8px" : "0 10px",
              fontSize: "12px",
              fontWeight: active ? 500 : 400,
              backgroundColor: active ? "var(--surface)" : "transparent",
              color: active ? "var(--text)" : "var(--text-secondary)",
              boxShadow: active ? "var(--shadow-soft)" : "none",
            }}
          >
            <Icon className="w-3.5 h-3.5" strokeWidth={1.8} />
            {!compact && <span>{label}</span>}
          </button>
        )
      })}
    </div>
  )
}
