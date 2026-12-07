import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, WifiOff } from "lucide-react"
import AuthScreen from "./components/AuthScreen.jsx"
import InboxSidebar from "./components/InboxSidebar.jsx"
import ChatThread from "./components/ChatThread.jsx"
import ThreadDetailsDrawer from "./components/ThreadDetailsDrawer.jsx"
import ComposeModal from "./components/ComposeModal.jsx"
import ProfileModal from "./components/ProfileModal.jsx"
import NoteModal from "./components/NoteModal.jsx"
import UsernameClaimModal from "./components/UsernameClaimModal.jsx"
import ShoppingChecklistView from "./components/ShoppingChecklistView.jsx"
import ThinkingOrbsLoader from "./components/ThinkingOrbsLoader.jsx"
import SponsorModal from "./components/SponsorModal.jsx"
import HelpGuideModal from "./components/HelpGuideModal.jsx"
import { chatClient, friendlyErrorMessage } from "./services/chatClient.js"
import { encodeAttachmentBody } from "./utils/attachments.js"
import { createChecklist, createDefaultChecklists } from "./utils/checklists.js"

function sortConversations(list) {
  return [...list].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1
    return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
  })
}

export default function App() {
  const [booting, setBooting] = useState(true)
  const [currentUser, setCurrentUser] = useState(null)
  const [needsUsernameSetup, setNeedsUsernameSetup] = useState(false)
  const [activeView, setActiveView] = useState("chats") // "chats" | "lists"

  const [conversations, setConversations] = useState([])
  const [directoryUsers, setDirectoryUsers] = useState([])
  const [directoryVersion, setDirectoryVersion] = useState(0)
  const [selectedConversationId, setSelectedConversationId] = useState(null)
  const [messagesByConv, setMessagesByConv] = useState({})
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [checklists, setChecklists] = useState(() => createDefaultChecklists())

  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set())
  const [typingByConv, setTypingByConv] = useState({})
  const [highlightedMessageId, setHighlightedMessageId] = useState(null)

  const [showDetails, setShowDetails] = useState(false)
  const [showCompose, setShowCompose] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [showNote, setShowNote] = useState(false)
  const [showSponsor, setShowSponsor] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#sponsor"
  )
  const [showHelp, setShowHelp] = useState(false)
  const [isOnline, setIsOnline] = useState(
    () => (typeof navigator !== "undefined" ? navigator.onLine : true)
  )
  const [toast, setToast] = useState(null)

  const selectedConvIdRef = useRef(null)
  const typingTimersRef = useRef(new Map())
  const supabaseRefreshTimerRef = useRef(null)

  useEffect(() => {
    selectedConvIdRef.current = selectedConversationId
  }, [selectedConversationId])

  const showToast = useCallback((message) => {
    setToast(message)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3400)
    return () => clearTimeout(timer)
  }, [toast])

  // Initial auth/session bootstrap
  useEffect(() => {
    let active = true
    chatClient
      .init()
      .then(({ profile, needsUsernameSetup: claimHandle }) => {
        if (!active) return
        if (profile) {
          setCurrentUser(profile)
          if (claimHandle) setNeedsUsernameSetup(true)
        }
      })
      .finally(() => {
        if (active) setBooting(false)
      })
    return () => {
      active = false
    }
  }, [])

  const refreshConversations = useCallback(async () => {
    try {
      const list = await chatClient.fetchConversations()
      setConversations(sortConversations(list))
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not refresh conversations."))
    }
  }, [showToast])

  const refreshDirectory = useCallback(async () => {
    try {
      const users = await chatClient.searchUsers("")
      setDirectoryUsers(users)
    } catch {
      // Ignore background directory fetch failures
    }
  }, [])

  const loadMessagesForConversation = useCallback(
    async (convId, { silent = false } = {}) => {
      if (!convId) return
      if (!silent) setLoadingMessages(true)
      try {
        const msgs = await chatClient.fetchMessages(convId)
        setMessagesByConv((prev) => ({ ...prev, [convId]: msgs }))
        await chatClient.markConversationRead(convId)
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
        )
      } catch (err) {
        if (!silent) showToast(friendlyErrorMessage(err, "Could not load messages."))
      } finally {
        if (!silent) setLoadingMessages(false)
      }
    },
    [showToast]
  )

  // Listen for #sponsor deep-link hash (e.g. GitHub Sponsor button)
  useEffect(() => {
    function checkHash() {
      if (window.location.hash === "#sponsor") {
        setShowSponsor(true)
      }
    }
    window.addEventListener("hashchange", checkHash)
    return () => window.removeEventListener("hashchange", checkHash)
  }, [])

  // Monitor network connectivity and auto-sync upon reconnection
  useEffect(() => {
    function handleOffline() {
      setIsOnline(false)
    }
    function handleOnline() {
      setIsOnline(true)
      if (currentUser?.id) {
        refreshConversations()
        refreshDirectory()
        if (selectedConvIdRef.current) {
          loadMessagesForConversation(selectedConvIdRef.current, { silent: true })
        }
        showToast("Back online — synced latest messages")
      }
    }
    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)
    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
    }
  }, [currentUser?.id, refreshConversations, refreshDirectory, loadMessagesForConversation, showToast])

  const currentUserId = currentUser?.id || null

  // Load initial data + checklists + establish Realtime connection when signed in
  useEffect(() => {
    if (!currentUserId) {
      setConversations([])
      setDirectoryUsers([])
      setSelectedConversationId(null)
      setMessagesByConv({})
      setOnlineUserIds(new Set())
      setTypingByConv({})
      setActiveView("chats")
      chatClient.disconnectRealtime()
      return
    }

    refreshConversations()
    refreshDirectory()
    chatClient.loadChecklists().then((saved) => {
      if (Array.isArray(saved) && saved.length > 0) {
        setChecklists(saved)
      } else {
        setChecklists(createDefaultChecklists())
      }
    })

    const handleTypingUpdate = ({ conversationId, userId, username, isTyping }) => {
      const key = `${conversationId}:${userId}`
      const existingTimer = typingTimersRef.current.get(key)
      if (existingTimer) {
        clearTimeout(existingTimer)
        typingTimersRef.current.delete(key)
      }

      setTypingByConv((prev) => {
        const list = (prev[conversationId] || []).filter((u) => u.userId !== userId)
        if (isTyping) {
          list.push({ userId, username })
        }
        return { ...prev, [conversationId]: list }
      })

      if (isTyping) {
        const expireTimer = setTimeout(() => {
          setTypingByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).filter(
              (u) => u.userId !== userId
            ),
          }))
          typingTimersRef.current.delete(key)
        }, 4200)
        typingTimersRef.current.set(key, expireTimer)
      }
    }

    chatClient.connectRealtime(currentUser, {
      onPresenceSync: (ids) => {
        setOnlineUserIds(new Set(ids))
      },
      onTypingUpdate: handleTypingUpdate,
      onMessageNew: (message) => {
        setMessagesByConv((prev) => {
          const existing = prev[message.conversation_id] || []
          if (existing.some((m) => m.id === message.id)) return prev
          return { ...prev, [message.conversation_id]: [...existing, message] }
        })
        if (
          selectedConvIdRef.current === message.conversation_id &&
          message.sender_id !== currentUserId
        ) {
          chatClient.markConversationRead(message.conversation_id)
        }
      },
      onMessageUpdated: (message) => {
        setMessagesByConv((prev) => {
          const existing = prev[message.conversation_id]
          if (!existing) return prev
          return {
            ...prev,
            [message.conversation_id]: existing.map((m) =>
              m.id === message.id ? message : m
            ),
          }
        })
      },
      onConversationUpdated: (conversation) => {
        if (!conversation) return
        setConversations((prev) => {
          const unreadCount =
            selectedConvIdRef.current === conversation.id
              ? 0
              : conversation.unread_count
          const next = prev.some((c) => c.id === conversation.id)
            ? prev.map((c) =>
                c.id === conversation.id ? { ...conversation, unread_count: unreadCount } : c
              )
            : [{ ...conversation, unread_count: unreadCount }, ...prev]
          return sortConversations(next)
        })
      },
      onConversationRead: ({ conversation_id, user_id, last_read_at }) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== conversation_id) return c
            return {
              ...c,
              unread_count: user_id === currentUserId ? 0 : c.unread_count,
              participants: (c.participants || []).map((p) =>
                p.user_id === user_id ? { ...p, last_read_at } : p
              ),
            }
          })
        )
      },
      onProfileUpdated: (updatedProfile) => {
        if (updatedProfile.id === currentUserId) {
          setCurrentUser(updatedProfile)
        }
        setDirectoryUsers((prev) =>
          prev.map((u) => (u.id === updatedProfile.id ? updatedProfile : u))
        )
        setConversations((prev) =>
          prev.map((c) => ({
            ...c,
            participants: (c.participants || []).map((p) =>
              p.user_id === updatedProfile.id ? { ...p, profile: updatedProfile } : p
            ),
          }))
        )
      },
      onDirectoryUpdated: (joinedProfile) => {
        if (joinedProfile.id === currentUserId) return
        setDirectoryUsers((prev) =>
          prev.some((u) => u.id === joinedProfile.id) ? prev : [...prev, joinedProfile]
        )
        setDirectoryVersion((v) => v + 1)
      },
      onSupabaseDataChange: (table) => {
        if (supabaseRefreshTimerRef.current) {
          clearTimeout(supabaseRefreshTimerRef.current)
        }
        supabaseRefreshTimerRef.current = setTimeout(() => {
          refreshConversations()
          if (table === "profiles") {
            refreshDirectory()
            setDirectoryVersion((v) => v + 1)
          }
          if (selectedConvIdRef.current && table !== "profiles") {
            loadMessagesForConversation(selectedConvIdRef.current, { silent: true })
          }
        }, 120)
      },
    })

    const timersMap = typingTimersRef.current
    return () => {
      chatClient.disconnectRealtime()
      for (const t of timersMap.values()) clearTimeout(t)
      timersMap.clear()
      if (supabaseRefreshTimerRef.current) {
        clearTimeout(supabaseRefreshTimerRef.current)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, refreshConversations, refreshDirectory, loadMessagesForConversation])

  function handleSelectConversation(convId) {
    setActiveView("chats")
    setSelectedConversationId(convId)
    setHighlightedMessageId(null)
    loadMessagesForConversation(convId)
  }

  async function handleStartDmWithUser(user, starterMessage = null) {
    try {
      const conv = await chatClient.getOrCreateDm(user.id)
      if (!conv) return
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conv.id)
        return sortConversations(
          exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev]
        )
      })
      handleSelectConversation(conv.id)
      if (starterMessage) {
        await handleSendMessage(conv.id, { body: starterMessage, message_type: "text" })
      }
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not start conversation."))
    }
  }

  async function handleCreateGroup({ title, memberIds }) {
    const conv = await chatClient.createGroup({ title, memberIds })
    if (!conv) return
    setConversations((prev) => sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]))
    handleSelectConversation(conv.id)
  }

  async function handleSendMessage(convId, payload) {
    try {
      const sent = await chatClient.sendMessage(convId, payload)
      if (sent) {
        setMessagesByConv((prev) => {
          const list = prev[convId] || []
          if (list.some((m) => m.id === sent.id)) return prev
          return { ...prev, [convId]: [...list, sent] }
        })
        if (chatClient.getMode() === "supabase") {
          refreshConversations()
        }
      }
      return true
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Failed to send message."))
      return false
    }
  }

  async function handleSendAttachment(convId, { file, caption = "", reply_to_id = null }) {
    try {
      const uploaded = await chatClient.uploadAttachment(convId, file)
      const body = encodeAttachmentBody({
        name: uploaded.name,
        size: uploaded.size,
        url: uploaded.url,
        caption,
      })
      const ok = await handleSendMessage(convId, {
        body,
        message_type: "text",
        reply_to_id,
      })
      return ok
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Failed to upload file."))
      return false
    }
  }

  function handleChangeChecklists(nextLists) {
    setChecklists(nextLists)
    chatClient.saveChecklists(nextLists)
  }

  async function handleShareChecklistToUser(person, formattedChecklist) {
    await handleStartDmWithUser(person, formattedChecklist)
    showToast(`Sent checklist to @${person.username}`)
  }

  function handleImportChecklistFromChat(parsedChecklist) {
    if (!parsedChecklist) return
    const imported = createChecklist({
      title: parsedChecklist.title,
      items: parsedChecklist.items,
    })
    const next = [imported, ...checklists]
    handleChangeChecklists(next)
    setActiveView("lists")
    showToast(`Saved "${imported.title}" to Buy Lists`)
  }

  async function handleUnsendMessage(messageId) {
    try {
      const updated = await chatClient.unsendMessage(messageId)
      if (chatClient.getMode() === "supabase" && selectedConversationId) {
        await loadMessagesForConversation(selectedConversationId, { silent: true })
        refreshConversations()
      } else if (updated && updated.id) {
        setMessagesByConv((prev) => {
          const list = prev[updated.conversation_id]
          if (!list) return prev
          return {
            ...prev,
            [updated.conversation_id]: list.map((m) => (m.id === updated.id ? updated : m)),
          }
        })
      }
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not unsend message."))
    }
  }

  async function handleToggleReaction(messageId, emoji) {
    try {
      const updated = await chatClient.toggleReaction(messageId, emoji)
      if (chatClient.getMode() === "supabase" && selectedConversationId) {
        await loadMessagesForConversation(selectedConversationId, { silent: true })
      } else if (updated && updated.id) {
        setMessagesByConv((prev) => {
          const list = prev[updated.conversation_id]
          if (!list) return prev
          return {
            ...prev,
            [updated.conversation_id]: list.map((m) => (m.id === updated.id ? updated : m)),
          }
        })
      }
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not update reaction."))
    }
  }

  async function handleUpdateConversation(convId, updates) {
    try {
      const updated = await chatClient.updateConversation(convId, updates)
      if (updated) {
        setConversations((prev) =>
          sortConversations(prev.map((c) => (c.id === convId ? updated : c)))
        )
      }
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not update conversation."))
    }
  }

  async function handleLeaveConversation(convId) {
    try {
      await chatClient.leaveConversation(convId)
      setConversations((prev) => prev.filter((c) => c.id !== convId))
      if (selectedConversationId === convId) {
        setSelectedConversationId(null)
        setShowDetails(false)
      }
    } catch (err) {
      showToast(friendlyErrorMessage(err, "Could not leave conversation."))
    }
  }

  async function handleSaveProfile(updates) {
    const updated = await chatClient.updateProfile(updates)
    setCurrentUser(updated)
    showToast("Profile updated")
  }

  async function handleSaveNote(noteText) {
    const updated = await chatClient.updateProfile({ status_note: noteText })
    setCurrentUser(updated)
    showToast(noteText ? "Note shared for 24h" : "Note cleared")
  }

  async function handleSignOut() {
    await chatClient.signOut()
    setShowProfile(false)
    setShowDetails(false)
    setNeedsUsernameSetup(false)
    setActiveView("chats")
    setCurrentUser(null)
  }

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) || null,
    [conversations, selectedConversationId]
  )

  const activeMessages = selectedConversationId
    ? messagesByConv[selectedConversationId] || []
    : []

  const activeTypingUsers = selectedConversationId
    ? typingByConv[selectedConversationId] || []
    : []

  if (booting) {
    return <ThinkingOrbsLoader fullscreen label="Connecting to Relay…" />
  }

  function closeSponsorModal() {
    setShowSponsor(false)
    if (typeof window !== "undefined" && window.location.hash === "#sponsor") {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search)
    }
  }

  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onAuthenticated={(profile, opts = {}) => {
            setCurrentUser(profile)
            if (opts.needsUsernameSetup) setNeedsUsernameSetup(true)
          }}
        />
        {showSponsor && <SponsorModal onClose={closeSponsorModal} onNotify={showToast} />}
        {toast && (
          <div
            role="status"
            className="animate-origin-in fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[13px] font-medium text-center max-w-[90vw]"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-fg)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {toast}
          </div>
        )}
      </>
    )
  }

  const mobileShowingPane =
    activeView === "lists" || Boolean(selectedConversationId)

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden relative"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      {/* Live Offline / Reconnecting Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-2 text-[12.5px] font-medium flex items-center justify-center gap-2 shrink-0"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>You&rsquo;re offline. Drafts are preserved and messages will sync once reconnected.</span>
        </div>
      )}

      <div className="flex-1 min-h-0 w-full flex overflow-hidden relative">
      {/* Left Inbox Sidebar — hidden on mobile when viewing a thread or Buy Lists */}
      <div
        className={`h-full w-full md:w-auto shrink-0 ${
          mobileShowingPane ? "hidden md:flex" : "flex"
        }`}
      >
        <InboxSidebar
          currentUser={currentUser}
          conversations={conversations}
          directoryUsers={directoryUsers}
          directoryVersion={directoryVersion}
          selectedConversationId={activeView === "chats" ? selectedConversationId : null}
          onlineUserIds={onlineUserIds}
          typingByConversation={typingByConv}
          activeView={activeView}
          checklistCount={checklists.length}
          onToggleListsView={() =>
            setActiveView((v) => (v === "lists" ? "chats" : "lists"))
          }
          onSelectConversation={handleSelectConversation}
          onStartDmWithUser={handleStartDmWithUser}
          onOpenCompose={() => setShowCompose(true)}
          onOpenProfile={() => setShowProfile(true)}
          onOpenNote={() => setShowNote(true)}
          onOpenHelp={() => setShowHelp(true)}
          onOpenSponsor={() => setShowSponsor(true)}
          onSignOut={handleSignOut}
        />
      </div>

      {/* Main Content Area: Either Active Chat Thread OR Interactive Shopping Checklists */}
      {activeView === "lists" ? (
        <div className="flex-1 h-full min-w-0 flex flex-col">
          {/* Mobile back bar */}
          <div
            className="md:hidden h-12 px-3 flex items-center gap-2 shrink-0"
            style={{
              backgroundColor: "var(--surface)",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveView("chats")}
              className="relay-icon-btn h-8 px-2 inline-flex items-center gap-1.5 text-[13px] font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to chats</span>
            </button>
          </div>
          <ShoppingChecklistView
            checklists={checklists}
            directoryUsers={directoryUsers}
            onlineUserIds={onlineUserIds}
            onChangeChecklists={handleChangeChecklists}
            onShareChecklistToUser={handleShareChecklistToUser}
            onNotify={showToast}
          />
        </div>
      ) : (
        <>
          <div
            className={`flex-1 h-full min-w-0 ${
              selectedConversationId ? "flex" : "hidden md:flex"
            }`}
          >
            <ChatThread
              currentUser={currentUser}
              conversation={selectedConversation}
              messages={activeMessages}
              loadingMessages={loadingMessages}
              onlineUserIds={onlineUserIds}
              typingUsers={activeTypingUsers}
              highlightedMessageId={highlightedMessageId}
              showDetails={showDetails}
              onBackMobile={() => {
                setSelectedConversationId(null)
                setShowDetails(false)
              }}
              onToggleDetails={() => setShowDetails((v) => !v)}
              onSendMessage={handleSendMessage}
              onSendAttachment={handleSendAttachment}
              onSaveSharedChecklist={handleImportChecklistFromChat}
              onUnsendMessage={handleUnsendMessage}
              onToggleReaction={handleToggleReaction}
              onTypingChange={(convId, isTyping) => chatClient.sendTyping(convId, isTyping)}
              onOpenCompose={() => setShowCompose(true)}
              onNotify={showToast}
            />
          </div>

          {/* Right Thread Details Drawer */}
          {showDetails && selectedConversation && (
            <div className="fixed inset-0 z-30 md:static md:inset-auto flex justify-end bg-black/35 md:bg-transparent">
              <ThreadDetailsDrawer
                currentUser={currentUser}
                conversation={selectedConversation}
                messages={activeMessages}
                onlineUserIds={onlineUserIds}
                onClose={() => setShowDetails(false)}
                onUpdateConversation={handleUpdateConversation}
                onLeaveConversation={handleLeaveConversation}
                onStartDmWithUser={(u) => {
                  setShowDetails(false)
                  handleStartDmWithUser(u)
                }}
                onJumpToMessage={(msgId) => {
                  setHighlightedMessageId(msgId)
                  setTimeout(() => setHighlightedMessageId(null), 1500)
                }}
              />
            </div>
          )}
        </>
      )}

      {/* Modals */}
      {showCompose && (
        <ComposeModal
          onlineUserIds={onlineUserIds}
          onClose={() => setShowCompose(false)}
          onStartDm={handleStartDmWithUser}
          onCreateGroup={handleCreateGroup}
        />
      )}

      {showProfile && (
        <ProfileModal
          profile={currentUser}
          onClose={() => setShowProfile(false)}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
        />
      )}

      {showNote && (
        <NoteModal
          profile={currentUser}
          onClose={() => setShowNote(false)}
          onSaveNote={handleSaveNote}
        />
      )}

      {needsUsernameSetup && (
        <UsernameClaimModal
          profile={currentUser}
          onComplete={(updated) => {
            setCurrentUser(updated)
            setNeedsUsernameSetup(false)
            showToast(`Welcome, @${updated.username}`)
          }}
        />
      )}

      {showHelp && (
        <HelpGuideModal
          onClose={() => setShowHelp(false)}
          onOpenSponsor={() => setShowSponsor(true)}
        />
      )}

      {showSponsor && <SponsorModal onClose={closeSponsorModal} onNotify={showToast} />}

      {/* Quiet bottom toast */}
      {toast && (
        <div
          role="status"
          className="animate-origin-in fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[13px] font-medium text-center max-w-[90vw]"
          style={{
            backgroundColor: "var(--brand)",
            color: "var(--brand-fg)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {toast}
        </div>
      )}
      </div>
    </div>
  )
}
