import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MessagesSquare, Reply, Send, Trash2, X } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import {
  CHAT_TAGS,
  deleteChatMessage,
  listChatMessages,
  sendChatMessage,
  subscribeToChatMessages,
  type ChatMessage,
  type ChatTag,
} from '@/lib/chatStore'

const TAG_TONE: Record<ChatTag, BadgeTone> = {
  general: 'neutral',
  help: 'amber',
  bug: 'rose',
  prompt_tip: 'indigo',
  showcase: 'emerald',
}

function renderMessageWithMentions(text: string, isOwn: boolean) {
  const parts = text.split(/(@[A-Za-z0-9_.-]+)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={`${part}-${idx}`}
          className={
            isOwn
              ? 'font-semibold text-indigo-100 underline decoration-indigo-300'
              : 'font-semibold text-indigo-600 dark:text-indigo-400'
          }
        >
          {part}
        </span>
      )
    }
    return part
  })
}

/** Friendly group chat with topic tags, quoted replies, and @mentions. */
export function CommunityChatPage() {
  const { user, isDemoMode } = useAuth()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [filterTag, setFilterTag] = useState<ChatTag | 'all'>('all')
  const [selectedTag, setSelectedTag] = useState<ChatTag>('general')
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      if (!user) return
      setLoading(true)
      try {
        const list = await listChatMessages(user.id)
        if (active) setMessages(list)
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load messages.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    const unsubscribe = subscribeToChatMessages(user.id, (incoming) => {
      setMessages((prev) =>
        prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming],
      )
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [user])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, filterTag])

  const handleSend = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !draft.trim()) return
    setSending(true)
    setError(null)
    try {
      const created = await sendChatMessage(user.id, {
        senderName: user.displayName || user.email.split('@')[0],
        message: draft,
        tag: selectedTag,
        replyTo,
      })
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      )
      setDraft('')
      setReplyTo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.')
    } finally {
      setSending(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!user || !pendingDeleteId) return
    setDeleting(true)
    try {
      await deleteChatMessage(user.id, pendingDeleteId)
      setMessages((prev) => prev.filter((m) => m.id !== pendingDeleteId))
      setPendingDeleteId(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleMention = (name: string) => {
    const clean = name.replace(/\s+/g, '')
    setDraft((prev) =>
      prev.includes(`@${clean}`)
        ? prev
        : `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${clean} `,
    )
    inputRef.current?.focus()
  }

  const handleStartReply = (msg: ChatMessage) => {
    setReplyTo(msg)
    inputRef.current?.focus()
  }

  const visibleMessages =
    filterTag === 'all'
      ? messages
      : messages.filter((m) => m.tag === filterTag)

  if (loading) {
    return <LoadingScreen label="Loading group chat..." />
  }

  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[460px] flex-col gap-3">
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Community Chat
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Friendly group chat for all ProjectPilot members.
          </p>
        </div>
        <Badge tone={isDemoMode ? 'amber' : 'emerald'}>
          {isDemoMode ? 'Local Mode' : 'Live Group'}
        </Badge>
      </div>

      {/* Topic Filter Pills */}
      <div className="animate-fade-up flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilterTag('all')}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
            filterTag === 'all'
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          All
        </button>
        {CHAT_TAGS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setFilterTag(t.value)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filterTag === t.value
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            #{t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      <Card className="animate-fade-up flex min-h-0 flex-1 flex-col p-0">
        {/* Messages Feed */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {visibleMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <MessagesSquare className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium">No messages yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Say hello to start the conversation!
              </p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.userId === user?.id
              const initial = msg.senderName.slice(0, 1).toUpperCase() || 'U'
              const tagLabel =
                CHAT_TAGS.find((t) => t.value === msg.tag)?.label ?? 'General'

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2.5 ${
                    isOwn ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isOwn
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {initial}
                  </div>

                  <div
                    className={`group max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm ${
                      isOwn
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div
                      className={`mb-1 flex flex-wrap items-center gap-2 text-[11px] ${
                        isOwn
                          ? 'text-indigo-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleMention(msg.senderName)}
                        title={`Mention @${msg.senderName}`}
                        className="font-semibold hover:underline cursor-pointer"
                      >
                        {isOwn ? 'You' : msg.senderName}
                      </button>
                      {msg.tag !== 'general' && (
                        <Badge tone={isOwn ? 'indigo' : TAG_TONE[msg.tag]}>
                          #{tagLabel}
                        </Badge>
                      )}
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartReply(msg)}
                        aria-label="Reply to message"
                        className="opacity-75 transition-opacity hover:opacity-100 cursor-pointer"
                      >
                        <Reply className="h-3 w-3" />
                      </button>
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(msg.id)}
                          aria-label="Delete message"
                          className="opacity-75 transition-opacity hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {msg.replyToSender && (
                      <div
                        className={`mb-1.5 rounded-lg border-l-2 px-2.5 py-1 text-xs ${
                          isOwn
                            ? 'border-indigo-200 bg-indigo-700 text-indigo-100'
                            : 'border-indigo-500 bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span className="font-semibold">
                          {msg.replyToSender}:
                        </span>{' '}
                        <span className="line-clamp-1">
                          {msg.replyToPreview}
                        </span>
                      </div>
                    )}

                    <p className="whitespace-pre-wrap break-words leading-relaxed">
                      {renderMessageWithMentions(msg.message, isOwn)}
                    </p>
                  </div>
                </div>
              )
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Replying To Preview Bar */}
        {replyTo && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                Replying to {replyTo.senderName}:
              </span>{' '}
              <span className="truncate text-slate-600 dark:text-slate-300">
                {replyTo.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Message Input Bar */}
        <form
          onSubmit={handleSend}
          className="flex flex-wrap items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
        >
          <div className="w-36 shrink-0">
            <SearchableSelect
              compact
              ariaLabel="Message tag"
              searchPlaceholder="Search tags..."
              value={selectedTag}
              onChange={(val) => setSelectedTag(val as ChatTag)}
              options={CHAT_TAGS.map((t) => ({
                value: t.value,
                label: `#${t.label}`,
              }))}
            />
          </div>
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={2000}
            placeholder="Write a message (click any name to @mention)..."
            className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <Button type="submit" disabled={sending || !draft.trim()}>
            <Send className="h-4 w-4" />
            Send
          </Button>
        </form>
      </Card>

      <ConfirmDeleteModal
        open={Boolean(pendingDeleteId)}
        title="Delete message?"
        description="Are you sure you want to delete this message?"
        deleting={deleting}
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
