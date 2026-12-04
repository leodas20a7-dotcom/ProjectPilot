import { logActivity } from '@/lib/projectStore'
import { readLocalList, shouldUseRemote, writeLocalList } from '@/lib/storeUtils'
import { supabase } from '@/lib/supabase'
import type {
  VerificationCategory,
  VerificationResult,
  VerificationStatus,
} from '@/types/quality'

const VERIFICATIONS_KEY = 'projectpilot:verification_results'

export async function listVerificationResults(
  userId: string,
  taskId?: string,
): Promise<VerificationResult[]> {
  if (shouldUseRemote(userId) && supabase) {
    let query = supabase
      .from('verification_results')
      .select('*')
      .eq('user_id', userId)
      .order('verified_at', { ascending: false })
    if (taskId) query = query.eq('task_id', taskId)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      id: String(row.id),
      taskId: row.task_id ? String(row.task_id) : null,
      projectId: row.project_id ? String(row.project_id) : null,
      userId: String(row.user_id),
      checkName: String(row.check_name),
      category: row.category as VerificationCategory,
      expectedResult: String(row.expected_result),
      actualResult: String(row.actual_result),
      status: row.status as VerificationStatus,
      evidence: String(row.evidence ?? ''),
      remainingIssues: String(row.remaining_issues ?? ''),
      verifiedAt: String(row.verified_at),
    }))
  }

  return readLocalList<VerificationResult>(VERIFICATIONS_KEY)
    .filter((v) => v.userId === userId && (!taskId || v.taskId === taskId))
    .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt))
}

export async function recordVerificationResult(
  userId: string,
  input: {
    taskId: string | null
    projectId: string | null
    checkName: string
    category: VerificationCategory
    expectedResult: string
    actualResult: string
    status: VerificationStatus
    evidence: string
    remainingIssues: string
  },
): Promise<VerificationResult> {
  const now = new Date().toISOString()

  if (shouldUseRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('verification_results')
      .insert({
        task_id: input.taskId,
        project_id: input.projectId,
        user_id: userId,
        check_name: input.checkName.trim(),
        category: input.category,
        expected_result: input.expectedResult.trim(),
        actual_result: input.actualResult.trim(),
        status: input.status,
        evidence: input.evidence.trim(),
        remaining_issues: input.remainingIssues.trim(),
        verified_at: now,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)

    await logActivity(userId, {
      projectId: input.projectId ?? undefined,
      entityType: 'verification_result',
      entityId: String(data.id),
      action: input.status,
      summary: `Verification "${input.checkName}": ${input.status.toUpperCase()}`,
    })

    return {
      id: String(data.id),
      taskId: input.taskId,
      projectId: input.projectId,
      userId,
      checkName: String(data.check_name),
      category: input.category,
      expectedResult: String(data.expected_result),
      actualResult: String(data.actual_result),
      status: input.status,
      evidence: String(data.evidence ?? ''),
      remainingIssues: String(data.remaining_issues ?? ''),
      verifiedAt: String(data.verified_at),
    }
  }

  const record: VerificationResult = {
    id: crypto.randomUUID(),
    taskId: input.taskId,
    projectId: input.projectId,
    userId,
    checkName: input.checkName.trim(),
    category: input.category,
    expectedResult: input.expectedResult.trim(),
    actualResult: input.actualResult.trim(),
    status: input.status,
    evidence: input.evidence.trim(),
    remainingIssues: input.remainingIssues.trim(),
    verifiedAt: now,
  }
  writeLocalList(VERIFICATIONS_KEY, [
    record,
    ...readLocalList<VerificationResult>(VERIFICATIONS_KEY),
  ])

  await logActivity(userId, {
    projectId: input.projectId ?? undefined,
    entityType: 'verification_result',
    entityId: record.id,
    action: input.status,
    summary: `Verification "${input.checkName}": ${input.status.toUpperCase()}`,
  })

  return record
}
