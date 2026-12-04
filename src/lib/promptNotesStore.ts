import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'
import type { PromptNote } from '@/types/prompt'

const PROMPT_NOTES_KEY = 'projectpilot:prompt_notes'

export async function listPromptNotes(userId: string): Promise<PromptNote[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('prompt_templates')
      .select('*')
      .eq('is_system', false)
      .eq('template_structure->>user_id', userId)
      .order('created_at', { ascending: false })
    if (!error && data) {
      return data.map((row) => {
        const structure = (row.template_structure as Record<string, string>) ?? {}
        return {
          id: String(row.id),
          userId,
          title: String(row.name),
          content: String(structure.content ?? ''),
          notes: String(structure.notes ?? ''),
          createdAt: String(row.created_at),
          updatedAt: String(row.created_at),
        }
      })
    }
  }

  return readLocalList<PromptNote>(PROMPT_NOTES_KEY)
    .filter((n) => n.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function savePromptNote(
  userId: string,
  input: { title: string; content: string; notes?: string },
): Promise<PromptNote> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('prompt_templates')
      .insert({
        name: input.title.trim(),
        category: 'custom_note',
        agent_target: 'generic',
        is_system: false,
        template_structure: {
          user_id: userId,
          content: input.content.trim(),
          notes: input.notes?.trim() ?? '',
        },
      })
      .select('*')
      .single()
    if (!error && data) {
      return {
        id: String(data.id),
        userId,
        title: input.title.trim(),
        content: input.content.trim(),
        notes: input.notes?.trim() ?? '',
        createdAt: String(data.created_at),
        updatedAt: String(data.created_at),
      }
    }
  }

  const note: PromptNote = {
    id: crypto.randomUUID(),
    userId,
    title: input.title.trim(),
    content: input.content.trim(),
    notes: input.notes?.trim() ?? '',
    createdAt: now,
    updatedAt: now,
  }
  writeLocalList(PROMPT_NOTES_KEY, [
    note,
    ...readLocalList<PromptNote>(PROMPT_NOTES_KEY),
  ])
  return note
}

export async function deletePromptNote(
  userId: string,
  noteId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    await supabase
      .from('prompt_templates')
      .delete()
      .eq('id', noteId)
      .eq('template_structure->>user_id', userId)
  }

  writeLocalList(
    PROMPT_NOTES_KEY,
    readLocalList<PromptNote>(PROMPT_NOTES_KEY).filter(
      (n) => !(n.id === noteId && n.userId === userId),
    ),
  )
}
