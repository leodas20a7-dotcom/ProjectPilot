import type { ExperienceMode, RiskLevel, TargetAgent } from './workspace'

export type TaskCategory =
  | 'new_project'
  | 'feature_development'
  | 'bug_investigation'
  | 'bug_fixing'
  | 'code_review'
  | 'architecture_audit'
  | 'database_investigation'
  | 'database_modification'
  | 'security_audit'
  | 'performance_optimization'
  | 'ui_ux_improvement'
  | 'testing'
  | 'deployment'
  | 'production_maintenance'
  | 'documentation'
  | 'code_refactoring'

export type DetailLevel = 'concise' | 'detailed'

export interface PromptSections {
  projectBackground: string
  taskObjective: string
  currentSituation: string
  technicalContext: string
  investigationInstructions: string
  implementationInstructions: string
  scopeAndComponents: string
  restrictions: string
  riskAndApproval: string
  expectedDeliverables: string
  testingCriteria: string
  reportingFormat: string
}

export interface PromptQualityCheck {
  label: string
  passed: boolean
}

export interface GeneratedPromptResult {
  taskTitle: string
  riskLevel: RiskLevel
  missingInformation: string[]
  clarifyingQuestions: string[]
  sections: PromptSections
  renderedText: string
  qualityChecks: PromptQualityCheck[]
  sourceEngine: 'edge_function' | 'local_deterministic'
}

export interface PromptVersion {
  id: string
  promptId: string
  userId: string
  versionNumber: number
  sections: PromptSections
  renderedText: string
  changeSummary: string
  createdAt: string
}

export interface SavedPrompt {
  id: string
  projectId: string | null
  userId: string
  title: string
  taskCategory: TaskCategory
  targetAgent: TargetAgent
  mode: ExperienceMode
  riskLevel: RiskLevel
  currentVersionId: string
  createdAt: string
  updatedAt: string
}

export interface PromptNote {
  id: string
  userId: string
  title: string
  content: string
  notes: string
  createdAt: string
  updatedAt: string
}

export const TASK_CATEGORIES: { value: TaskCategory; label: string }[] = [
  { value: 'new_project', label: 'New project development' },
  { value: 'feature_development', label: 'Feature development' },
  { value: 'bug_investigation', label: 'Bug investigation' },
  { value: 'bug_fixing', label: 'Bug fixing' },
  { value: 'code_review', label: 'Code review' },
  { value: 'architecture_audit', label: 'Architecture audit' },
  { value: 'database_investigation', label: 'Database investigation' },
  { value: 'database_modification', label: 'Database modification planning' },
  { value: 'security_audit', label: 'Security audit' },
  { value: 'performance_optimization', label: 'Performance optimization' },
  { value: 'ui_ux_improvement', label: 'UI/UX improvement' },
  { value: 'testing', label: 'Testing' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'production_maintenance', label: 'Production maintenance' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'code_refactoring', label: 'Code refactoring' },
]

export const TARGET_AGENTS: { value: TargetAgent; label: string; hint: string }[] = [
  { value: 'antigravity', label: 'Antigravity', hint: 'Stage-gated protocol with verification' },
  { value: 'cursor', label: 'Cursor', hint: 'Composer / Agent file-scoped rules' },
  { value: 'claude_code', label: 'Claude Code', hint: 'CLI-first inspect-plan-verify format' },
  { value: 'codex', label: 'OpenAI Codex', hint: 'Task spec with strict diff & test gates' },
  { value: 'generic', label: 'Generic AI Agent', hint: 'Portable Markdown instruction spec' },
]

export const SECTION_LABELS: { key: keyof PromptSections; label: string }[] = [
  { key: 'projectBackground', label: '1. Project Background' },
  { key: 'taskObjective', label: '2. Task Objective' },
  { key: 'currentSituation', label: '3. Current Situation' },
  { key: 'technicalContext', label: '4. Relevant Technical Context' },
  { key: 'investigationInstructions', label: '5. Investigation Instructions' },
  { key: 'implementationInstructions', label: '6. Implementation Instructions' },
  { key: 'scopeAndComponents', label: '7. Scope & Affected Components' },
  { key: 'restrictions', label: '8. Restrictions' },
  { key: 'riskAndApproval', label: '9. Risk & Approval Requirements' },
  { key: 'expectedDeliverables', label: '10. Expected Deliverables' },
  { key: 'testingCriteria', label: '11. Testing & Acceptance Criteria' },
  { key: 'reportingFormat', label: '12. Final Reporting Format' },
]
