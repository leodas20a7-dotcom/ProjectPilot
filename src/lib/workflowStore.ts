import { logActivity } from '@/lib/projectStore'
import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'
import {
  suggestIssueCategory,
  suggestIssueSeverity,
  validateStageTransition,
} from '@/lib/workflowEngine'
import {
  STANDARD_STAGES,
  type AgentResponse,
  type ApprovalRecord,
  type IssueCategory,
  type IssueRecord,
  type IssueStatus,
  type StageKey,
  type TaskStage,
  type TaskStatus,
  type WorkflowTask,
  type WorkflowTemplateType,
} from '@/types/workflow'
import type { RiskLevel } from '@/types/workspace'

const TASKS_KEY = 'projectpilot:tasks'
const STAGES_KEY = 'projectpilot:task_stages'
const RESPONSES_KEY = 'projectpilot:agent_responses'
const APPROVALS_KEY = 'projectpilot:approvals'
const ISSUES_KEY = 'projectpilot:issues'

export async function listTasks(userId: string): Promise<WorkflowTask[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      projectId: row.project_id ? String(row.project_id) : null,
      userId: String(row.user_id),
      title: String(row.title),
      objective: String(row.objective),
      templateType: row.template_type as WorkflowTemplateType,
      riskLevel: row.risk_level as RiskLevel,
      currentStage: row.current_stage as StageKey,
      status: row.status as TaskStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
  }

  return readLocalList<WorkflowTask>(TASKS_KEY)
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getTaskDetails(userId: string, taskId: string): Promise<{
  task: WorkflowTask | null
  stages: TaskStage[]
  responses: AgentResponse[]
  approvals: ApprovalRecord[]
}> {
  if (shouldUseRemote(userId) && supabase) {
    const [tRes, sRes, rRes, aRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*')
        .eq('id', taskId)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('task_stages')
        .select('*')
        .eq('task_id', taskId)
        .eq('user_id', userId)
        .order('stage_order', { ascending: true }),
      supabase
        .from('agent_responses')
        .select('*')
        .eq('task_id', taskId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('approvals')
        .select('*')
        .eq('task_id', taskId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
    ])

    if (tRes.error) throw new Error(tRes.error.message)
    if (!tRes.data) {
      return { task: null, stages: [], responses: [], approvals: [] }
    }

    const row = tRes.data
    return {
      task: {
        id: String(row.id),
        projectId: row.project_id ? String(row.project_id) : null,
        userId: String(row.user_id),
        title: String(row.title),
        objective: String(row.objective),
        templateType: row.template_type as WorkflowTemplateType,
        riskLevel: row.risk_level as RiskLevel,
        currentStage: row.current_stage as StageKey,
        status: row.status as TaskStatus,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      },
      stages: (sRes.data ?? []).map((s) => ({
        id: String(s.id),
        taskId: String(s.task_id),
        userId: String(s.user_id),
        stageKey: s.stage_key as StageKey,
        stageLabel: String(s.stage_label),
        stageOrder: Number(s.stage_order),
        status: s.status as TaskStage['status'],
        startedAt: s.started_at ? String(s.started_at) : undefined,
        completedAt: s.completed_at ? String(s.completed_at) : undefined,
      })),
      responses: (rRes.data ?? []).map((r) => ({
        id: String(r.id),
        taskId: String(r.task_id),
        stageId: r.stage_id ? String(r.stage_id) : undefined,
        userId: String(r.user_id),
        rawOutput: String(r.raw_output),
        evidenceNotes: String(r.evidence_notes ?? ''),
        createdAt: String(r.created_at),
      })),
      approvals: (aRes.data ?? []).map((a) => ({
        id: String(a.id),
        taskId: String(a.task_id),
        stageId: a.stage_id ? String(a.stage_id) : undefined,
        userId: String(a.user_id),
        decision: a.decision as ApprovalRecord['decision'],
        riskLevel: a.risk_level as RiskLevel,
        rationale: String(a.rationale ?? ''),
        createdAt: String(a.created_at),
      })),
    }
  }

  const task =
    readLocalList<WorkflowTask>(TASKS_KEY).find(
      (t) => t.id === taskId && t.userId === userId,
    ) ?? null
  if (!task) return { task: null, stages: [], responses: [], approvals: [] }

  return {
    task,
    stages: readLocalList<TaskStage>(STAGES_KEY)
      .filter((s) => s.taskId === taskId && s.userId === userId)
      .sort((a, b) => a.stageOrder - b.stageOrder),
    responses: readLocalList<AgentResponse>(RESPONSES_KEY)
      .filter((r) => r.taskId === taskId && r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    approvals: readLocalList<ApprovalRecord>(APPROVALS_KEY)
      .filter((a) => a.taskId === taskId && a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }
}

export async function createWorkflowTask(
  userId: string,
  input: {
    projectId: string | null
    title: string
    objective: string
    templateType: WorkflowTemplateType
    riskLevel: RiskLevel
  },
): Promise<WorkflowTask> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data: taskRow, error } = await supabase
      .from('tasks')
      .insert({
        project_id: input.projectId,
        user_id: userId,
        title: input.title.trim(),
        objective: input.objective.trim(),
        template_type: input.templateType,
        risk_level: input.riskLevel,
        current_stage: 'request_submitted',
        status: 'active',
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)

    const stageRows = STANDARD_STAGES.map((st, idx) => ({
      task_id: taskRow.id,
      user_id: userId,
      stage_key: st.key,
      stage_label: st.label,
      stage_order: idx + 1,
      status: idx === 0 ? 'in_progress' : 'pending',
      started_at: idx === 0 ? now : null,
    }))
    await supabase.from('task_stages').insert(stageRows)

    await logActivity(userId, {
      projectId: input.projectId ?? undefined,
      entityType: 'task',
      entityId: String(taskRow.id),
      action: 'created',
      summary: `Started workflow "${input.title.trim()}"`,
    })

    return {
      id: String(taskRow.id),
      projectId: input.projectId,
      userId,
      title: String(taskRow.title),
      objective: String(taskRow.objective),
      templateType: taskRow.template_type as WorkflowTemplateType,
      riskLevel: taskRow.risk_level as RiskLevel,
      currentStage: 'request_submitted',
      status: 'active',
      createdAt: String(taskRow.created_at),
      updatedAt: String(taskRow.updated_at),
    }
  }

  const taskId = crypto.randomUUID()
  const task: WorkflowTask = {
    id: taskId,
    projectId: input.projectId,
    userId,
    title: input.title.trim(),
    objective: input.objective.trim(),
    templateType: input.templateType,
    riskLevel: input.riskLevel,
    currentStage: 'request_submitted',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  }
  const stages: TaskStage[] = STANDARD_STAGES.map((st, idx) => ({
    id: crypto.randomUUID(),
    taskId,
    userId,
    stageKey: st.key,
    stageLabel: st.label,
    stageOrder: idx + 1,
    status: idx === 0 ? 'in_progress' : 'pending',
    startedAt: idx === 0 ? now : undefined,
  }))

  writeLocalList(TASKS_KEY, [task, ...readLocalList<WorkflowTask>(TASKS_KEY)])
  writeLocalList(STAGES_KEY, [...readLocalList<TaskStage>(STAGES_KEY), ...stages])

  await logActivity(userId, {
    projectId: input.projectId ?? undefined,
    entityType: 'task',
    entityId: taskId,
    action: 'created',
    summary: `Started workflow "${task.title}"`,
  })

  return task
}

export async function advanceTaskStage(
  userId: string,
  taskId: string,
  targetStage: StageKey,
  verificationPassed = false,
): Promise<void> {
  const details = await getTaskDetails(userId, taskId)
  if (!details.task) throw new Error('Task not found.')
  if (details.task.status === 'paused') {
    throw new Error('Resume the task before advancing stages.')
  }

  const hasExplicitApproval = details.approvals.some(
    (a) => a.decision === 'approved',
  )

  const check = validateStageTransition({
    currentStage: details.task.currentStage,
    targetStage,
    hasExplicitApproval,
    verificationPassed,
  })
  if (!check.allowed) {
    throw new Error(check.reason || 'Transition not permitted.')
  }

  const now = new Date().toISOString()
  const nextStatus: TaskStatus =
    targetStage === 'completed' ? 'completed' : details.task.status

  if (shouldUseRemote(userId) && supabase) {
    await supabase
      .from('tasks')
      .update({
        current_stage: targetStage,
        status: nextStatus,
        updated_at: now,
      })
      .eq('id', taskId)
      .eq('user_id', userId)

    const currentStageRow = details.stages.find(
      (s) => s.stageKey === details.task!.currentStage,
    )
    if (currentStageRow) {
      await supabase
        .from('task_stages')
        .update({ status: 'completed', completed_at: now })
        .eq('id', currentStageRow.id)
    }

    const nextStageRow = details.stages.find((s) => s.stageKey === targetStage)
    if (nextStageRow) {
      await supabase
        .from('task_stages')
        .update({
          status:
            targetStage === 'user_approval'
              ? 'awaiting_approval'
              : targetStage === 'completed'
                ? 'completed'
                : 'in_progress',
          started_at: now,
          completed_at: targetStage === 'completed' ? now : null,
        })
        .eq('id', nextStageRow.id)
    }
    return
  }

  const tasks = readLocalList<WorkflowTask>(TASKS_KEY).map((t) =>
    t.id === taskId
      ? { ...t, currentStage: targetStage, status: nextStatus, updatedAt: now }
      : t,
  )
  writeLocalList(TASKS_KEY, tasks)

  const stages = readLocalList<TaskStage>(STAGES_KEY).map((s) => {
    if (s.taskId !== taskId) return s
    if (s.stageKey === details.task!.currentStage) {
      return { ...s, status: 'completed' as const, completedAt: now }
    }
    if (s.stageKey === targetStage) {
      return {
        ...s,
        status:
          targetStage === 'user_approval'
            ? ('awaiting_approval' as const)
            : targetStage === 'completed'
              ? ('completed' as const)
              : ('in_progress' as const),
        startedAt: now,
        completedAt: targetStage === 'completed' ? now : undefined,
      }
    }
    return s
  })
  writeLocalList(STAGES_KEY, stages)
}

export async function toggleTaskPause(
  userId: string,
  taskId: string,
): Promise<TaskStatus> {
  const details = await getTaskDetails(userId, taskId)
  if (!details.task) throw new Error('Task not found.')
  const nextStatus: TaskStatus =
    details.task.status === 'paused' ? 'active' : 'paused'
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    await supabase
      .from('tasks')
      .update({ status: nextStatus, updated_at: now })
      .eq('id', taskId)
      .eq('user_id', userId)
    return nextStatus
  }

  const tasks = readLocalList<WorkflowTask>(TASKS_KEY).map((t) =>
    t.id === taskId ? { ...t, status: nextStatus, updatedAt: now } : t,
  )
  writeLocalList(TASKS_KEY, tasks)
  return nextStatus
}

export async function submitAgentResponse(
  userId: string,
  taskId: string,
  rawOutput: string,
  evidenceNotes: string,
): Promise<AgentResponse> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('agent_responses')
      .insert({
        task_id: taskId,
        user_id: userId,
        raw_output: rawOutput.trim(),
        evidence_notes: evidenceNotes.trim(),
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return {
      id: String(data.id),
      taskId,
      userId,
      rawOutput: String(data.raw_output),
      evidenceNotes: String(data.evidence_notes ?? ''),
      createdAt: String(data.created_at),
    }
  }

  const item: AgentResponse = {
    id: crypto.randomUUID(),
    taskId,
    userId,
    rawOutput: rawOutput.trim(),
    evidenceNotes: evidenceNotes.trim(),
    createdAt: now,
  }
  writeLocalList(RESPONSES_KEY, [item, ...readLocalList<AgentResponse>(RESPONSES_KEY)])
  return item
}

export async function recordApprovalDecision(
  userId: string,
  taskId: string,
  decision: 'approved' | 'rejected',
  riskLevel: RiskLevel,
  rationale: string,
): Promise<ApprovalRecord> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('approvals')
      .insert({
        task_id: taskId,
        user_id: userId,
        decision,
        risk_level: riskLevel,
        rationale: rationale.trim(),
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)

    await logActivity(userId, {
      entityType: 'approval',
      entityId: String(data.id),
      action: decision,
      summary: `Recorded explicit ${decision} decision (${riskLevel} risk)`,
    })

    return {
      id: String(data.id),
      taskId,
      userId,
      decision,
      riskLevel,
      rationale: String(data.rationale ?? ''),
      createdAt: String(data.created_at),
    }
  }

  const record: ApprovalRecord = {
    id: crypto.randomUUID(),
    taskId,
    userId,
    decision,
    riskLevel,
    rationale: rationale.trim(),
    createdAt: now,
  }
  writeLocalList(APPROVALS_KEY, [record, ...readLocalList<ApprovalRecord>(APPROVALS_KEY)])

  await logActivity(userId, {
    entityType: 'approval',
    entityId: record.id,
    action: decision,
    summary: `Recorded explicit ${decision} decision (${riskLevel} risk)`,
  })

  return record
}

export async function listIssues(userId: string): Promise<IssueRecord[]> {
  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('issues')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      projectId: row.project_id ? String(row.project_id) : null,
      taskId: row.task_id ? String(row.task_id) : null,
      userId: String(row.user_id),
      title: String(row.title),
      description: String(row.description),
      category: row.category as IssueCategory,
      severity: row.severity as RiskLevel,
      errorLogs: String(row.error_logs ?? ''),
      codeSnippets: String(row.code_snippets ?? ''),
      rootCause: String(row.root_cause ?? ''),
      hypotheses: Array.isArray(row.hypotheses)
        ? (row.hypotheses as string[])
        : [],
      status: row.status as IssueStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
  }

  return readLocalList<IssueRecord>(ISSUES_KEY)
    .filter((i) => i.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function createIssue(
  userId: string,
  input: {
    projectId: string | null
    title: string
    description: string
    errorLogs: string
    codeSnippets: string
    category?: IssueCategory
    severity?: RiskLevel
  },
): Promise<IssueRecord> {
  const category =
    input.category ?? suggestIssueCategory(input.description, input.errorLogs)
  const severity =
    input.severity ?? suggestIssueSeverity(category, input.description)

  // Automatically create an investigation-first workflow task for the issue
  const linkedTask = await createWorkflowTask(userId, {
    projectId: input.projectId,
    title: `Issue: ${input.title.trim()}`,
    objective: input.description.trim(),
    templateType: 'issue_investigation_fixing',
    riskLevel: severity,
  })

  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('issues')
      .insert({
        project_id: input.projectId,
        task_id: linkedTask.id,
        user_id: userId,
        title: input.title.trim(),
        description: input.description.trim(),
        category,
        severity,
        error_logs: input.errorLogs.trim(),
        code_snippets: input.codeSnippets.trim(),
        status: 'investigating',
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)

    return {
      id: String(data.id),
      projectId: input.projectId,
      taskId: linkedTask.id,
      userId,
      title: String(data.title),
      description: String(data.description),
      category,
      severity,
      errorLogs: String(data.error_logs ?? ''),
      codeSnippets: String(data.code_snippets ?? ''),
      rootCause: '',
      hypotheses: [],
      status: 'investigating',
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    }
  }

  const issue: IssueRecord = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    taskId: linkedTask.id,
    userId,
    title: input.title.trim(),
    description: input.description.trim(),
    category,
    severity,
    errorLogs: input.errorLogs.trim(),
    codeSnippets: input.codeSnippets.trim(),
    rootCause: '',
    hypotheses: [],
    status: 'investigating',
    createdAt: now,
    updatedAt: now,
  }
  writeLocalList(ISSUES_KEY, [issue, ...readLocalList<IssueRecord>(ISSUES_KEY)])
  return issue
}

export async function updateIssueInvestigation(
  userId: string,
  issueId: string,
  updates: Partial<
    Pick<IssueRecord, 'rootCause' | 'hypotheses' | 'status' | 'severity' | 'category'>
  >,
): Promise<void> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const payload: Record<string, unknown> = { updated_at: now }
    if (updates.rootCause !== undefined) payload.root_cause = updates.rootCause
    if (updates.hypotheses !== undefined) payload.hypotheses = updates.hypotheses
    if (updates.status !== undefined) payload.status = updates.status
    if (updates.severity !== undefined) payload.severity = updates.severity
    if (updates.category !== undefined) payload.category = updates.category

    const { error } = await supabase
      .from('issues')
      .update(payload)
      .eq('id', issueId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const issues = readLocalList<IssueRecord>(ISSUES_KEY).map((i) =>
    i.id === issueId ? { ...i, ...updates, updatedAt: now } : i,
  )
  writeLocalList(ISSUES_KEY, issues)
}
