import RelayLogo from "./RelayLogo.jsx"

export default function ThinkingOrbsLoader({
  fullscreen = false,
  label = "Loading Relay",
  compact = false,
}) {
  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2.5"
      >
        <span className="inline-flex items-center gap-1.5" aria-hidden="true">
          <span
            className="orb-compact-dot w-2 h-2 rounded-full"
            style={{ backgroundColor: "var(--brand)" }}
          />
          <span
            className="orb-compact-dot w-2 h-2 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
          <span
            className="orb-compact-dot w-2 h-2 rounded-full"
            style={{ backgroundColor: "var(--text-tertiary)" }}
          />
        </span>
        {label && (
          <span className="text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
            {label}
          </span>
        )}
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        fullscreen ? "h-full w-full" : "w-full py-16"
      } flex flex-col items-center justify-center select-none px-6`}
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      {/* Orbital Thinking Orbs Stage */}
      <div className="relative w-28 h-28 flex items-center justify-center" aria-hidden="true">
        {/* Soft breathing ambient field */}
        <div
          className="orb-breathe absolute w-24 h-24 rounded-full blur-xl"
          style={{
            background:
              "radial-gradient(circle, var(--accent) 0%, transparent 72%)",
          }}
        />

        {/* Subtle geometric orbital track */}
        <div
          className="absolute w-20 h-20 rounded-full"
          style={{
            border: "1px solid var(--border-subtle)",
          }}
        />

        {/* Primary monochrome orb */}
        <span
          className="orb-orbit-a absolute w-6 h-6 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 30%, var(--surface) 0%, var(--brand) 78%)",
            boxShadow: "var(--shadow-soft)",
          }}
        />

        {/* Signal-blue thinking orb */}
        <span
          className="orb-orbit-b absolute w-5 h-5 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 30% 28%, #93c5fd 0%, var(--accent) 75%)",
            boxShadow: "0 4px 16px var(--focus-ring)",
          }}
        />

        {/* Secondary mist orb */}
        <span
          className="orb-orbit-c absolute w-3.5 h-3.5 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 35% 35%, var(--surface) 0%, var(--text-tertiary) 90%)",
          }}
        />
      </div>

      {/* Brand lockup + quiet status */}
      <div className="mt-4 flex items-center gap-2">
        <RelayLogo size={20} />
        <span className="font-heading font-semibold text-[15px] tracking-tight">Relay</span>
      </div>
      {label && (
        <p
          className="mt-1.5 text-[12.5px] font-medium"
          style={{ color: "var(--text-tertiary)" }}
        >
          {label}
        </p>
      )}
    </div>
  )
}
