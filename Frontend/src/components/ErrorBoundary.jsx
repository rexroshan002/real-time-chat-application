import React from "react"
import { AlertTriangle, RotateCcw, RefreshCw, ShieldAlert } from "lucide-react"

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = {
      hasError: false,
      errorMessage: "",
      errorStack: "",
    }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected interface error occurred.",
    }
  }

  componentDidCatch(error, info) {
    this.setState({
      errorStack: info?.componentStack ? String(info.componentStack).trim().slice(0, 800) : "",
    })
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: "", errorStack: "" })
  }

  handleReload = () => {
    window.location.reload()
  }

  handleResetSession = () => {
    try {
      const keysToClear = []
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i)
        if (
          key &&
          (key.startsWith("sb-") ||
            key.startsWith("relay_") ||
            key.includes("supabase"))
        ) {
          keysToClear.push(key)
        }
      }
      for (const k of keysToClear) {
        window.localStorage.removeItem(k)
      }
    } catch {
      // Ignore storage access restrictions
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div
        className="min-h-screen w-full flex items-center justify-center p-6"
        style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
      >
        <div
          className="w-full max-w-[440px] rounded-[20px] p-7 text-center"
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto mb-4 flex items-center justify-center"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <AlertTriangle className="w-5 h-5" style={{ color: "var(--danger)" }} />
          </div>

          <h1 className="font-heading font-semibold text-[19px] tracking-tight">
            Relay hit an unexpected snag
          </h1>
          <p
            className="mt-2 text-[13.5px] leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            Your messages and chats are safe on Supabase. Try recovering the view or reloading the
            page.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="relay-btn-primary h-10 px-4 text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="relay-btn-secondary h-10 px-4 text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload</span>
            </button>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={this.handleResetSession}
              className="text-[12px] inline-flex items-center gap-1.5 hover:underline"
              style={{ color: "var(--text-tertiary)" }}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Clear cached session &amp; reload</span>
            </button>
          </div>

          {this.state.errorMessage && (
            <details
              className="mt-5 text-left rounded-[12px] px-3.5 py-2.5 text-[12px]"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <summary className="cursor-pointer font-medium select-none">
                Technical details
              </summary>
              <p className="mt-2 font-mono text-[11.5px] break-words">
                {this.state.errorMessage}
              </p>
              {this.state.errorStack && (
                <pre className="mt-2 font-mono text-[10.5px] whitespace-pre-wrap overflow-x-auto opacity-75">
                  {this.state.errorStack}
                </pre>
              )}
            </details>
          )}
        </div>
      </div>
    )
  }
}
