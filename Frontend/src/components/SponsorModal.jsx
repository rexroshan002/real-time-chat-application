import { useEffect, useState } from "react"
import { Check, Copy, ExternalLink, Heart, X } from "lucide-react"

const UPI_ID = "rexroshan005-3@okicici"
const UPI_PAY_LINK =
  "upi://pay?pa=rexroshan005-3@okicici&pn=Rex%20Roshan&tn=Support%20Relay%20App&cu=INR"

export default function SponsorModal({ onClose, onNotify }) {
  const [copied, setCopied] = useState(false)
  const [qrFailed, setQrFailed] = useState(false)

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(UPI_ID)
      setCopied(true)
      onNotify?.("UPI ID copied to clipboard")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      onNotify?.(`UPI ID: ${UPI_ID}`)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Support Relay"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-origin-in w-full max-w-[400px] rounded-[20px] overflow-hidden"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
            <h2 className="font-heading font-semibold text-[15.5px] tracking-tight">
              Support Relay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sponsor modal"
            className="relay-icon-btn w-8 h-8 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center">
          <p
            className="text-[13px] leading-relaxed max-w-[310px]"
            style={{ color: "var(--text-secondary)" }}
          >
            Relay is free and open source. Scan with Google Pay, PhonePe, Paytm, or any UPI app to
            support ongoing updates.
          </p>

          {/* Crisp white frame ensures QR scans reliably in both Light & Dark mode */}
          <div
            className="mt-4 p-3 rounded-[18px] bg-white inline-flex flex-col items-center"
            style={{ border: "1px solid var(--border-subtle)" }}
          >
            {!qrFailed ? (
              <img
                src="./sponsor-qr.png"
                alt="UPI QR code for Rex Roshan (rexroshan005-3@okicici)"
                referrerPolicy="no-referrer"
                onError={() => setQrFailed(true)}
                className="w-[228px] h-auto rounded-[10px] block"
              />
            ) : (
              <div className="w-[220px] py-10 px-4 text-center text-[#18181b]">
                <p className="text-[13px] font-semibold">Rex Roshan</p>
                <p className="mt-1 font-mono text-[12px] text-[#52525b]">{UPI_ID}</p>
              </div>
            )}
          </div>

          <div
            className="mt-4 w-full px-3.5 py-2.5 rounded-[12px] flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="text-left min-w-0">
              <div
                className="text-[11px] font-medium"
                style={{ color: "var(--text-tertiary)" }}
              >
                UPI ID · Rex Roshan
              </div>
              <div className="font-mono text-[12.5px] truncate">{UPI_ID}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="relay-btn-secondary h-8 px-3 text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" style={{ color: "var(--online)" }} />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 w-full flex items-center gap-2">
            <a
              href={UPI_PAY_LINK}
              className="relay-btn-primary flex-1 h-10 px-4 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span>Open UPI app</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="relay-btn-secondary h-10 px-4 text-[13px] font-medium whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
