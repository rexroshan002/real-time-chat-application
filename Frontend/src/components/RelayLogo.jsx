export default function RelayLogo({ size = 28, showWordmark = false, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          style={{ fill: "var(--brand)" }}
        />
        <path
          d="M18 44V20H32.5C38.299 20 42.5 23.6 42.5 28.8C42.5 32.7 39.9 35.8 35.8 36.9L44 44H36.6L29.2 37.4H24V44H18ZM24 32.4H31.8C34.8 32.4 36.5 31 36.5 28.8C36.5 26.6 34.8 25.2 31.8 25.2H24V32.4Z"
          style={{ fill: "var(--brand-fg)" }}
        />
        <path
          d="M44.5 18.5C47.5 20.8 49.5 24.4 49.5 28.5"
          style={{ stroke: "var(--accent)" }}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="44.5" cy="44" r="2.9" style={{ fill: "var(--accent)" }} />
      </svg>
      {showWordmark && (
        <span className="font-heading font-semibold text-[15px] tracking-tight">Relay</span>
      )}
    </span>
  )
}
