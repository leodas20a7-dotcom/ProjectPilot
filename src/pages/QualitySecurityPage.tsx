import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Plus, ShieldCheck, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruMascot, type SheruPose } from '@/components/ui/SheruMascot'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import { listProjects } from '@/lib/projectStore'
import {
  listVerificationResults,
  recordVerificationResult,
} from '@/lib/qualityStore'
import { listTasks } from '@/lib/workflowStore'
import type { Project } from '@/types/project'
import {
  QUALITY_CHECKS,
  SECURITY_WORKFLOWS,
  type VerificationCategory,
  type VerificationResult,
  type VerificationStatus,
} from '@/types/quality'
import type { WorkflowTask } from '@/types/workflow'

/** Quality & Security verification recording and audit checklists. */
export function QualitySecurityPage() {
  const { user } = useAuth()

  const [results, setResults] = useState<VerificationResult[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<WorkflowTask[]>([])

  const [category, setCategory] = useState<VerificationCategory>('quality')
  const [checkName, setCheckName] = useState(QUALITY_CHECKS[0])
  const [projectId, setProjectId] = useState('')
  const [taskId, setTaskId] = useState('')
  const [expectedResult, setExpectedResult] = useState('')
  const [actualResult, setActualResult] = useState('')
  const [status, setStatus] = useState<VerificationStatus>('pass')
  const [evidence, setEvidence] = useState('')
  const [remainingIssues, setRemainingIssues] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [popupPose, setPopupPose] = useState<SheruPose | null>(null)
  const [loading, setLoading] = useState(true)

  const loadAll = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [resList, projList, taskList] = await Promise.all([
        listVerificationResults(user.id),
        listProjects(user.id),
        listTasks(user.id),
      ])
      setResults(resList)
      setProjects(projList.filter((p) => p.status === 'active'))
      setTasks(taskList)
    } finally {
      setLoading(false)
    }
  }, [user])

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

  const handleCategoryChange = (next: VerificationCategory) => {
    setCategory(next)
    setCheckName(next === 'quality' ? QUALITY_CHECKS[0] : SECURITY_WORKFLOWS[0])
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !expectedResult.trim() || !actualResult.trim()) return
    setSubmitting(true)
    try {
      await recordVerificationResult(user.id, {
        projectId: projectId || null,
        taskId: taskId || null,
        checkName,
        category,
        expectedResult,
        actualResult,
        status,
        evidence,
        remainingIssues,
      })
      setExpectedResult('')
      setActualResult('')
      setEvidence('')
      setRemainingIssues('')
      if (status === 'pass') {
        setPopupPose(
          category === 'security' ? 'audit-completed' : 'success',
        )
      }
      await loadAll()
    } finally {
      setSubmitting(false)
    }
  }

  const checkOptions =
    category === 'quality' ? QUALITY_CHECKS : SECURITY_WORKFLOWS

  if (loading) {
    return <LoadingScreen label="Loading verification records..." />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Quality &amp; Security
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Log quality and security verification checks.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Log Verification Record */}
        <Card className="space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold">Record Verification Check</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(['quality', 'security'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChange(cat)}
                  className={`rounded-lg border py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    category === cat
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {cat} Check
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Check Performed
              </label>
              <SearchableSelect
                ariaLabel="Check Performed"
                searchPlaceholder="Search checks..."
                value={checkName}
                onChange={setCheckName}
                options={checkOptions.map((opt) => ({
                  value: opt,
                  label: opt,
                }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Project (Optional)
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Project"
                  searchPlaceholder="Search projects..."
                  value={projectId}
                  onChange={setProjectId}
                  options={[
                    { value: '', label: 'None' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Task (Optional)
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Task"
                  searchPlaceholder="Search tasks..."
                  value={taskId}
                  onChange={setTaskId}
                  options={[
                    { value: '', label: 'None' },
                    ...tasks.map((t) => ({
                      value: t.id,
                      label: t.title,
                    })),
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium">
                Expected Result *
              </label>
              <input
                type="text"
                required
                value={expectedResult}
                onChange={(e) => setExpectedResult(e.target.value)}
                placeholder="e.g., 0 lint errors and production build passes"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">
                Actual Result *
              </label>
              <input
                type="text"
                required
                value={actualResult}
                onChange={(e) => setActualResult(e.target.value)}
                placeholder="e.g., oxlint 0 errors, vite build succeeded in 1.4s"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['pass', 'fail'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`rounded-lg border py-1.5 text-xs font-semibold uppercase cursor-pointer ${
                    status === st
                      ? st === 'pass'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium">
                Evidence / Command Output
              </label>
              <textarea
                rows={2}
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="Paste command output or test summary..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">
                Remaining Issues
              </label>
              <input
                type="text"
                value={remainingIssues}
                onChange={(e) => setRemainingIssues(e.target.value)}
                placeholder="None or describe follow-ups..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              <Plus className="h-4 w-4" />
              {submitting ? 'Recording...' : 'Save Verification Record'}
            </Button>
          </form>
        </Card>

        {/* Verification Records History */}
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">
              Verification Records ({results.length})
            </h2>
            {results[0]?.status === 'pass' && (
              <SheruMascot
                pose={
                  results[0].category === 'security'
                    ? 'audit-completed'
                    : 'success'
                }
                size="sm"
              />
            )}
          </div>

          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No verification records logged yet.
            </p>
          ) : (
            <div className="space-y-3">
              {results.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {rec.status === 'pass' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-500" />
                      )}
                      <span className="text-sm font-semibold">
                        {rec.checkName}
                      </span>
                      <Badge tone="indigo">{rec.category}</Badge>
                      <Badge tone={rec.status === 'pass' ? 'emerald' : 'rose'}>
                        {rec.status.toUpperCase()}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(rec.verifiedAt).toLocaleString()}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <strong>Expected:</strong> {rec.expectedResult}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>Actual:</strong> {rec.actualResult}
                  </p>
                  {rec.evidence && (
                    <pre className="mt-2 max-h-24 overflow-auto rounded bg-slate-50 p-2 font-mono text-[11px] dark:bg-slate-950">
                      {rec.evidence}
                    </pre>
                  )}
                  {rec.remainingIssues && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      Remaining: {rec.remainingIssues}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <SheruPopup pose={popupPose} onClose={() => setPopupPose(null)} />
    </div>
  )
}
