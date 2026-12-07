export const CHECKLIST_CATEGORIES = [
  "Groceries",
  "Home",
  "Tech",
  "Personal",
  "Other",
]

export const CHECKLIST_TEMPLATES = [
  {
    name: "Weekly Groceries",
    items: [
      { title: "Fresh coffee beans", qty: 1, category: "Groceries", price: "" },
      { title: "Sourdough bread", qty: 1, category: "Groceries", price: "" },
      { title: "Oat milk", qty: 2, category: "Groceries", price: "" },
      { title: "Avocados", qty: 4, category: "Groceries", price: "" },
      { title: "Olive oil", qty: 1, category: "Groceries", price: "" },
    ],
  },
  {
    name: "Home Essentials",
    items: [
      { title: "Dishwasher pods", qty: 1, category: "Home", price: "" },
      { title: "Paper towels", qty: 2, category: "Home", price: "" },
      { title: "LED warm light bulbs", qty: 4, category: "Home", price: "" },
      { title: "Laundry detergent", qty: 1, category: "Home", price: "" },
    ],
  },
  {
    name: "Weekend Trip",
    items: [
      { title: "USB-C travel charger", qty: 1, category: "Tech", price: "" },
      { title: "Travel sunscreen", qty: 1, category: "Personal", price: "" },
      { title: "Trail snacks", qty: 3, category: "Groceries", price: "" },
      { title: "Refillable water bottle", qty: 1, category: "Other", price: "" },
    ],
  },
]

function makeId(prefix = "chk") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function createChecklist({ title = "Things to Buy", items = [], sharedWith = [] } = {}) {
  return {
    id: makeId("list"),
    title: String(title || "Things to Buy").trim().slice(0, 60) || "Things to Buy",
    updatedAt: new Date().toISOString(),
    sharedWith: Array.isArray(sharedWith) ? sharedWith : [],
    items: items.map((item) => ({
      id: item.id || makeId("item"),
      title: String(item.title || "").trim().slice(0, 100),
      qty: Math.max(1, Math.min(99, Number(item.qty) || 1)),
      category: CHECKLIST_CATEGORIES.includes(item.category) ? item.category : "Groceries",
      price: item.price !== undefined && item.price !== null ? String(item.price).slice(0, 12) : "",
      checked: Boolean(item.checked),
    })).filter((i) => i.title),
  }
}

export function createChecklistItem({ title, qty = 1, category = "Groceries", price = "" }) {
  return {
    id: makeId("item"),
    title: String(title || "").trim().slice(0, 100),
    qty: Math.max(1, Math.min(99, Number(qty) || 1)),
    category: CHECKLIST_CATEGORIES.includes(category) ? category : "Groceries",
    price: String(price || "").replace(/[^0-9.]/g, "").slice(0, 10),
    checked: false,
  }
}

export function createDefaultChecklists() {
  return [
    createChecklist({
      title: "Things to Buy",
      items: CHECKLIST_TEMPLATES[0].items,
    }),
  ]
}

export function formatChecklistForShare(list) {
  if (!list) return ""
  const items = Array.isArray(list.items) ? list.items : []
  const boughtCount = items.filter((i) => i.checked).length
  const header = `🛒 Shopping List: ${list.title} (${boughtCount}/${items.length} bought)`
  const lines = items.map((item) => {
    const mark = item.checked ? "☑" : "☐"
    const qtyPart = item.qty > 1 ? ` ×${item.qty}` : ""
    const catPart = item.category && item.category !== "Other" ? ` · ${item.category}` : ""
    return `${mark} ${item.title}${qtyPart}${catPart}`
  })
  return [header, ...lines].join("\n")
}

export function getWhatsAppShareUrl(list) {
  const text = formatChecklistForShare(list)
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
}

function slugifyFilename(title = "checklist") {
  return (
    String(title || "checklist")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "checklist"
  )
}

export function downloadChecklistText(list) {
  if (!list) return
  const content = `${formatChecklistForShare(list)}\n\nShared via Relay`
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${slugifyFilename(list.title)}-checklist.txt`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadChecklistImage(list, isDark = false) {
  if (!list || typeof document === "undefined") return
  const items = Array.isArray(list.items) ? list.items : []
  const boughtCount = items.filter((i) => i.checked).length
  const scale = 2
  const width = 560
  const rowHeight = 46
  const headerHeight = 132
  const footerHeight = 64
  const visibleItems = items.slice(0, 32)
  const height = headerHeight + Math.max(1, visibleItems.length) * rowHeight + footerHeight

  const canvas = document.createElement("canvas")
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.scale(scale, scale)

  const bg = isDark ? "#0d0e11" : "#ffffff"
  const surface = isDark ? "#15171c" : "#f7f7f8"
  const text = isDark ? "#f5f5f5" : "#0d0d0d"
  const muted = isDark ? "#9ca3af" : "#6b7280"
  const border = isDark ? "#26282f" : "#e5e7eb"
  const accent = isDark ? "#7aa7ff" : "#0053e3"

  // Card background
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Subtle top brand bar
  ctx.fillStyle = text
  ctx.font = '600 13px "Plus Jakarta Sans", -apple-system, sans-serif'
  ctx.fillText("RELAY CHECKLIST", 32, 38)

  ctx.fillStyle = muted
  ctx.font = '500 12px "JetBrains Mono", monospace'
  const dateStr = new Date().toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
  const dateWidth = ctx.measureText(dateStr).width
  ctx.fillText(dateStr, width - 32 - dateWidth, 38)

  // Title
  ctx.fillStyle = text
  ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, sans-serif'
  ctx.fillText(list.title.slice(0, 36), 32, 78)

  // Progress bar & summary
  const pct = items.length > 0 ? boughtCount / items.length : 0
  ctx.fillStyle = muted
  ctx.font = '500 12.5px "JetBrains Mono", monospace'
  ctx.fillText(`${boughtCount} of ${items.length} bought (${Math.round(pct * 100)}%)`, 32, 102)

  ctx.fillStyle = surface
  ctx.beginPath()
  ctx.roundRect(32, 112, width - 64, 6, 3)
  ctx.fill()

  if (pct > 0) {
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(32, 112, Math.max(10, (width - 64) * pct), 6, 3)
    ctx.fill()
  }

  // Items
  if (visibleItems.length === 0) {
    ctx.fillStyle = muted
    ctx.font = '400 14px "DM Sans", -apple-system, sans-serif'
    ctx.fillText("No items yet", 32, headerHeight + 28)
  } else {
    visibleItems.forEach((item, idx) => {
      const y = headerHeight + idx * rowHeight
      // Divider
      if (idx > 0) {
        ctx.strokeStyle = border
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(32, y)
        ctx.lineTo(width - 32, y)
        ctx.stroke()
      }

      // Checkbox
      const cx = 32
      const cy = y + 13
      ctx.beginPath()
      ctx.roundRect(cx, cy, 20, 20, 6)
      if (item.checked) {
        ctx.fillStyle = accent
        ctx.fill()
        ctx.strokeStyle = "#ffffff"
        ctx.lineWidth = 2
        ctx.lineCap = "round"
        ctx.lineJoin = "round"
        ctx.beginPath()
        ctx.moveTo(cx + 5, cy + 10.5)
        ctx.lineTo(cx + 8.5, cy + 14)
        ctx.lineTo(cx + 15, cy + 6.5)
        ctx.stroke()
      } else {
        ctx.strokeStyle = border
        ctx.lineWidth = 1.6
        ctx.stroke()
      }

      // Label
      const label = `${item.title}${item.qty > 1 ? ` ×${item.qty}` : ""}`
      ctx.fillStyle = item.checked ? muted : text
      ctx.font = '500 14.5px "DM Sans", -apple-system, sans-serif'
      ctx.fillText(label.slice(0, 44), 64, y + 28)

      if (item.checked) {
        const tw = ctx.measureText(label.slice(0, 44)).width
        ctx.strokeStyle = muted
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(64, y + 23.5)
        ctx.lineTo(64 + tw, y + 23.5)
        ctx.stroke()
      }

      // Category on right
      const meta = item.price ? `${item.category} · $${item.price}` : item.category
      ctx.fillStyle = muted
      ctx.font = '500 11.5px "JetBrains Mono", monospace'
      const mw = ctx.measureText(meta).width
      ctx.fillText(meta, width - 32 - mw, y + 27)
    })
  }

  // Footer
  ctx.strokeStyle = border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(32, height - footerHeight + 12)
  ctx.lineTo(width - 32, height - footerHeight + 12)
  ctx.stroke()

  ctx.fillStyle = muted
  ctx.font = '500 11.5px "DM Sans", -apple-system, sans-serif'
  const sharedCount = (list.sharedWith || []).length
  const footLeft = sharedCount > 0 ? `Shared with ${sharedCount} ${sharedCount === 1 ? "person" : "people"}` : "Personal shopping list"
  ctx.fillText(footLeft, 32, height - 24)

  const link = document.createElement("a")
  link.href = canvas.toDataURL("image/png")
  link.download = `${slugifyFilename(list.title)}-checklist.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
