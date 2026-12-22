import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'

export type ImplementationStatus = 'pending' | 'need_review' | 'done'

export interface PendingImplementation {
  id: string
  userId: string
  projectId: string
  heading: string
  description: string
  status: ImplementationStatus
  remarks: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'projectpilot:pending_implementations'

function mapRow(row: Record<string, unknown>): PendingImplementation {
  const statusRaw = String(row.status ?? 'pending')
  const status: ImplementationStatus =
    statusRaw === 'need_review' || statusRaw === 'done' ? statusRaw : 'pending'

  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: String(row.project_id),
    heading: String(row.heading ?? ''),
    description: String(row.description ?? ''),
    status,
    remarks: row.remarks ? String(row.remarks) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

export async function listImplementations(
  userId: string,
): Promise<PendingImplementation[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('pending_implementations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapRow(r as Record<string, unknown>))
  }

  return readLocalList<PendingImplementation>(STORAGE_KEY)
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function createImplementation(
  userId: string,
  input: {
    projectId: string
    heading: string
    description: string
  },
): Promise<PendingImplementation> {
  const heading = input.heading.trim()
  const description = input.description.trim()
  if (!input.projectId) throw new Error('Please select a project.')
  if (!heading) throw new Error('Heading is required.')

  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('pending_implementations')
      .insert({
        user_id: userId,
        project_id: input.projectId,
        heading,
        description,
        status: 'pending',
        remarks: null,
        completed_at: null,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapRow(data as Record<string, unknown>)
  }

  const created: PendingImplementation = {
    id: crypto.randomUUID(),
    userId,
    projectId: input.projectId,
    heading,
    description,
    status: 'pending',
    remarks: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  writeLocalList(STORAGE_KEY, [
    created,
    ...readLocalList<PendingImplementation>(STORAGE_KEY),
  ])
  return created
}

export interface BulkImplementationInput {
  heading: string
  description: string
}

/** Strip raw Markdown syntax for clean 2-line list previews. */
export function stripMarkdownPreview(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\|?[-:\s|]+\|?$/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Parse multi-line (Heading - Description) or single-line comma-separated items. */
export function parseBulkImplementations(
  raw: string,
): BulkImplementationInput[] {
  const trimmed = raw.trim()
  if (!trimmed) return []

  const hasNewlines = trimmed.includes('\n')
  const chunks = hasNewlines
    ? trimmed.split(/\r?\n/)
    : trimmed.split(',')

  return chunks
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(.+?)\s+(?:–|—|-|:)\s+(.+)$/)
      if (match) {
        return {
          heading: match[1].trim(),
          description: match[2].trim(),
        }
      }
      return { heading: line, description: '' }
    })
}

export async function createBulkImplementations(
  userId: string,
  projectId: string,
  items: BulkImplementationInput[],
): Promise<PendingImplementation[]> {
  const cleaned = items
    .map((item) => ({
      heading: item.heading.trim(),
      description: item.description.trim(),
    }))
    .filter((item) => item.heading.length > 0)
  if (!projectId) throw new Error('Please select a project.')
  if (cleaned.length === 0) throw new Error('Enter at least one item.')

  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const rows = cleaned.map((item) => ({
      user_id: userId,
      project_id: projectId,
      heading: item.heading,
      description: item.description,
      status: 'pending' as const,
      remarks: null,
      completed_at: null,
    }))
    const { data, error } = await supabase
      .from('pending_implementations')
      .insert(rows)
      .select('*')
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapRow(r as Record<string, unknown>))
  }

  const created = cleaned.map((item) => ({
    id: crypto.randomUUID(),
    userId,
    projectId,
    heading: item.heading,
    description: item.description,
    status: 'pending' as const,
    remarks: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  }))
  writeLocalList(STORAGE_KEY, [
    ...created,
    ...readLocalList<PendingImplementation>(STORAGE_KEY),
  ])
  return created
}

export async function updateImplementation(
  userId: string,
  id: string,
  input: {
    projectId: string
    heading: string
    description: string
  },
): Promise<PendingImplementation> {
  const heading = input.heading.trim()
  const description = input.description.trim()
  if (!input.projectId) throw new Error('Please select a project.')
  if (!heading) throw new Error('Heading is required.')

  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('pending_implementations')
      .update({
        project_id: input.projectId,
        heading,
        description,
        updated_at: now,
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapRow(data as Record<string, unknown>)
  }

  const all = readLocalList<PendingImplementation>(STORAGE_KEY)
  let updatedItem: PendingImplementation | null = null
  const next = all.map((item) => {
    if (item.id === id && item.userId === userId) {
      updatedItem = {
        ...item,
        projectId: input.projectId,
        heading,
        description,
        updatedAt: now,
      }
      return updatedItem
    }
    return item
  })
  writeLocalList(STORAGE_KEY, next)
  if (!updatedItem) throw new Error('Item not found.')
  return updatedItem
}

export async function updateImplementationStatus(
  userId: string,
  id: string,
  status: ImplementationStatus,
  remarks?: string | null,
): Promise<PendingImplementation> {
  const now = new Date().toISOString()
  const nextRemarks =
    status === 'need_review' ? (remarks?.trim() || null) : status === 'pending' ? null : remarks ?? null
  const completedAt = status === 'done' ? now : null

  if (shouldUseRemote(userId) && supabase) {
    const updatePayload: Record<string, unknown> = {
      status,
      completed_at: completedAt,
      updated_at: now,
    }
    if (status === 'need_review' || status === 'pending') {
      updatePayload.remarks = nextRemarks
    }

    const { data, error } = await supabase
      .from('pending_implementations')
      .update(updatePayload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapRow(data as Record<string, unknown>)
  }

  const all = readLocalList<PendingImplementation>(STORAGE_KEY)
  let updatedItem: PendingImplementation | null = null
  const next = all.map((item) => {
    if (item.id === id && item.userId === userId) {
      updatedItem = {
        ...item,
        status,
        remarks:
          status === 'need_review' || status === 'pending'
            ? nextRemarks
            : item.remarks,
        completedAt,
        updatedAt: now,
      }
      return updatedItem
    }
    return item
  })
  writeLocalList(STORAGE_KEY, next)
  if (!updatedItem) throw new Error('Item not found.')
  return updatedItem
}

export async function deleteImplementation(
  userId: string,
  id: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('pending_implementations')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  writeLocalList(
    STORAGE_KEY,
    readLocalList<PendingImplementation>(STORAGE_KEY).filter(
      (item) => !(item.id === id && item.userId === userId),
    ),
  )
}
