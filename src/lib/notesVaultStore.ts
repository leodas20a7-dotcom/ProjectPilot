import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'

export interface NoteFolder {
  id: string
  userId: string
  name: string
  createdAt: string
}

export interface VaultNote {
  id: string
  userId: string
  folderId: string | null
  title: string
  content: string
  createdAt: string
  updatedAt: string
}

const FOLDERS_KEY = 'projectpilot:note_folders'
const NOTES_KEY = 'projectpilot:user_notes'
const PIN_HASH_PREFIX = 'projectpilot:notes_pin_hash:'

/** Hash secret password client-side with SHA-256 before storing/comparing. */
export async function hashSecretPassword(secret: string): Promise<string> {
  const bytes = new TextEncoder().encode(secret)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function getVaultPasswordHash(
  userId: string,
): Promise<string | null> {
  const localHash = localStorage.getItem(`${PIN_HASH_PREFIX}${userId}`)
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('notes_pin_hash')
      .eq('id', userId)
      .maybeSingle()
    if (!error && data?.notes_pin_hash) {
      const remoteHash = String(data.notes_pin_hash)
      localStorage.setItem(`${PIN_HASH_PREFIX}${userId}`, remoteHash)
      return remoteHash
    }
  }
  return localHash
}

export async function setVaultPassword(
  userId: string,
  secret: string,
): Promise<void> {
  const hash = await hashSecretPassword(secret)
  localStorage.setItem(`${PIN_HASH_PREFIX}${userId}`, hash)

  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          notes_pin_hash: hash,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )
    if (error) throw new Error(error.message)
  }
}

export async function listNoteFolders(userId: string): Promise<NoteFolder[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('note_folders')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      name: String(row.name),
      createdAt: String(row.created_at),
    }))
  }

  return readLocalList<NoteFolder>(FOLDERS_KEY)
    .filter((f) => f.userId === userId)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function createNoteFolder(
  userId: string,
  name: string,
): Promise<NoteFolder> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Folder name is required.')
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('note_folders')
      .insert({ user_id: userId, name: trimmed })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return {
      id: String(data.id),
      userId: String(data.user_id),
      name: String(data.name),
      createdAt: String(data.created_at),
    }
  }

  const folder: NoteFolder = {
    id: crypto.randomUUID(),
    userId,
    name: trimmed,
    createdAt: now,
  }
  writeLocalList(FOLDERS_KEY, [
    ...readLocalList<NoteFolder>(FOLDERS_KEY),
    folder,
  ])
  return folder
}

export async function deleteNoteFolder(
  userId: string,
  folderId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('note_folders')
      .delete()
      .eq('id', folderId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  writeLocalList(
    FOLDERS_KEY,
    readLocalList<NoteFolder>(FOLDERS_KEY).filter(
      (f) => !(f.id === folderId && f.userId === userId),
    ),
  )
  writeLocalList(
    NOTES_KEY,
    readLocalList<VaultNote>(NOTES_KEY).map((n) =>
      n.folderId === folderId ? { ...n, folderId: null } : n,
    ),
  )
}

export async function listVaultNotes(userId: string): Promise<VaultNote[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('user_notes')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      folderId: row.folder_id ? String(row.folder_id) : null,
      title: String(row.title),
      content: String(row.content),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
  }

  return readLocalList<VaultNote>(NOTES_KEY)
    .filter((n) => n.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function saveVaultNote(
  userId: string,
  input: {
    id?: string
    folderId: string | null
    title: string
    content: string
  },
): Promise<VaultNote> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    if (input.id) {
      const { data, error } = await supabase
        .from('user_notes')
        .update({
          folder_id: input.folderId,
          title: input.title.trim(),
          content: input.content.trim(),
          updated_at: now,
        })
        .eq('id', input.id)
        .eq('user_id', userId)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return {
        id: String(data.id),
        userId: String(data.user_id),
        folderId: data.folder_id ? String(data.folder_id) : null,
        title: String(data.title),
        content: String(data.content),
        createdAt: String(data.created_at),
        updatedAt: String(data.updated_at),
      }
    }

    const { data, error } = await supabase
      .from('user_notes')
      .insert({
        user_id: userId,
        folder_id: input.folderId,
        title: input.title.trim(),
        content: input.content.trim(),
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return {
      id: String(data.id),
      userId: String(data.user_id),
      folderId: data.folder_id ? String(data.folder_id) : null,
      title: String(data.title),
      content: String(data.content),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    }
  }

  const all = readLocalList<VaultNote>(NOTES_KEY)
  if (input.id) {
    const updated: VaultNote = {
      id: input.id,
      userId,
      folderId: input.folderId,
      title: input.title.trim(),
      content: input.content.trim(),
      createdAt: all.find((n) => n.id === input.id)?.createdAt ?? now,
      updatedAt: now,
    }
    writeLocalList(
      NOTES_KEY,
      all.map((n) => (n.id === input.id ? updated : n)),
    )
    return updated
  }

  const created: VaultNote = {
    id: crypto.randomUUID(),
    userId,
    folderId: input.folderId,
    title: input.title.trim(),
    content: input.content.trim(),
    createdAt: now,
    updatedAt: now,
  }
  writeLocalList(NOTES_KEY, [created, ...all])
  return created
}

export async function deleteVaultNote(
  userId: string,
  noteId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('user_notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  writeLocalList(
    NOTES_KEY,
    readLocalList<VaultNote>(NOTES_KEY).filter(
      (n) => !(n.id === noteId && n.userId === userId),
    ),
  )
}
