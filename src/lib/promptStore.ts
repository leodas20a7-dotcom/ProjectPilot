import { logActivity } from '@/lib/projectStore'
import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'
import type {
  PromptSections,
  PromptVersion,
  SavedPrompt,
  TaskCategory,
} from '@/types/prompt'
import type { ExperienceMode, RiskLevel, TargetAgent } from '@/types/workspace'

const PROMPTS_KEY = 'projectpilot:generated_prompts'
const VERSIONS_KEY = 'projectpilot:prompt_versions'

export interface SavePromptInput {
  projectId: string | null
  title: string
  taskCategory: TaskCategory
  targetAgent: TargetAgent
  mode: ExperienceMode
  riskLevel: RiskLevel
  sections: PromptSections
  renderedText: string
  changeSummary?: string
}

export async function listSavedPrompts(userId: string): Promise<SavedPrompt[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('generated_prompts')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      projectId: row.project_id ? String(row.project_id) : null,
      userId: String(row.user_id),
      title: String(row.title),
      taskCategory: row.task_category as TaskCategory,
      targetAgent: row.target_agent as TargetAgent,
      mode: row.mode as ExperienceMode,
      riskLevel: row.risk_level as RiskLevel,
      currentVersionId: String(row.current_version_id ?? ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
  }

  return readLocalList<SavedPrompt>(PROMPTS_KEY)
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function listPromptVersions(
  userId: string,
  promptId: string,
): Promise<PromptVersion[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('prompt_versions')
      .select('*')
      .eq('prompt_id', promptId)
      .eq('user_id', userId)
      .order('version_number', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      promptId: String(row.prompt_id),
      userId: String(row.user_id),
      versionNumber: Number(row.version_number),
      sections: row.sections as PromptSections,
      renderedText: String(row.rendered_text),
      changeSummary: String(row.change_summary ?? ''),
      createdAt: String(row.created_at),
    }))
  }

  return readLocalList<PromptVersion>(VERSIONS_KEY)
    .filter((v) => v.promptId === promptId && v.userId === userId)
    .sort((a, b) => b.versionNumber - a.versionNumber)
}

export async function saveNewPrompt(
  userId: string,
  input: SavePromptInput,
): Promise<{ prompt: SavedPrompt; version: PromptVersion }> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data: promptRow, error: pErr } = await supabase
      .from('generated_prompts')
      .insert({
        project_id: input.projectId,
        user_id: userId,
        title: input.title,
        task_category: input.taskCategory,
        target_agent: input.targetAgent,
        mode: input.mode,
        risk_level: input.riskLevel,
      })
      .select('*')
      .single()
    if (pErr) throw new Error(pErr.message)

    const { data: verRow, error: vErr } = await supabase
      .from('prompt_versions')
      .insert({
        prompt_id: promptRow.id,
        user_id: userId,
        version_number: 1,
        sections: input.sections,
        rendered_text: input.renderedText,
        change_summary: input.changeSummary ?? 'Initial generation',
      })
      .select('*')
      .single()
    if (vErr) throw new Error(vErr.message)

    await supabase
      .from('generated_prompts')
      .update({ current_version_id: verRow.id })
      .eq('id', promptRow.id)

    await logActivity(userId, {
      projectId: input.projectId ?? undefined,
      entityType: 'generated_prompt',
      entityId: String(promptRow.id),
      action: 'created',
      summary: `Saved prompt "${input.title}" (v1)`,
    })

    return {
      prompt: {
        id: String(promptRow.id),
        projectId: input.projectId,
        userId,
        title: input.title,
        taskCategory: input.taskCategory,
        targetAgent: input.targetAgent,
        mode: input.mode,
        riskLevel: input.riskLevel,
        currentVersionId: String(verRow.id),
        createdAt: String(promptRow.created_at),
        updatedAt: String(promptRow.updated_at),
      },
      version: {
        id: String(verRow.id),
        promptId: String(promptRow.id),
        userId,
        versionNumber: 1,
        sections: input.sections,
        renderedText: input.renderedText,
        changeSummary: input.changeSummary ?? 'Initial generation',
        createdAt: String(verRow.created_at),
      },
    }
  }

  const promptId = crypto.randomUUID()
  const versionId = crypto.randomUUID()
  const prompt: SavedPrompt = {
    id: promptId,
    projectId: input.projectId,
    userId,
    title: input.title,
    taskCategory: input.taskCategory,
    targetAgent: input.targetAgent,
    mode: input.mode,
    riskLevel: input.riskLevel,
    currentVersionId: versionId,
    createdAt: now,
    updatedAt: now,
  }
  const version: PromptVersion = {
    id: versionId,
    promptId,
    userId,
    versionNumber: 1,
    sections: input.sections,
    renderedText: input.renderedText,
    changeSummary: input.changeSummary ?? 'Initial generation',
    createdAt: now,
  }

  writeLocalList(PROMPTS_KEY, [prompt, ...readLocalList<SavedPrompt>(PROMPTS_KEY)])
  writeLocalList(VERSIONS_KEY, [version, ...readLocalList<PromptVersion>(VERSIONS_KEY)])

  await logActivity(userId, {
    projectId: input.projectId ?? undefined,
    entityType: 'generated_prompt',
    entityId: promptId,
    action: 'created',
    summary: `Saved prompt "${input.title}" (v1)`,
  })

  return { prompt, version }
}

export async function addPromptVersion(
  userId: string,
  promptId: string,
  sections: PromptSections,
  renderedText: string,
  changeSummary: string,
): Promise<PromptVersion> {
  const existing = await listPromptVersions(userId, promptId)
  const nextNumber = (existing[0]?.versionNumber ?? 0) + 1
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data: verRow, error } = await supabase
      .from('prompt_versions')
      .insert({
        prompt_id: promptId,
        user_id: userId,
        version_number: nextNumber,
        sections,
        rendered_text: renderedText,
        change_summary: changeSummary,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)

    await supabase
      .from('generated_prompts')
      .update({ current_version_id: verRow.id, updated_at: now })
      .eq('id', promptId)

    return {
      id: String(verRow.id),
      promptId,
      userId,
      versionNumber: nextNumber,
      sections,
      renderedText,
      changeSummary,
      createdAt: String(verRow.created_at),
    }
  }

  const version: PromptVersion = {
    id: crypto.randomUUID(),
    promptId,
    userId,
    versionNumber: nextNumber,
    sections,
    renderedText,
    changeSummary,
    createdAt: now,
  }
  writeLocalList(VERSIONS_KEY, [version, ...readLocalList<PromptVersion>(VERSIONS_KEY)])

  const prompts = readLocalList<SavedPrompt>(PROMPTS_KEY).map((p) =>
    p.id === promptId
      ? { ...p, currentVersionId: version.id, updatedAt: now }
      : p,
  )
  writeLocalList(PROMPTS_KEY, prompts)
  return version
}
