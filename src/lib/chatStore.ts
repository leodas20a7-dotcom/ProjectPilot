import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'

export type ChatTag = 'general' | 'help' | 'bug' | 'prompt_tip' | 'showcase'

export const CHAT_TAGS: { value: ChatTag; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'help', label: 'Help' },
  { value: 'bug', label: 'Bug' },
  { value: 'prompt_tip', label: 'Prompt Tip' },
  { value: 'showcase', label: 'Showcase' },
]

export interface ChatMessage {
  id: string
  userId: string
  senderName: string
  message: string
  tag: ChatTag
  replyToId?: string
  replyToSender?: string
  replyToPreview?: string
  createdAt: string
}

const CHAT_KEY = 'projectpilot:community_chat'

function mapChatRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    senderName: String(row.sender_name),
    message: String(row.message),
    tag: (row.tag as ChatTag) || 'general',
    replyToId: row.reply_to_id ? String(row.reply_to_id) : undefined,
    replyToSender: row.reply_to_sender ? String(row.reply_to_sender) : undefined,
    replyToPreview: row.reply_to_preview
      ? String(row.reply_to_preview)
      : undefined,
    createdAt: String(row.created_at),
  }
}

export async function listChatMessages(userId: string): Promise<ChatMessage[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(100)
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) =>
      mapChatRow(row as Record<string, unknown>),
    )
  }

  return readLocalList<ChatMessage>(CHAT_KEY)
    .map((m) => ({ ...m, tag: m.tag ?? 'general' }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-100)
}

export async function sendChatMessage(
  userId: string,
  input: {
    senderName: string
    message: string
    tag: ChatTag
    replyTo?: ChatMessage | null
  },
): Promise<ChatMessage> {
  const trimmed = input.message.trim()
  if (!trimmed) throw new Error('Message cannot be empty.')
  const now = new Date().toISOString()

  const replyPreview = input.replyTo
    ? input.replyTo.message.slice(0, 90)
    : undefined

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        user_id: userId,
        sender_name: input.senderName.trim() || 'Developer',
        message: trimmed,
        tag: input.tag,
        reply_to_id: input.replyTo?.id ?? null,
        reply_to_sender: input.replyTo?.senderName ?? null,
        reply_to_preview: replyPreview ?? null,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapChatRow(data as Record<string, unknown>)
  }

  const item: ChatMessage = {
    id: crypto.randomUUID(),
    userId,
    senderName: input.senderName.trim() || 'Developer',
    message: trimmed,
    tag: input.tag,
    replyToId: input.replyTo?.id,
    replyToSender: input.replyTo?.senderName,
    replyToPreview: replyPreview,
    createdAt: now,
  }
  const all = [...readLocalList<ChatMessage>(CHAT_KEY), item].slice(-100)
  writeLocalList(CHAT_KEY, all)
  return item
}

export async function deleteChatMessage(
  userId: string,
  messageId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('chat_messages')
      .delete()
      .eq('id', messageId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  writeLocalList(
    CHAT_KEY,
    readLocalList<ChatMessage>(CHAT_KEY).filter(
      (m) => !(m.id === messageId && m.userId === userId),
    ),
  )
}

export function subscribeToChatMessages(
  userId: string,
  onNewMessage: (msg: ChatMessage) => void,
): () => void {
  if (!shouldUseRemote(userId) || !supabase) {
    return () => {}
  }

  const client = supabase
  const channel = client
    .channel('community_chat_room')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (payload) => {
        onNewMessage(mapChatRow(payload.new as Record<string, unknown>))
      },
    )
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}
