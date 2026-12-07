import { useEffect, useMemo, useRef, useState } from "react"
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  ListChecks,
  Minus,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  UserPlus,
  X,
} from "lucide-react"
import Avatar from "./Avatar.jsx"
import {
  CHECKLIST_CATEGORIES,
  CHECKLIST_TEMPLATES,
  createChecklist,
  createChecklistItem,
  downloadChecklistImage,
  downloadChecklistText,
  formatChecklistForShare,
  getWhatsAppShareUrl,
} from "../utils/checklists.js"

const ITEM_FILTERS = [
  { id: "all", label: "All" },
  { id: "pending", label: "To buy" },
  { id: "bought", label: "Bought" },
]

export default function ShoppingChecklistView({
  checklists,
  directoryUsers,
  onlineUserIds,
  onChangeChecklists,
  onShareChecklistToUser,
  onNotify,
}) {
  const [selectedListId, setSelectedListId] = useState(() => checklists[0]?.id || null)
  const [itemFilter, setItemFilter] = useState("all")
  const [newItemTitle, setNewItemTitle] = useState("")
  const [newItemCategory, setNewItemCategory] = useState("Groceries")
  const [newItemQty, setNewItemQty] = useState(1)
  const [newItemPrice, setNewItemPrice] = useState("")

  const [showTemplates, setShowTemplates] = useState(false)
  const [showPeopleModal, setShowPeopleModal] = useState(false)
  const [showDownloadMenu, setShowDownloadMenu] = useState(false)
  const [peopleSearch, setPeopleSearch] = useState("")
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState("")
  const [copied, setCopied] = useState(false)
  const [justCompletedAll, setJustCompletedAll] = useState(false)

  const prevCompleteRef = useRef(false)
  const addInputRef = useRef(null)

  const activeList = useMemo(
    () => checklists.find((l) => l.id === selectedListId) || checklists[0] || null,
    [checklists, selectedListId]
  )

  useEffect(() => {
    if (!selectedListId && checklists[0]?.id) {
      setSelectedListId(checklists[0].id)
    } else if (selectedListId && !checklists.some((l) => l.id === selectedListId)) {
      setSelectedListId(checklists[0]?.id || null)
    }
  }, [checklists, selectedListId])

  const stats = useMemo(() => {
    const items = activeList?.items || []
    const total = items.length
    const bought = items.filter((i) => i.checked).length
    const pct = total > 0 ? Math.round((bought / total) * 100) : 0
    let estimatedTotal = 0
    let hasPrices = false
    for (const item of items) {
      const p = parseFloat(item.price)
      if (!Number.isNaN(p) && p > 0) {
        hasPrices = true
        estimatedTotal += p * (item.qty || 1)
      }
    }
    return { total, bought, pct, estimatedTotal, hasPrices }
  }, [activeList])

  // Trigger a clean celebration ring once when reaching 100% completion
  useEffect(() => {
    const nowComplete = stats.total > 0 && stats.bought === stats.total
    if (nowComplete && !prevCompleteRef.current) {
      setJustCompletedAll(true)
      const t = setTimeout(() => setJustCompletedAll(false), 950)
      prevCompleteRef.current = nowComplete
      return () => clearTimeout(t)
    }
    prevCompleteRef.current = nowComplete
  }, [stats.total, stats.bought])

  const visibleItems = useMemo(() => {
    const items = activeList?.items || []
    if (itemFilter === "pending") return items.filter((i) => !i.checked)
    if (itemFilter === "bought") return items.filter((i) => i.checked)
    return items
  }, [activeList, itemFilter])

  const filteredDirectory = useMemo(() => {
    const q = peopleSearch.trim().replace(/^@+/, "").toLowerCase()
    return directoryUsers.filter((u) => {
      if (!q) return true
      return (
        u.username.toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q)
      )
    })
  }, [directoryUsers, peopleSearch])

  function updateActiveList(updater) {
    if (!activeList) return
    const next = checklists.map((l) =>
      l.id === activeList.id
        ? { ...updater(l), updatedAt: new Date().toISOString() }
        : l
    )
    onChangeChecklists(next)
  }

  function handleCreateList(template = null) {
    const created = createChecklist(
      template
        ? { title: template.name, items: template.items }
        : { title: `Buy List ${checklists.length + 1}`, items: [] }
    )
    onChangeChecklists([created, ...checklists])
    setSelectedListId(created.id)
    setShowTemplates(false)
    setItemFilter("all")
    onNotify?.(`Created "${created.title}"`)
  }

  function handleDeleteList(listId) {
    const remaining = checklists.filter((l) => l.id !== listId)
    onChangeChecklists(remaining)
    if (selectedListId === listId) {
      setSelectedListId(remaining[0]?.id || null)
    }
  }

  function handleAddItem(e) {
    e.preventDefault()
    const clean = newItemTitle.trim()
    if (!clean || !activeList) return
    const item = createChecklistItem({
      title: clean,
      qty: newItemQty,
      category: newItemCategory,
      price: newItemPrice,
    })
    updateActiveList((l) => ({
      ...l,
      items: [item, ...l.items],
    }))
    setNewItemTitle("")
    setNewItemQty(1)
    setNewItemPrice("")
    addInputRef.current?.focus()
  }

  function handleToggleItem(itemId) {
    updateActiveList((l) => ({
      ...l,
      items: l.items.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      ),
    }))
  }

  function handleStepQty(itemId, delta) {
    updateActiveList((l) => ({
      ...l,
      items: l.items.map((item) =>
        item.id === itemId
          ? { ...item, qty: Math.max(1, Math.min(99, (item.qty || 1) + delta)) }
          : item
      ),
    }))
  }

  function handleDeleteItem(itemId) {
    updateActiveList((l) => ({
      ...l,
      items: l.items.filter((item) => item.id !== itemId),
    }))
  }

  function handleClearBought() {
    updateActiveList((l) => ({
      ...l,
      items: l.items.filter((item) => !item.checked),
    }))
    onNotify?.("Cleared bought items")
  }

  function handleTogglePersonOnList(person) {
    if (!activeList) return
    const already = (activeList.sharedWith || []).some((p) => p.id === person.id)
    updateActiveList((l) => ({
      ...l,
      sharedWith: already
        ? (l.sharedWith || []).filter((p) => p.id !== person.id)
        : [
            ...(l.sharedWith || []),
            {
              id: person.id,
              username: person.username,
              full_name: person.full_name,
              avatar_url: person.avatar_url || "",
              avatar_tone: person.avatar_tone || "ink",
            },
          ],
    }))
  }

  async function handleCopyText() {
    if (!activeList) return
    const text = formatChecklistForShare(activeList)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      onNotify?.("Checklist copied")
      setTimeout(() => setCopied(false), 1800)
    } catch {
      onNotify?.("Could not copy checklist")
    }
  }

  function handleDownloadPng() {
    if (!activeList) return
    const isDark = document.documentElement.getAttribute("data-theme") === "dark"
    downloadChecklistImage(activeList, isDark)
    setShowDownloadMenu(false)
    onNotify?.("Saved checklist card PNG")
  }

  function handleDownloadTxt() {
    if (!activeList) return
    downloadChecklistText(activeList)
    setShowDownloadMenu(false)
    onNotify?.("Downloaded checklist .txt")
  }

  function saveEditedTitle(e) {
    e.preventDefault()
    const clean = titleDraft.trim().slice(0, 60)
    if (clean) {
      updateActiveList((l) => ({ ...l, title: clean }))
    }
    setEditingTitle(false)
  }

  const ringRadius = 20
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference - (stats.pct / 100) * ringCircumference

  return (
    <div
      className="flex-1 h-full flex flex-col md:flex-row min-w-0 overflow-hidden"
      style={{ backgroundColor: "var(--bg)" }}
      onClick={() => {
        if (showDownloadMenu) setShowDownloadMenu(false)
        if (showTemplates) setShowTemplates(false)
      }}
    >
      {/* Lists Sidebar Column */}
      <div
        className="w-full md:w-[272px] shrink-0 flex flex-col max-h-[210px] md:max-h-none"
        style={{
          backgroundColor: "var(--surface)",
          borderRight: "1px solid var(--border-subtle)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div
          className="h-14 px-4 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: "1px solid var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ListChecks className="w-4 h-4 shrink-0" style={{ color: "var(--text)" }} />
            <span className="font-heading font-semibold text-[14.5px] tracking-tight truncate">
              Buy Lists
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setShowTemplates((v) => !v)
              }}
              className="relay-btn-secondary h-8 px-3 text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>

            {showTemplates && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-origin-in absolute right-0 top-10 z-30 w-52 p-1.5 rounded-[14px]"
                style={{
                  backgroundColor: "var(--surface)",
                  border: "1px solid var(--border)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <button
                  type="button"
                  onClick={() => handleCreateList(null)}
                  className="w-full px-3 py-2 rounded-[10px] text-left text-[12.5px] font-medium transition-colors hover:bg-[var(--surface-hover)]"
                >
                  Blank buy list
                </button>
                <div
                  className="my-1 h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />
                {CHECKLIST_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => handleCreateList(tpl)}
                    className="w-full px-3 py-2 rounded-[10px] text-left text-[12.5px] transition-colors hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{tpl.name}</span>
                    <span
                      className="text-[11px] font-mono tabular-nums shrink-0"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      {tpl.items.length}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {checklists.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                No buy lists yet.
              </p>
              <button
                type="button"
                onClick={() => handleCreateList(CHECKLIST_TEMPLATES[0])}
                className="relay-btn-primary mt-3 h-8 px-4 text-[12px] font-medium"
              >
                Create starter list
              </button>
            </div>
          ) : (
            checklists.map((list) => {
              const isSelected = activeList?.id === list.id
              const done = list.items.filter((i) => i.checked).length
              const total = list.items.length
              const complete = total > 0 && done === total
              return (
                <div
                  key={list.id}
                  className="group flex items-center gap-1 rounded-[12px] transition-colors"
                  style={{
                    backgroundColor: isSelected ? "var(--surface-raised)" : "transparent",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedListId(list.id)
                      setEditingTitle(false)
                    }}
                    className="flex-1 min-w-0 px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-medium truncate">{list.title}</span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: complete ? "var(--online)" : "var(--text-tertiary)",
                        }}
                      >
                        {done}/{total}
                      </span>
                    </div>
                    <div
                      className="mt-1 text-[11.5px] truncate"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      {(list.sharedWith || []).length > 0
                        ? `Shared with ${list.sharedWith.length} ${
                            list.sharedWith.length === 1 ? "person" : "people"
                          }`
                        : "Personal list"}
                    </div>
                  </button>

                  {checklists.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteList(list.id)}
                      aria-label={`Delete ${list.title}`}
                      className="relay-icon-btn w-7 h-7 mr-1.5 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--danger)] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Main Active Checklist Canvas */}
      {!activeList ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <ListChecks className="w-8 h-8 mb-3" style={{ color: "var(--text-tertiary)" }} />
          <h2 className="font-heading font-semibold text-[18px]">Start a shopping checklist</h2>
          <p
            className="mt-1.5 text-[13.5px] max-w-[320px]"
            style={{ color: "var(--text-secondary)" }}
          >
            Track things to buy, share with people on Relay, download as a file or image, or send
            straight to WhatsApp.
          </p>
          <button
            type="button"
            onClick={() => handleCreateList(CHECKLIST_TEMPLATES[0])}
            className="relay-btn-primary mt-5 h-10 px-5 text-[13.5px] font-medium"
          >
            Create checklist
          </button>
        </div>
      ) : (
        <div className="flex-1 min-w-0 h-full overflow-y-auto">
          <div className="max-w-[760px] mx-auto px-5 md:px-8 py-6 space-y-6">
            {/* Header + Animated SVG Progress Ring + Share/Export Actions */}
            <div
              className="pb-5 flex flex-col gap-4"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-4 min-w-0">
                  {/* Animated Progress Ring */}
                  <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                    {justCompletedAll && (
                      <span
                        className="animate-celebrate-ring absolute inset-0 rounded-full"
                        style={{ border: "2px solid var(--accent)" }}
                      />
                    )}
                    <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                      <circle
                        cx="24"
                        cy="24"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--border-subtle)"
                        strokeWidth="3.5"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r={ringRadius}
                        fill="none"
                        stroke={stats.pct === 100 ? "var(--online)" : "var(--accent)"}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        style={{
                          transition: "stroke-dashoffset 420ms cubic-bezier(0.16, 1, 0.3, 1), stroke 240ms ease",
                        }}
                      />
                    </svg>
                    <span
                      className="absolute text-[11px] font-mono font-semibold tabular-nums"
                      style={{ color: "var(--text)" }}
                    >
                      {stats.pct}%
                    </span>
                  </div>

                  <div className="min-w-0">
                    {editingTitle ? (
                      <form onSubmit={saveEditedTitle} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={titleDraft}
                          maxLength={60}
                          onChange={(e) => setTitleDraft(e.target.value)}
                          onBlur={saveEditedTitle}
                          className="relay-input h-9 px-3 font-heading font-semibold text-[18px]"
                          autoFocus
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTitleDraft(activeList.title)
                          setEditingTitle(true)
                        }}
                        title="Click to rename list"
                        className="text-left font-heading font-bold text-[22px] tracking-tight leading-tight hover:opacity-80 transition-opacity truncate max-w-full"
                      >
                        {activeList.title}
                      </button>
                    )}

                    <div
                      className="mt-1 text-[12.5px] flex items-center flex-wrap gap-x-2 gap-y-0.5 tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span className="font-mono">
                        {stats.bought} of {stats.total} bought
                      </span>
                      {stats.hasPrices && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Est. ${stats.estimatedTotal.toFixed(2)}</span>
                        </>
                      )}
                      {(activeList.sharedWith || []).length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {activeList.sharedWith.length}{" "}
                            {activeList.sharedWith.length === 1 ? "collaborator" : "collaborators"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Primary Share & Export Actions */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowPeopleModal(true)}
                    className="relay-btn-secondary h-9 px-3.5 text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add people</span>
                  </button>

                  <a
                    href={getWhatsAppShareUrl(activeList)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relay-btn-primary h-9 px-4 text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setShowDownloadMenu((v) => !v)
                      }}
                      className="relay-btn-secondary h-9 px-3.5 text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>

                    {showDownloadMenu && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="animate-origin-in absolute right-0 top-11 z-30 w-48 p-1.5 rounded-[14px]"
                        style={{
                          backgroundColor: "var(--surface)",
                          border: "1px solid var(--border)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={handleDownloadPng}
                          className="w-full px-3 py-2 rounded-[10px] text-left text-[12.5px] font-medium flex items-center gap-2 transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Save as Card (.png)</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadTxt}
                          className="w-full px-3 py-2 rounded-[10px] text-left text-[12.5px] font-medium flex items-center gap-2 transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Text (.txt)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowDownloadMenu(false)
                            handleCopyText()
                          }}
                          className="w-full px-3 py-2 rounded-[10px] text-left text-[12.5px] font-medium flex items-center gap-2 transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          {copied ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copied ? "Copied" : "Copy checklist"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Shared People Bar (quick 1-click Relay chat send) */}
              {(activeList.sharedWith || []).length > 0 && (
                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="text-[12px] font-medium"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      Shared with
                    </span>
                    {activeList.sharedWith.map((person) => (
                      <div
                        key={person.id}
                        className="inline-flex items-center gap-1.5 pr-1.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: "var(--surface-subtle)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <Avatar
                          profile={person}
                          size="xs"
                          isOnline={onlineUserIds.has(person.id)}
                        />
                        <span className="text-[12px] font-mono">@{person.username}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onShareChecklistToUser?.(person, formatChecklistForShare(activeList))
                          }
                          title={`Send checklist in DM to @${person.username}`}
                          className="ml-0.5 text-[11px] font-medium hover:underline px-1"
                          style={{ color: "var(--accent)" }}
                        >
                          Send DM
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePersonOnList(person)}
                          aria-label={`Remove @${person.username}`}
                          className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-[var(--surface-hover)]"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quick-Add Item Composer */}
            <form onSubmit={handleAddItem} className="space-y-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  ref={addInputRef}
                  type="text"
                  maxLength={100}
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  placeholder="Add something to buy (e.g. Matcha powder, USB-C cable…)"
                  className="relay-input flex-1 h-11 px-3.5 text-[14px]"
                />
                <div className="flex items-center gap-2">
                  <select
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value)}
                    aria-label="Category"
                    className="relay-input h-11 px-3 text-[13px]"
                  >
                    {CHECKLIST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={newItemQty}
                    onChange={(e) => setNewItemQty(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Quantity"
                    title="Quantity"
                    className="relay-input w-16 h-11 px-2.5 text-center font-mono text-[13px] tabular-nums"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newItemPrice}
                    onChange={(e) =>
                      setNewItemPrice(e.target.value.replace(/[^0-9.]/g, "").slice(0, 8))
                    }
                    placeholder="$0"
                    aria-label="Optional price"
                    title="Optional unit price"
                    className="relay-input w-20 h-11 px-2.5 font-mono text-[13px] tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={!newItemTitle.trim()}
                    className="relay-btn-primary h-11 px-5 text-[13.5px] font-medium whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>
            </form>

            {/* Filter Tabs & Clear Bought */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div
                className="inline-flex items-center p-0.5 rounded-[10px]"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {ITEM_FILTERS.map((tab) => {
                  const active = itemFilter === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setItemFilter(tab.id)}
                      className="h-7 px-3 rounded-[8px] text-[12px] font-medium transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active ? "var(--surface)" : "transparent",
                        color: active ? "var(--text)" : "var(--text-secondary)",
                        boxShadow: active ? "var(--shadow-soft)" : "none",
                      }}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              {stats.bought > 0 && (
                <button
                  type="button"
                  onClick={handleClearBought}
                  className="text-[12.5px] font-medium hover:underline whitespace-nowrap"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Clear bought ({stats.bought})
                </button>
              )}
            </div>

            {/* Interactive Animated Checklist Rows */}
            <div
              className="rounded-[16px] overflow-hidden"
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {visibleItems.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-[14px] font-medium">
                    {itemFilter === "pending" && stats.total > 0
                      ? "Everything bought!"
                      : itemFilter === "bought"
                      ? "Nothing checked off yet"
                      : "Your list is empty"}
                  </p>
                  <p
                    className="mt-1 text-[12.5px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {itemFilter === "pending" && stats.total > 0
                      ? "Share your completed checklist on WhatsApp or download a clean copy."
                      : "Add items above to start tracking things to buy."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                  {visibleItems.map((item) => (
                    <li
                      key={item.id}
                      className="animate-item-in group px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        {/* Animated Tactile SVG Checkbox */}
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={item.checked}
                          aria-label={`Mark ${item.title} as ${
                            item.checked ? "not bought" : "bought"
                          }`}
                          onClick={() => handleToggleItem(item.id)}
                          className={`w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0 transition-colors ${
                            item.checked ? "animate-check-bounce" : ""
                          }`}
                          style={{
                            backgroundColor: item.checked ? "var(--accent)" : "transparent",
                            border: item.checked
                              ? "1.5px solid var(--accent)"
                              : "1.5px solid var(--border)",
                          }}
                        >
                          {item.checked && (
                            <svg
                              className="w-3.5 h-3.5 text-white"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M3.2 8.4L6.5 11.6L12.8 4.6"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="animate-check-stroke"
                              />
                            </svg>
                          )}
                        </button>

                        {/* Item Name with Smooth Compositor Strikethrough */}
                        <div className="min-w-0 flex-1">
                          <div className="relative inline-block max-w-full align-middle">
                            <span
                              className="text-[14.5px] font-medium block truncate transition-opacity duration-200"
                              style={{
                                opacity: item.checked ? 0.48 : 1,
                                color: "var(--text)",
                              }}
                            >
                              {item.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1.5px] origin-left transition-transform duration-200"
                              style={{
                                backgroundColor: "var(--text-tertiary)",
                                transform: item.checked ? "scaleX(1)" : "scaleX(0)",
                              }}
                            />
                          </div>

                          <div
                            className="mt-0.5 text-[11.5px] flex items-center gap-1.5 tabular-nums"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            <span>{item.category}</span>
                            {item.price && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">
                                  ${(parseFloat(item.price) * (item.qty || 1)).toFixed(2)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Quantity Stepper & Delete */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div
                          className="inline-flex items-center rounded-[9px]"
                          style={{
                            backgroundColor: "var(--surface-subtle)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleStepQty(item.id, -1)}
                            disabled={item.qty <= 1}
                            aria-label={`Decrease quantity for ${item.title}`}
                            className="w-7 h-7 flex items-center justify-center disabled:opacity-35 hover:text-[var(--text)]"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-[12px] tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStepQty(item.id, 1)}
                            aria-label={`Increase quantity for ${item.title}`}
                            className="w-7 h-7 flex items-center justify-center hover:text-[var(--text)]"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="relay-icon-btn w-8 h-8 flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--danger)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share & Add People Modal */}
      {showPeopleModal && activeList && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share checklist with people"
          onClick={() => setShowPeopleModal(false)}
          className="animate-backdrop-in fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-in w-full max-w-[440px] rounded-[18px] overflow-hidden flex flex-col max-h-[82vh]"
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-5 py-4 flex items-center justify-between gap-3"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div>
                <h3 className="font-heading font-semibold text-[15.5px]">
                  Add & share people
                </h3>
                <p className="text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  Add Relay members to &ldquo;{activeList.title}&rdquo; or send it right to their DM.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPeopleModal(false)}
                aria-label="Close share modal"
                className="relay-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3.5 pb-2">
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                  style={{ color: "var(--text-tertiary)" }}
                />
                <input
                  type="text"
                  value={peopleSearch}
                  onChange={(e) => setPeopleSearch(e.target.value)}
                  placeholder="Search @username or name…"
                  className="relay-input w-full h-9 pl-9 pr-3 text-[13px]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
              {filteredDirectory.length === 0 ? (
                <p
                  className="text-center py-8 text-[13px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  No registered members found.
                </p>
              ) : (
                filteredDirectory.map((person) => {
                  const isAdded = (activeList.sharedWith || []).some((p) => p.id === person.id)
                  const isOnline = onlineUserIds.has(person.id)
                  return (
                    <div
                      key={person.id}
                      className="px-2.5 py-2 rounded-[12px] flex items-center justify-between gap-2 hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          profile={person}
                          size="sm"
                          isOnline={isOnline}
                          showOfflineDot
                        />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium truncate">
                            {person.full_name}
                          </div>
                          <div
                            className="text-[11.5px] font-mono truncate"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            @{person.username} · {isOnline ? "Online" : "Offline"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePersonOnList(person)}
                          className={`h-8 px-3 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors ${
                            isAdded ? "relay-btn-secondary" : "relay-btn-primary"
                          }`}
                        >
                          {isAdded ? "Added" : "Add"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAdded) handleTogglePersonOnList(person)
                            onShareChecklistToUser?.(person, formatChecklistForShare(activeList))
                            setShowPeopleModal(false)
                          }}
                          title={`Send checklist to @${person.username}`}
                          className="relay-icon-btn w-8 h-8 flex items-center justify-center"
                          style={{ color: "var(--accent)" }}
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
