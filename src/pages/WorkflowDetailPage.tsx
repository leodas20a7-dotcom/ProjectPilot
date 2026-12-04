import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SheruMascot, type SheruPose } from '@/components/ui/SheruMascot'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import { useWorkspace } from '@/context/useWorkspace'
import { getRiskTone } from '@/lib/badgeTones'
import { getProjectById, listProjectContext } from '@/lib/projectStore'
import { generateStructuredPrompt } from '@/lib/promptEngine'
import { listVerificationResults } from '@/lib/qualityStore'
import {
  advanceTaskStage,
  getTaskDetails,
  recordApprovalDecision,
  submitAgentResponse,
} from '@/lib/workflowStore'
import {
  STANDARD_STAGES,
  type AgentResponse,
  type ApprovalRecord,
  type TaskStage,
  type WorkflowTask,
} from '@/types/workflow'

/** Workflow Details timeline with stage prompts, response intake, and explicit approval gates. */
export function WorkflowDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { mode } = useWorkspace()

  const [task, setTask] = useState<WorkflowTask | null>(null)
  const [stages, setStages] = useState<TaskStage[]>([])
  const [responses, setResponses] = useState<AgentResponse[]>([])
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [stagePrompt, setStagePrompt] = useState('')
  const [rawOutput, setRawOutput] = useState('')
  const [evidenceNotes, setEvidenceNotes] = useState('')
  const [rationale, setRationale] = useState('')
  const [popupPose, setPopupPose] = useState<SheruPose | null>(null)

  const loadAll = useCallback(async () => {
    if (!user || !id) return
    setLoading(true)
    try {
      const details = await getTaskDetails(user.id, id)
      setTask(details.task)
      setStages(details.stages)
      setResponses(details.responses)
      setApprovals(details.approvals)
    } finally {
      setLoading(false)
    }
  }, [user, id])

  useEffect(() => {
    let active = true
    async function init() {
      if (!active) return
      await loadAll()
    }
    void init()
    return () => {
      active = false
    }
  }, [loadAll])

  if (loading) {
    return <LoadingScreen label="Loading workflow..." />
  }

  if (!task) {
    return (
      <Card className="py-12 text-center">
        <p className="text-sm font-medium">Workflow task not found.</p>
        <Link to="/workflows" className="mt-3 inline-block">
          <Button size="sm" variant="secondary">
            Back to Workflows
          </Button>
        </Link>
      </Card>
    )
  }

  const currentIdx = STANDARD_STAGES.findIndex(
    (s) => s.key === task.currentStage,
  )
  const nextStage = STANDARD_STAGES[currentIdx + 1]
  const hasApproval = approvals.some((a) => a.decision === 'approved')

  const handleGenerateStagePrompt = async () => {
    if (!user) return
    const project = task.projectId
      ? await getProjectById(user.id, task.projectId)
      : null
    const ctx = task.projectId
      ? await listProjectContext(user.id, task.projectId)
      : []

    const isInvestigation =
      currentIdx <=
      STANDARD_STAGES.findIndex((s) => s.key === 'user_approval')

    const generated = await generateStructuredPrompt({
      project,
      contextItems: ctx,
      userRequest: `${task.title}\n\nObjective: ${task.objective}\nCurrent Stage: ${task.currentStage}`,
      taskCategory:
        task.templateType === 'issue_investigation_fixing'
          ? 'bug_investigation'
          : 'feature_development',
      targetAgent: user.defaultAgent,
      mode,
      detailLevel: 'detailed',
      readOnlyInvestigation: isInvestigation,
    })
    setStagePrompt(generated.renderedText)
  }

  const handleAdvance = async () => {
    if (!user || !nextStage) return
    setError(null)
    try {
      let verificationPassed = false
      if (nextStage.key === 'completed') {
        const verifications = await listVerificationResults(user.id, task.id)
        verificationPassed = verifications.some((v) => v.status === 'pass')
      }
      await advanceTaskStage(
        user.id,
        task.id,
        nextStage.key,
        verificationPassed,
      )
      if (nextStage.key === 'completed') {
        setPopupPose(
          task.templateType === 'final_verification'
            ? 'project-launched'
            : 'task-completed',
        )
      }
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot advance stage.')
    }
  }

  const handleSubmitResponse = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !rawOutput.trim()) return
    await submitAgentResponse(user.id, task.id, rawOutput, evidenceNotes)
    setRawOutput('')
    setEvidenceNotes('')
    await loadAll()
  }

  const handleApproval = async (decision: 'approved' | 'rejected') => {
    if (!user) return
    setError(null)
    await recordApprovalDecision(
      user.id,
      task.id,
      decision,
      task.riskLevel,
      rationale || (decision === 'approved' ? 'Plan reviewed and approved' : 'Plan needs revision'),
    )
    if (decision === 'rejected') {
      await advanceTaskStage(user.id, task.id, 'plan_proposed')
    } else {
      setPopupPose('approval')
    }
    setRationale('')
    await loadAll()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/workflows"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workflows
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {task.title}
            </h1>
            <Badge tone={task.status === 'completed' ? 'emerald' : 'indigo'}>
              {task.status}
            </Badge>
            <Badge tone={getRiskTone(task.riskLevel)}>
              {task.riskLevel} risk
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {task.objective}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void handleGenerateStagePrompt()}
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            Generate Stage Prompt
          </Button>
          {nextStage && (
            <Button size="sm" onClick={() => void handleAdvance()}>
              Advance to {nextStage.label.split('. ')[1]}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {task.status === 'completed' && (
        <Card className="animate-fade-up flex items-center gap-4 border-emerald-200 bg-white p-4 dark:border-emerald-500/40">
          <SheruMascot pose="task-completed" size="md" />
          <div>
            <p className="text-sm font-semibold">Task Completed</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All stages and verification checks passed.
            </p>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: 12-Stage Timeline */}
        <Card className="space-y-3 lg:col-span-4">
          <h2 className="text-sm font-semibold">Stage Timeline</h2>
          <ol className="space-y-2">
            {stages.map((st) => {
              const isCurrent = st.stageKey === task.currentStage
              return (
                <li
                  key={st.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : st.status === 'completed'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'border-slate-200 text-slate-500 dark:border-slate-800'
                  }`}
                >
                  <span>{st.stageLabel}</span>
                  <span>
                    {st.status === 'completed'
                      ? 'Done'
                      : isCurrent
                        ? 'Active'
                        : 'Pending'}
                  </span>
                </li>
              )
            })}
          </ol>
        </Card>

        {/* Right: Stage Prompt, Explicit Approval Gate & Agent Output Intake */}
        <div className="space-y-4 lg:col-span-8">
          {/* Explicit Approval Gate */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-semibold">
                  Explicit Approval Gate
                </h2>
              </div>
              <Badge tone={hasApproval ? 'emerald' : 'amber'}>
                {hasApproval ? 'Approved' : 'Pending'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Approval is required before implementation.
            </p>
            {hasApproval && task.status !== 'completed' && (
              <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-950">
                <SheruMascot pose="approval" size="sm" />
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  Plan approved. Ready for implementation.
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Approval or rejection rationale..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <Button
                size="sm"
                onClick={() => void handleApproval('approved')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve Plan
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => void handleApproval('rejected')}
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </Button>
            </div>

            {approvals.length > 0 && (
              <ul className="space-y-1 border-t border-slate-200 pt-2 text-xs dark:border-slate-800">
                {approvals.map((ap) => (
                  <li key={ap.id} className="flex justify-between">
                    <span>
                      <strong>{ap.decision.toUpperCase()}</strong> —{' '}
                      {ap.rationale}
                    </span>
                    <span className="text-slate-400">
                      {new Date(ap.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {stagePrompt && (
            <Card className="space-y-2">
              <h2 className="text-sm font-semibold">Generated Stage Prompt</h2>
              <textarea
                rows={10}
                readOnly
                value={stagePrompt}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-950"
              />
            </Card>
          )}

          {/* Manual Agent Response Submission */}
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">
              Submit Coding Agent Output
            </h2>
            <form onSubmit={handleSubmitResponse} className="space-y-3">
              <textarea
                rows={4}
                required
                value={rawOutput}
                onChange={(e) => setRawOutput(e.target.value)}
                placeholder="Paste findings, file list, or verification output from Antigravity, Cursor, or Claude Code..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="text"
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                placeholder="Optional evidence summary or notes..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm">
                  Save Agent Response
                </Button>
              </div>
            </form>

            {responses.length > 0 && (
              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Submitted Responses ({responses.length})
                </h3>
                {responses.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {r.rawOutput}
                    </p>
                    {r.evidenceNotes && (
                      <p className="mt-1 text-slate-500">
                        Notes: {r.evidenceNotes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
      <SheruPopup pose={popupPose} onClose={() => setPopupPose(null)} />
    </div>
  )
}
