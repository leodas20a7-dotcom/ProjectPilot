import { isSupabaseConfigured, supabase } from './supabase.ts'
import type { Project, ProjectContextItem } from '../types/project.ts'
import {
  SECTION_LABELS,
  type DetailLevel,
  type GeneratedPromptResult,
  type PromptQualityCheck,
  type PromptSections,
  type TaskCategory,
} from '../types/prompt.ts'
import type { ExperienceMode, RiskLevel, TargetAgent } from '../types/workspace.ts'

export interface GeneratePromptInput {
  project: Project | null
  contextItems: ProjectContextItem[]
  userRequest: string
  taskCategory: TaskCategory
  targetAgent: TargetAgent
  mode: ExperienceMode
  detailLevel: DetailLevel
  readOnlyInvestigation?: boolean
  clarificationAnswers?: Record<string, string>
}

const CRITICAL_KEYWORDS = [
  'delete production',
  'drop table',
  'credential rotation',
  'security incident',
  'financial transaction',
]

const HIGH_RISK_KEYWORDS = [
  'payment',
  'stripe',
  'billing',
  'migration',
  'auth',
  'rls',
  'permission',
  'password',
  'database schema',
]

const MEDIUM_RISK_KEYWORDS = [
  'api',
  'endpoint',
  'refactor',
  'business logic',
  'webhook',
  'database',
]

/** Deterministically classify task risk level from category and request text. */
export function classifyRiskLevel(
  taskCategory: TaskCategory,
  userRequest: string,
): RiskLevel {
  const text = userRequest.toLowerCase()
  if (CRITICAL_KEYWORDS.some((kw) => text.includes(kw))) return 'critical'
  if (
    taskCategory === 'database_modification' ||
    taskCategory === 'security_audit' ||
    HIGH_RISK_KEYWORDS.some((kw) => text.includes(kw))
  ) {
    return 'high'
  }
  if (
    taskCategory === 'feature_development' ||
    taskCategory === 'bug_fixing' ||
    taskCategory === 'code_refactoring' ||
    MEDIUM_RISK_KEYWORDS.some((kw) => text.includes(kw))
  ) {
    return 'medium'
  }
  return 'low'
}

/** Detect missing information and generate targeted clarifying questions. */
export function analyzeMissingInformation(
  input: Pick<
    GeneratePromptInput,
    'project' | 'contextItems' | 'userRequest' | 'taskCategory'
  >,
): { missingInformation: string[]; clarifyingQuestions: string[] } {
  const missing: string[] = []
  const questions: string[] = []
  const req = input.userRequest.trim()

  if (req.length < 25) {
    missing.push('Task description is brief and lacks acceptance details.')
    questions.push(
      'What exact behavior should change or be verified when this task is complete?',
    )
  }

  if (!input.project) {
    missing.push('No project selected; tech stack and restrictions are unknown.')
    questions.push(
      'Which framework, backend, and database does this codebase use?',
    )
  } else if (input.contextItems.length === 0) {
    missing.push('No verified project context items attached yet.')
    questions.push(
      'Are there specific files, tables, or constraints the agent must inspect or avoid?',
    )
  }

  if (
    (input.taskCategory === 'bug_investigation' ||
      input.taskCategory === 'bug_fixing') &&
    !req.toLowerCase().includes('error') &&
    !req.toLowerCase().includes('fail') &&
    !req.toLowerCase().includes('log')
  ) {
    missing.push('No error symptom or reproduction steps mentioned.')
    questions.push(
      'What exact error message, HTTP status, or unexpected UI behavior occurs?',
    )
  }

  return { missingInformation: missing, clarifyingQuestions: questions }
}

/** Render 12-section prompt tailored for the selected coding agent. */
export function renderPromptSections(
  title: string,
  sections: PromptSections,
  targetAgent: TargetAgent,
): string {
  const agentHeader: Record<TargetAgent, string> = {
    antigravity: '# Antigravity Engineering Instruction',
    cursor: '# Cursor Agent Task Specification',
    claude_code: '# Claude Code Task Prompt',
    codex: '# OpenAI Codex Execution Spec',
    generic: '# AI Coding Agent Instruction',
  }

  const body = SECTION_LABELS.map(
    ({ key, label }) => `## ${label}\n${sections[key].trim()}`,
  ).join('\n\n')

  return `${agentHeader[targetAgent]}\n**Task:** ${title}\n\n${body}`
}

/** Validate the 8 prompt quality checks defined in Section 9 of the PRD. */
export function runPromptQualityChecks(
  sections: PromptSections,
  riskLevel: RiskLevel,
): PromptQualityCheck[] {
  return [
    {
      label: 'Objective is clear',
      passed: sections.taskObjective.trim().length > 10,
    },
    {
      label: 'Project context is attached',
      passed: sections.technicalContext.trim().length > 10,
    },
    {
      label: 'Implementation boundaries are clear',
      passed: sections.scopeAndComponents.trim().length > 10,
    },
    {
      label: 'Restrictions are included',
      passed: sections.restrictions.trim().length > 10,
    },
    {
      label: 'Expected deliverables are defined',
      passed: sections.expectedDeliverables.trim().length > 10,
    },
    {
      label: 'Testing instructions are present',
      passed: sections.testingCriteria.trim().length > 10,
    },
    {
      label: 'Destructive operations are gated',
      passed:
        riskLevel === 'low' ||
        sections.riskAndApproval.toLowerCase().includes('approval'),
    },
    {
      label: 'Assumptions / verification status identified',
      passed:
        sections.technicalContext.toLowerCase().includes('confirmed') ||
        sections.technicalContext.toLowerCase().includes('unverified') ||
        sections.technicalContext.toLowerCase().includes('inferred'),
    },
  ]
}

function buildDeterministicSections(
  input: GeneratePromptInput,
  riskLevel: RiskLevel,
): PromptSections {
  const isBeginner = input.mode === 'beginner'
  const isConcise = input.detailLevel === 'concise'
  const isReadOnly =
    Boolean(input.readOnlyInvestigation) ||
    input.taskCategory === 'bug_investigation' ||
    input.taskCategory === 'architecture_audit' ||
    input.taskCategory === 'database_investigation' ||
    input.taskCategory === 'security_audit' ||
    input.taskCategory === 'code_review'

  const projectName = input.project?.name ?? 'Unspecified Project'
  const projectDesc =
    input.project?.description || 'Personal software engineering project.'
  const stack = input.project?.techStack
  const stackLine = stack
    ? [
        stack.frontend && `Frontend: ${stack.frontend}`,
        stack.backend && `Backend: ${stack.backend}`,
        stack.database && `Database: ${stack.database}`,
        stack.authentication && `Auth: ${stack.authentication}`,
        stack.hosting && `Hosting: ${stack.hosting}`,
      ]
        .filter(Boolean)
        .join(' | ')
    : 'Tech stack not yet specified (verify from repository files).'

  const confirmedCtx = input.contextItems
    .filter((c) => c.status === 'confirmed')
    .map((c) => `- [CONFIRMED] ${c.title}: ${c.content}`)
  const unverifiedCtx = input.contextItems
    .filter((c) => c.status !== 'confirmed')
    .map((c) => `- [${c.status.toUpperCase()}] ${c.title}: ${c.content}`)

  const clarificationLines = Object.entries(input.clarificationAnswers ?? {})
    .filter(([, ans]) => ans.trim().length > 0)
    .map(([q, ans]) => `- Q: ${q}\n  A: ${ans}`)

  const technicalContext = [
    `Stack: ${stackLine}`,
    confirmedCtx.length > 0
      ? `Confirmed Context:\n${confirmedCtx.join('\n')}`
      : 'Confirmed Context: None recorded yet — inspect repository before assuming.',
    unverifiedCtx.length > 0
      ? `Inferred / Unverified Context (verify before relying on these):\n${unverifiedCtx.join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  const investigationInstructions = isBeginner
    ? '1. Inspect the relevant files first without making any edits.\n2. Explain what you found in plain, simple language.\n3. Confirm which files or database tables are involved before proposing changes.'
    : '1. Perform read-only inspection of relevant modules, schemas, and call sites.\n2. Distinguish confirmed evidence from hypotheses.\n3. Identify side effects, auth/RLS impacts, and dependencies before editing.'

  const implementationInstructions = isReadOnly
    ? 'READ-ONLY INVESTIGATION STAGE: Do NOT modify code, run migrations, or alter data. Present findings and a proposed plan, then wait for explicit user approval.'
    : riskLevel === 'high' || riskLevel === 'critical'
      ? 'GATED IMPLEMENTATION: Only proceed after user approves your investigation findings and plan. Keep edits strictly scoped, avoid unrelated refactoring, and preserve existing data/RLS invariants.'
      : isConcise
        ? 'Implement the approved change cleanly within scope. Reuse existing helpers and avoid unrelated edits.'
        : 'Implement the approved change step by step:\n- Follow existing project conventions and types.\n- Keep changes strictly within the affected components.\n- Do not refactor unrelated code.'

  const restrictions = [
    input.project?.restrictions || 'Avoid unrelated refactoring or unrequested dependency changes.',
    'Do not silently treat inferred or unverified context as confirmed facts.',
    'Never expose secrets, service-role keys, or bypass security/RLS checks.',
  ].join('\n- ')

  const riskAndApproval =
    riskLevel === 'high' || riskLevel === 'critical'
      ? `Risk Level: ${riskLevel.toUpperCase()}. Explicit user approval is REQUIRED before modifying database schemas, auth/permissions, payment logic, or production state.`
      : `Risk Level: ${riskLevel.toUpperCase()}. Confirm scope and findings before destructive or schema-level changes.`

  return {
    projectBackground: `${projectName}: ${projectDesc}`,
    taskObjective: `${input.userRequest.trim()}${
      clarificationLines.length > 0
        ? `\n\nClarifications:\n${clarificationLines.join('\n')}`
        : ''
    }`,
    currentSituation: isBeginner
      ? 'Starting from the user request above. Inspect the current codebase first so nothing is guessed.'
      : `Category: ${input.taskCategory.replace(/_/g, ' ')}. Repository state must be verified via read-only inspection.`,
    technicalContext,
    investigationInstructions,
    implementationInstructions,
    scopeAndComponents: isConcise
      ? 'Limit changes strictly to the files and components directly required by the task objective.'
      : 'Identify all affected frontend components, backend endpoints/functions, and database tables. Exclude unrelated modules.',
    restrictions: `- ${restrictions}`,
    riskAndApproval,
    expectedDeliverables: isReadOnly
      ? '1. Evidence-backed investigation findings\n2. Confirmed root cause vs. hypotheses\n3. Proposed implementation plan for approval'
      : '1. Scoped code changes\n2. Summary of modified files\n3. Verification command outputs',
    testingCriteria: isBeginner
      ? 'Run lint, typecheck, and build (plus relevant tests). Show the exact pass/fail results in simple terms.'
      : 'Execute ESLint/oxlint, TypeScript typecheck, relevant unit/integration tests, and production build. Report exact outputs without skipping checks.',
    reportingFormat:
      'Report: (1) Work completed / Findings, (2) Files affected, (3) Checks & test results, (4) Remaining issues or risks.',
  }
}

/** Generate a 12-section structured prompt via Edge Function or local fallback. */
export async function generateStructuredPrompt(
  input: GeneratePromptInput,
): Promise<GeneratedPromptResult> {
  const riskLevel = classifyRiskLevel(input.taskCategory, input.userRequest)
  const { missingInformation, clarifyingQuestions } =
    analyzeMissingInformation(input)

  const titleBase = input.userRequest.trim().split('\n')[0].slice(0, 64)
  const taskTitle = titleBase || 'Untitled Engineering Task'

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke(
        'generate-prompt',
        {
          body: {
            projectName: input.project?.name ?? 'Unspecified',
            projectDescription: input.project?.description ?? '',
            techStack: input.project?.techStack ?? {},
            restrictions: input.project?.restrictions ?? '',
            contextItems: input.contextItems.map((c) => ({
              category: c.category,
              title: c.title,
              content: c.content,
              status: c.status,
            })),
            userRequest: input.userRequest,
            taskCategory: input.taskCategory,
            targetAgent: input.targetAgent,
            mode: input.mode,
            detailLevel: input.detailLevel,
            workflowStage: input.readOnlyInvestigation
              ? 'investigation'
              : 'implementation',
            clarificationAnswers: input.clarificationAnswers ?? {},
          },
        },
      )

      if (!error && data?.sections) {
        const sections = data.sections as PromptSections
        const resolvedTitle = String(data.taskTitle || taskTitle)
        const resolvedRisk = (data.riskLevel as RiskLevel) || riskLevel
        return {
          taskTitle: resolvedTitle,
          riskLevel: resolvedRisk,
          missingInformation: Array.isArray(data.missingInformation)
            ? data.missingInformation
            : missingInformation,
          clarifyingQuestions: Array.isArray(data.clarifyingQuestions)
            ? data.clarifyingQuestions
            : clarifyingQuestions,
          sections,
          renderedText: renderPromptSections(
            resolvedTitle,
            sections,
            input.targetAgent,
          ),
          qualityChecks: runPromptQualityChecks(sections, resolvedRisk),
          sourceEngine: 'edge_function',
        }
      }
    } catch {
      // Fall back gracefully to deterministic local builder when Edge Function is not deployed
    }
  }

  const sections = buildDeterministicSections(input, riskLevel)
  return {
    taskTitle,
    riskLevel,
    missingInformation,
    clarifyingQuestions,
    sections,
    renderedText: renderPromptSections(taskTitle, sections, input.targetAgent),
    qualityChecks: runPromptQualityChecks(sections, riskLevel),
    sourceEngine: 'local_deterministic',
  }
}
