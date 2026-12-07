import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import AuthScreen from "./components/AuthScreen.jsx"
import InboxSidebar from "./components/InboxSidebar.jsx"
import ChatThread from "./components/ChatThread.jsx"
import ThreadDetailsDrawer from "./components/ThreadDetailsDrawer.jsx"
import ComposeModal from "./components/ComposeModal.jsx"
import ProfileModal from "./components/ProfileModal.jsx"
import NoteModal from "./components/NoteModal.jsx"
import UsernameClaimModal from "./components/UsernameClaimModal.jsx"
import SchemaSetupScreen from "./components/SchemaSetupScreen.jsx"
import { chatClient } from "./services/chatClient.js"

function sortConversations(list) {
  return [...list].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1
    return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
  })
}

export default function App() {
  const [booting, setBooting] = useState(true)
  const [currentUser, setCurrentUser] = useState(null)
  const [needsSchemaSetup, setNeedsSchemaSetup] = useState(false)
  const [needsUsernameSetup, setNeedsUsernameSetup] = useState(false)

  const [conversations, setConversations] = useState([])
  const [directoryUsers, setDirectoryUsers] = useState([])
  const [directoryVersion, setDirectoryVersion] = useState(0)
  const [selectedConversationId, setSelectedConversationId] = useState(null)
  const [messagesByConv, setMessagesByConv] = useState({})
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set())
  const [typingByConv, setTypingByConv] = useState({})
  const [highlightedMessageId, setHighlightedMessageId] = useState(null)

  const [showDetails, setShowDetails] = useState(false)
  const [showCompose, setShowCompose] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [showNote, setShowNote] = useState(false)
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
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  // Initial auth/session bootstrap
  useEffect(() => {
    let active = true
    chatClient
      .init()
      .then(({ profile, needsSchemaSetup: missingSchema, needsUsernameSetup: claimHandle }) => {
        if (!active) return
        if (missingSchema) {
          setNeedsSchemaSetup(true)
        } else if (profile) {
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
      showToast(err?.message || "Could not refresh conversations.")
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
        if (!silent) showToast(err?.message || "Could not load messages.")
      } finally {
        if (!silent) setLoadingMessages(false)
      }
    },
    [showToast]
  )

  // Load initial data + establish Realtime connection when signed in
  useEffect(() => {
    if (!currentUser) {
      setConversations([])
      setDirectoryUsers([])
      setSelectedConversationId(null)
      setMessagesByConv({})
      setOnlineUserIds(new Set())
      setTypingByConv({})
      chatClient.disconnectRealtime()
      return
    }

    refreshConversations()
    refreshDirectory()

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
          message.sender_id !== currentUser.id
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
              unread_count: user_id === currentUser.id ? 0 : c.unread_count,
              participants: (c.participants || []).map((p) =>
                p.user_id === user_id ? { ...p, last_read_at } : p
              ),
            }
          })
        )
      },
      onProfileUpdated: (updatedProfile) => {
        if (updatedProfile.id === currentUser.id) {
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
        if (joinedProfile.id === currentUser.id) return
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
  }, [currentUser, refreshConversations, refreshDirectory, loadMessagesForConversation])

  function handleSelectConversation(convId) {
    setSelectedConversationId(convId)
    setHighlightedMessageId(null)
    loadMessagesForConversation(convId)
  }

  async function handleStartDmWithUser(user) {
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
    } catch (err) {
      showToast(err?.message || "Could not start conversation.")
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
    } catch (err) {
      showToast(err?.message || "Failed to send message.")
    }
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
      showToast(err?.message || "Could not unsend message.")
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
      showToast(err?.message || "Could not update reaction.")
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
      showToast(err?.message || "Could not update conversation.")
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
      showToast(err?.message || "Could not leave conversation.")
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
    setNeedsSchemaSetup(false)
    setNeedsUsernameSetup(false)
    setCurrentUser(null)
  }

  async function handleVerifySchema() {
    const res = await chatClient.verifySupabaseSchema()
    if (res.ready && res.profile) {
      setNeedsSchemaSetup(false)
      setCurrentUser(res.profile)
      if (res.needsUsernameSetup) setNeedsUsernameSetup(true)
      return true
    }
    return false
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
    return (
      <div
        className="h-full w-full flex items-center justify-center"
        style={{ backgroundColor: "var(--bg)", color: "var(--text-tertiary)" }}
      >
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    )
  }

  if (needsSchemaSetup) {
    return (
      <SchemaSetupScreen onVerify={handleVerifySchema} onSignOut={handleSignOut} />
    )
  }

  if (!currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(profile, opts = {}) => {
          setNeedsSchemaSetup(false)
          setCurrentUser(profile)
          if (opts.needsUsernameSetup) setNeedsUsernameSetup(true)
        }}
        onNeedsSchemaSetup={() => setNeedsSchemaSetup(true)}
      />
    )
  }

  return (
    <div
      className="h-full w-full flex overflow-hidden relative"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      {/* Left Inbox Sidebar — hidden on mobile when a thread is active */}
      <div
        className={`h-full w-full md:w-auto shrink-0 ${
          selectedConversationId ? "hidden md:flex" : "flex"
        }`}
      >
        <InboxSidebar
          currentUser={currentUser}
          conversations={conversations}
          directoryUsers={directoryUsers}
          directoryVersion={directoryVersion}
          selectedConversationId={selectedConversationId}
          onlineUserIds={onlineUserIds}
          typingByConversation={typingByConv}
          onSelectConversation={handleSelectConversation}
          onStartDmWithUser={handleStartDmWithUser}
          onOpenCompose={() => setShowCompose(true)}
          onOpenProfile={() => setShowProfile(true)}
          onOpenNote={() => setShowNote(true)}
          onSignOut={handleSignOut}
        />
      </div>

      {/* Center Active Thread — hidden on mobile when no thread selected */}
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
          onUnsendMessage={handleUnsendMessage}
          onToggleReaction={handleToggleReaction}
          onTypingChange={(convId, isTyping) => chatClient.sendTyping(convId, isTyping)}
          onOpenCompose={() => setShowCompose(true)}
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

      {/* Quiet bottom toast */}
      {toast && (
        <div
          role="status"
          className="animate-origin-in fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[13px] font-medium"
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
  )
}
