import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'
import type {
  ActivityLogItem,
  ContextCategory,
  ContextStatus,
  Project,
  ProjectContextItem,
  ProjectHealth,
  ProjectStatus,
  ProjectTechStack,
  ProjectType,
} from '@/types/project'

const PROJECTS_KEY = 'projectpilot:projects'
const CONTEXT_KEY = 'projectpilot:project_context'
const ACTIVITY_KEY = 'projectpilot:activity_logs'

export interface CreateProjectInput {
  name: string
  description: string
  projectType: ProjectType
  isExisting: boolean
  techStack: ProjectTechStack
  repoUrl?: string
  restrictions: string
}

export interface CreateContextInput {
  projectId: string
  category: ContextCategory
  title: string
  content: string
  source: string
  status: ContextStatus
  notes: string
}

function mapProjectRow(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    description: String(row.description ?? ''),
    projectType: (row.project_type as ProjectType) ?? 'web_app',
    isExisting: Boolean(row.is_existing),
    techStack: (row.tech_stack as ProjectTechStack) ?? {},
    repoUrl: row.repo_url ? String(row.repo_url) : undefined,
    restrictions: String(row.restrictions ?? ''),
    status: (row.status as ProjectStatus) ?? 'active',
    healthStatus: (row.health_status as ProjectHealth) ?? 'unverified',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

function mapContextRow(row: Record<string, unknown>): ProjectContextItem {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    userId: String(row.user_id),
    category: row.category as ContextCategory,
    title: String(row.title),
    content: String(row.content),
    source: String(row.source ?? 'user_input'),
    status: (row.status as ContextStatus) ?? 'unverified',
    lastVerifiedAt: row.last_verified_at
      ? String(row.last_verified_at)
      : undefined,
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

function mapActivityRow(row: Record<string, unknown>): ActivityLogItem {
  return {
    id: String(row.id),
    projectId: row.project_id ? String(row.project_id) : undefined,
    userId: String(row.user_id),
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    action: String(row.action),
    summary: String(row.summary),
    createdAt: String(row.created_at),
  }
}

export async function listProjects(userId: string): Promise<Project[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) =>
      mapProjectRow(row as Record<string, unknown>),
    )
  }

  return readLocalList<Project>(PROJECTS_KEY)
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getProjectById(
  userId: string,
  projectId: string,
): Promise<Project | null> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? mapProjectRow(data as Record<string, unknown>) : null
  }

  return (
    readLocalList<Project>(PROJECTS_KEY).find(
      (p) => p.id === projectId && p.userId === userId,
    ) ?? null
  )
}

export async function createProject(
  userId: string,
  input: CreateProjectInput,
): Promise<Project> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('projects')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        description: input.description.trim(),
        project_type: input.projectType,
        is_existing: input.isExisting,
        tech_stack: input.techStack,
        repo_url: input.repoUrl?.trim() || null,
        restrictions: input.restrictions.trim(),
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    const created = mapProjectRow(data as Record<string, unknown>)
    await logActivity(userId, {
      projectId: created.id,
      entityType: 'project',
      entityId: created.id,
      action: 'created',
      summary: `Created project "${created.name}"`,
    })
    return created
  }

  const project: Project = {
    id: crypto.randomUUID(),
    userId,
    name: input.name.trim(),
    description: input.description.trim(),
    projectType: input.projectType,
    isExisting: input.isExisting,
    techStack: input.techStack,
    repoUrl: input.repoUrl?.trim() || undefined,
    restrictions: input.restrictions.trim(),
    status: 'active',
    healthStatus: 'unverified',
    createdAt: now,
    updatedAt: now,
  }

  const all = readLocalList<Project>(PROJECTS_KEY)
  writeLocalList(PROJECTS_KEY, [project, ...all])
  await logActivity(userId, {
    projectId: project.id,
    entityType: 'project',
    entityId: project.id,
    action: 'created',
    summary: `Created project "${project.name}"`,
  })
  return project
}

export async function updateProject(
  userId: string,
  projectId: string,
  updates: Partial<
    Pick<
      Project,
      | 'name'
      | 'description'
      | 'projectType'
      | 'isExisting'
      | 'techStack'
      | 'repoUrl'
      | 'restrictions'
      | 'status'
      | 'healthStatus'
    >
  >,
): Promise<Project> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const payload: Record<string, unknown> = { updated_at: now }
    if (updates.name !== undefined) payload.name = updates.name.trim()
    if (updates.description !== undefined)
      payload.description = updates.description.trim()
    if (updates.projectType !== undefined)
      payload.project_type = updates.projectType
    if (updates.isExisting !== undefined)
      payload.is_existing = updates.isExisting
    if (updates.techStack !== undefined) payload.tech_stack = updates.techStack
    if (updates.repoUrl !== undefined)
      payload.repo_url = updates.repoUrl.trim() || null
    if (updates.restrictions !== undefined)
      payload.restrictions = updates.restrictions.trim()
    if (updates.status !== undefined) payload.status = updates.status
    if (updates.healthStatus !== undefined)
      payload.health_status = updates.healthStatus

    const { data, error } = await supabase
      .from('projects')
      .update(payload)
      .eq('id', projectId)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    const updated = mapProjectRow(data as Record<string, unknown>)
    await logActivity(userId, {
      projectId: updated.id,
      entityType: 'project',
      entityId: updated.id,
      action: updates.status === 'archived' ? 'archived' : 'updated',
      summary:
        updates.status === 'archived'
          ? `Archived project "${updated.name}"`
          : `Updated project "${updated.name}"`,
    })
    return updated
  }

  const all = readLocalList<Project>(PROJECTS_KEY)
  const index = all.findIndex((p) => p.id === projectId && p.userId === userId)
  if (index === -1) throw new Error('Project not found.')
  const updated: Project = { ...all[index], ...updates, updatedAt: now }
  all[index] = updated
  writeLocalList(PROJECTS_KEY, all)
  await logActivity(userId, {
    projectId: updated.id,
    entityType: 'project',
    entityId: updated.id,
    action: updates.status === 'archived' ? 'archived' : 'updated',
    summary:
      updates.status === 'archived'
        ? `Archived project "${updated.name}"`
        : `Updated project "${updated.name}"`,
  })
  return updated
}

export async function deleteProject(
  userId: string,
  projectId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    await logActivity(userId, {
      entityType: 'project',
      entityId: projectId,
      action: 'deleted',
      summary: 'Deleted project',
    })
    return
  }

  const projects = readLocalList<Project>(PROJECTS_KEY)
  const target = projects.find(
    (p) => p.id === projectId && p.userId === userId,
  )
  writeLocalList(
    PROJECTS_KEY,
    projects.filter((p) => !(p.id === projectId && p.userId === userId)),
  )
  writeLocalList(
    CONTEXT_KEY,
    readLocalList<ProjectContextItem>(CONTEXT_KEY).filter(
      (c) => !(c.projectId === projectId && c.userId === userId),
    ),
  )
  await logActivity(userId, {
    entityType: 'project',
    entityId: projectId,
    action: 'deleted',
    summary: `Deleted project "${target?.name ?? projectId}"`,
  })
}

export async function listProjectContext(
  userId: string,
  projectId: string,
): Promise<ProjectContextItem[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('project_context')
      .select('*')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) =>
      mapContextRow(row as Record<string, unknown>),
    )
  }

  return readLocalList<ProjectContextItem>(CONTEXT_KEY)
    .filter((c) => c.projectId === projectId && c.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function addProjectContext(
  userId: string,
  input: CreateContextInput,
): Promise<ProjectContextItem> {
  const now = new Date().toISOString()
  const verifiedAt = input.status === 'confirmed' ? now : undefined

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('project_context')
      .insert({
        project_id: input.projectId,
        user_id: userId,
        category: input.category,
        title: input.title.trim(),
        content: input.content.trim(),
        source: input.source.trim() || 'user_input',
        status: input.status,
        last_verified_at: verifiedAt ?? null,
        notes: input.notes.trim(),
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    const item = mapContextRow(data as Record<string, unknown>)
    await logActivity(userId, {
      projectId: input.projectId,
      entityType: 'project_context',
      entityId: item.id,
      action: 'added',
      summary: `Added context "${item.title}" (${item.status})`,
    })
    return item
  }

  const item: ProjectContextItem = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    userId,
    category: input.category,
    title: input.title.trim(),
    content: input.content.trim(),
    source: input.source.trim() || 'user_input',
    status: input.status,
    lastVerifiedAt: verifiedAt,
    notes: input.notes.trim(),
    createdAt: now,
    updatedAt: now,
  }

  const all = readLocalList<ProjectContextItem>(CONTEXT_KEY)
  writeLocalList(CONTEXT_KEY, [item, ...all])
  await logActivity(userId, {
    projectId: input.projectId,
    entityType: 'project_context',
    entityId: item.id,
    action: 'added',
    summary: `Added context "${item.title}" (${item.status})`,
  })
  return item
}

export async function updateContextStatus(
  userId: string,
  contextId: string,
  status: ContextStatus,
): Promise<ProjectContextItem> {
  const now = new Date().toISOString()
  const verifiedAt = status === 'confirmed' ? now : undefined

  if (shouldUseRemote(userId) && supabase) {
    const payload: Record<string, unknown> = { status, updated_at: now }
    if (verifiedAt) payload.last_verified_at = verifiedAt

    const { data, error } = await supabase
      .from('project_context')
      .update(payload)
      .eq('id', contextId)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapContextRow(data as Record<string, unknown>)
  }

  const all = readLocalList<ProjectContextItem>(CONTEXT_KEY)
  const idx = all.findIndex((c) => c.id === contextId && c.userId === userId)
  if (idx === -1) throw new Error('Context item not found.')
  const updated: ProjectContextItem = {
    ...all[idx],
    status,
    lastVerifiedAt: verifiedAt ?? all[idx].lastVerifiedAt,
    updatedAt: now,
  }
  all[idx] = updated
  writeLocalList(CONTEXT_KEY, all)
  return updated
}

export async function deleteProjectContext(
  userId: string,
  contextId: string,
): Promise<void> {
  if (shouldUseRemote(userId) && supabase) {
    const { error } = await supabase
      .from('project_context')
      .delete()
      .eq('id', contextId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const all = readLocalList<ProjectContextItem>(CONTEXT_KEY)
  writeLocalList(
    CONTEXT_KEY,
    all.filter((c) => !(c.id === contextId && c.userId === userId)),
  )
}

export async function listActivityLogs(
  userId: string,
  projectId?: string,
): Promise<ActivityLogItem[]> {
  if (shouldUseRemote(userId) && supabase) {
    let query = supabase
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25)
    if (projectId) query = query.eq('project_id', projectId)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) =>
      mapActivityRow(row as Record<string, unknown>),
    )
  }

  return readLocalList<ActivityLogItem>(ACTIVITY_KEY)
    .filter((a) => a.userId === userId && (!projectId || a.projectId === projectId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 25)
}

export async function logActivity(
  userId: string,
  entry: {
    projectId?: string
    entityType: string
    entityId: string
    action: string
    summary: string
  },
): Promise<void> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    await supabase.from('activity_logs').insert({
      user_id: userId,
      project_id: entry.projectId ?? null,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      action: entry.action,
      summary: entry.summary,
    })
    return
  }

  const item: ActivityLogItem = {
    id: crypto.randomUUID(),
    userId,
    projectId: entry.projectId,
    entityType: entry.entityType,
    entityId: entry.entityId,
    action: entry.action,
    summary: entry.summary,
    createdAt: now,
  }
  const all = readLocalList<ActivityLogItem>(ACTIVITY_KEY)
  writeLocalList(ACTIVITY_KEY, [item, ...all].slice(0, 100))
}
