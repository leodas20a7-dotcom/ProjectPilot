import type { RiskLevel } from './workspace'

export type WorkflowTemplateType =
  | 'new_project_planning'
  | 'existing_project_audit'
  | 'feature_development'
  | 'issue_investigation_fixing'
  | 'final_verification'

export type StageKey =
  | 'request_submitted'
  | 'requirements_clarified'
  | 'investigation_prompt'
  | 'investigation_results'
  | 'findings_analyzed'
  | 'plan_proposed'
  | 'user_approval'
  | 'implementation_prompt'
  | 'implementation_results'
  | 'verification_prompt'
  | 'verification_results'
  | 'completed'

export type StageStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'

export type TaskStatus = 'active' | 'paused' | 'completed' | 'blocked'

export interface WorkflowTask {
  id: string
  projectId: string | null
  userId: string
  title: string
  objective: string
  templateType: WorkflowTemplateType
  riskLevel: RiskLevel
  currentStage: StageKey
  status: TaskStatus
  createdAt: string
  updatedAt: string
}

export interface TaskStage {
  id: string
  taskId: string
  userId: string
  stageKey: StageKey
  stageLabel: string
  stageOrder: number
  status: StageStatus
  startedAt?: string
  completedAt?: string
}

export interface AgentResponse {
  id: string
  taskId: string
  stageId?: string
  userId: string
  rawOutput: string
  evidenceNotes: string
  createdAt: string
}

export interface ApprovalRecord {
  id: string
  taskId: string
  stageId?: string
  userId: string
  decision: 'approved' | 'rejected'
  riskLevel: RiskLevel
  rationale: string
  createdAt: string
}

export type IssueCategory =
  | 'bug'
  | 'ui'
  | 'api'
  | 'database'
  | 'auth'
  | 'security'
  | 'performance'
  | 'deployment'
  | 'integration'

export type IssueStatus =
  | 'open'
  | 'investigating'
  | 'awaiting_approval'
  | 'fixing'
  | 'verifying'
  | 'closed'

export interface IssueRecord {
  id: string
  projectId: string | null
  taskId: string | null
  userId: string
  title: string
  description: string
  category: IssueCategory
  severity: RiskLevel
  errorLogs: string
  codeSnippets: string
  rootCause: string
  hypotheses: string[]
  status: IssueStatus
  createdAt: string
  updatedAt: string
}

export const WORKFLOW_TEMPLATES: {
  value: WorkflowTemplateType
  label: string
  description: string
}[] = [
  {
    value: 'new_project_planning',
    label: 'New project planning',
    description: 'Clarify requirements, architecture, and schema before coding.',
  },
  {
    value: 'existing_project_audit',
    label: 'Existing project audit',
    description: 'Read-only inspection of codebase, risks, and tech debt.',
  },
  {
    value: 'feature_development',
    label: 'Feature development',
    description: 'Investigate, plan, approve, implement, and verify a feature.',
  },
  {
    value: 'issue_investigation_fixing',
    label: 'Issue investigation & fixing',
    description: 'Root-cause investigation first, then gated fix and regression check.',
  },
  {
    value: 'final_verification',
    label: 'Final verification',
    description: 'Lint, build, tests, security review, and release readiness.',
  },
]

export const STANDARD_STAGES: { key: StageKey; label: string }[] = [
  { key: 'request_submitted', label: '1. Request Submitted' },
  { key: 'requirements_clarified', label: '2. Requirements Clarified' },
  { key: 'investigation_prompt', label: '3. Investigation Prompt' },
  { key: 'investigation_results', label: '4. Investigation Results' },
  { key: 'findings_analyzed', label: '5. Findings Analyzed' },
  { key: 'plan_proposed', label: '6. Proposed Plan' },
  { key: 'user_approval', label: '7. User Approval' },
  { key: 'implementation_prompt', label: '8. Implementation Prompt' },
  { key: 'implementation_results', label: '9. Implementation Results' },
  { key: 'verification_prompt', label: '10. Verification Prompt' },
  { key: 'verification_results', label: '11. Verification Results' },
  { key: 'completed', label: '12. Completed' },
]

export const ISSUE_CATEGORIES: { value: IssueCategory; label: string }[] = [
  { value: 'bug', label: 'Bug' },
  { value: 'ui', label: 'UI Issue' },
  { value: 'api', label: 'API Issue' },
  { value: 'database', label: 'Database Issue' },
  { value: 'auth', label: 'Authentication Issue' },
  { value: 'security', label: 'Security Issue' },
  { value: 'performance', label: 'Performance Issue' },
  { value: 'deployment', label: 'Deployment Issue' },
  { value: 'integration', label: 'Integration Issue' },
]
