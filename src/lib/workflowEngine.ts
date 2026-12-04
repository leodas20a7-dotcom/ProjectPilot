import {
  STANDARD_STAGES,
  type IssueCategory,
  type StageKey,
} from '../types/workflow.ts'
import type { RiskLevel } from '../types/workspace.ts'

export interface TransitionCheckResult {
  allowed: boolean
  reason?: string
}

export function getStageIndex(stage: StageKey): number {
  return STANDARD_STAGES.findIndex((s) => s.key === stage)
}

/**
 * Deterministic workflow stage transition rules.
 * Enforces explicit approval before implementation and passing verification before completion.
 */
export function validateStageTransition(params: {
  currentStage: StageKey
  targetStage: StageKey
  hasExplicitApproval: boolean
  verificationPassed: boolean
}): TransitionCheckResult {
  const { currentStage, targetStage, hasExplicitApproval, verificationPassed } =
    params

  const currentIdx = getStageIndex(currentStage)
  const targetIdx = getStageIndex(targetStage)

  if (currentIdx === -1 || targetIdx === -1) {
    return { allowed: false, reason: 'Invalid workflow stage.' }
  }

  // Allow returning from user_approval/plan_proposed back to planning on rejection
  if (
    (currentStage === 'user_approval' || currentStage === 'plan_proposed') &&
    (targetStage === 'findings_analyzed' || targetStage === 'plan_proposed')
  ) {
    return { allowed: true }
  }

  // Allow returning from verification_results back to investigation or implementation on failure
  if (
    currentStage === 'verification_results' &&
    (targetStage === 'investigation_prompt' ||
      targetStage === 'implementation_prompt')
  ) {
    return { allowed: true }
  }

  // Prevent skipping forward more than 1 stage
  if (targetIdx > currentIdx + 1) {
    return {
      allowed: false,
      reason: 'Cannot skip intermediate workflow stages.',
    }
  }

  // Gate implementation behind explicit user approval
  const implIdx = getStageIndex('implementation_prompt')
  if (targetIdx >= implIdx && !hasExplicitApproval) {
    return {
      allowed: false,
      reason:
        'Explicit user approval is required before advancing to implementation.',
    }
  }

  // Gate completion behind verification
  if (targetStage === 'completed' && !verificationPassed) {
    return {
      allowed: false,
      reason:
        'Task cannot be marked completed until verification checks pass.',
    }
  }

  return { allowed: true }
}

/** Suggest an issue category from plain-text description and error logs. */
export function suggestIssueCategory(
  description: string,
  errorLogs = '',
): IssueCategory {
  const text = `${description} ${errorLogs}`.toLowerCase()
  if (text.includes('rls') || text.includes('secret') || text.includes('xss') || text.includes('csrf')) {
    return 'security'
  }
  if (text.includes('login') || text.includes('auth') || text.includes('jwt') || text.includes('token')) {
    return 'auth'
  }
  if (text.includes('sql') || text.includes('postgres') || text.includes('migration') || text.includes('database')) {
    return 'database'
  }
  if (text.includes('payment') || text.includes('stripe') || text.includes('webhook')) {
    return 'integration'
  }
  if (text.includes('500') || text.includes('endpoint') || text.includes('fetch') || text.includes('api')) {
    return 'api'
  }
  if (text.includes('slow') || text.includes('latency') || text.includes('memory')) {
    return 'performance'
  }
  if (text.includes('deploy') || text.includes('vercel') || text.includes('build')) {
    return 'deployment'
  }
  if (text.includes('css') || text.includes('layout') || text.includes('button') || text.includes('ui')) {
    return 'ui'
  }
  return 'bug'
}

/** Suggest issue severity based on category and impact keywords. */
export function suggestIssueSeverity(
  category: IssueCategory,
  description: string,
): RiskLevel {
  const text = description.toLowerCase()
  if (
    text.includes('production') ||
    text.includes('payment') ||
    text.includes('data loss') ||
    category === 'security'
  ) {
    return 'critical'
  }
  if (category === 'auth' || category === 'database') return 'high'
  if (category === 'api' || category === 'integration' || category === 'deployment') {
    return 'medium'
  }
  return 'low'
}
