import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'

export interface NoteFolder {
  id: string
  userId: string
  name: string
  createdAt: string
}

export interface LoginEntry {
  id: string
  service: string
  username: string
  password: string
}

export type NotePayload =
  | {
      kind: 'logins'
      logins: LoginEntry[]
      notes?: string
      pinned?: boolean
    }
  | {
      kind: 'note'
      text: string
      pinned?: boolean
    }

export interface DecryptedNoteResult {
  payload: NotePayload
  encrypted: boolean
  decryptError?: boolean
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
const ENC_PREFIX = 'ppvault:v1:'

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64)
  const buf = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

/** Hash secret password client-side with SHA-256 before storing/comparing. */
export async function hashSecretPassword(secret: string): Promise<string> {
  const bytes = new TextEncoder().encode(secret)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Derive an AES-GCM 256-bit key in memory from the user's secret password. */
export async function deriveVaultKey(
  secret: string,
  userId: string,
): Promise<CryptoKey> {
  const enc = new TextEncoder()
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(`${userId}:projectpilot-vault-v1`),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/** Export AES-GCM key to base64 for temporary sessionStorage use. */
export async function exportVaultKey(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', key)
  return bytesToBase64(new Uint8Array(raw))
}

/** Import AES-GCM key from base64 stored in sessionStorage. */
export async function importVaultKey(rawBase64: string): Promise<CryptoKey> {
  const bytes = base64ToBytes(rawBase64)
  return crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/** Encrypt a structured note or login payload client-side using AES-GCM. */
export async function encryptVaultPayload(
  payload: NotePayload,
  key: CryptoKey,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(JSON.stringify(payload))
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded,
  )
  return `${ENC_PREFIX}${JSON.stringify({
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipherBuffer)),
  })}`
}

/** Decrypt an encrypted vault payload, or parse legacy plaintext notes safely. */
export async function decryptVaultPayload(
  rawContent: string,
  key: CryptoKey | null,
): Promise<DecryptedNoteResult> {
  if (!rawContent.startsWith(ENC_PREFIX)) {
    return {
      payload: { kind: 'note', text: rawContent },
      encrypted: false,
    }
  }

  if (!key) {
    return {
      payload: {
        kind: 'note',
        text: 'Locked entry — unlock with your secret password to view.',
      },
      encrypted: true,
      decryptError: true,
    }
  }

  try {
    const parsed = JSON.parse(rawContent.slice(ENC_PREFIX.length)) as {
      iv: string
      data: string
    }
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(parsed.iv) },
      key,
      base64ToBytes(parsed.data),
    )
    const json = new TextDecoder().decode(plainBuffer)
    const payload = JSON.parse(json) as NotePayload
    return { payload, encrypted: true }
  } catch {
    return {
      payload: {
        kind: 'note',
        text: 'Unable to decrypt this entry with the current vault key.',
      },
      encrypted: true,
      decryptError: true,
    }
  }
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
