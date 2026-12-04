import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, GitBranch, Pause, Play, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import { getRiskTone } from '@/lib/badgeTones'
import { listProjects } from '@/lib/projectStore'
import {
  createWorkflowTask,
  listTasks,
  toggleTaskPause,
} from '@/lib/workflowStore'
import type { Project } from '@/types/project'
import {
  WORKFLOW_TEMPLATES,
  type WorkflowTask,
  type WorkflowTemplateType,
} from '@/types/workflow'
import type { RiskLevel } from '@/types/workspace'

/** Workflows list and task creation from the 5 initial workflow templates. */
export function WorkflowsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [tasks, setTasks] = useState<WorkflowTask[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [showNew, setShowNew] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [title, setTitle] = useState('')
  const [objective, setObjective] = useState('')
  const [templateType, setTemplateType] = useState<WorkflowTemplateType>(
    'feature_development',
  )
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('medium')
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadAll = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [taskList, projList] = await Promise.all([
        listTasks(user.id),
        listProjects(user.id),
      ])
      setTasks(taskList)
      const activeProjs = projList.filter((p) => p.status === 'active')
      setProjects(activeProjs)
      if (activeProjs[0] && !projectId) setProjectId(activeProjs[0].id)
    } finally {
      setLoading(false)
    }
  }, [user, projectId])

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

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !title.trim() || !objective.trim()) return
    setCreating(true)
    try {
      const created = await createWorkflowTask(user.id, {
        projectId: projectId || null,
        title,
        objective,
        templateType,
        riskLevel,
      })
      navigate(`/workflows/${created.id}`)
    } finally {
      setCreating(false)
    }
  }

  const handleTogglePause = async (taskId: string) => {
    if (!user) return
    await toggleTaskPause(user.id, taskId)
    await loadAll()
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Workflows</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stage-gated tasks with explicit approvals.
          </p>
        </div>
        <Button
          onClick={() => setShowNew((v) => !v)}
          className="transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0"
        >
          <Plus className="h-4 w-4" />
          New Workflow Task
        </Button>
      </div>

      {showNew && (
        <Card className="animate-fade-up">
          <h2 className="text-sm font-semibold">Start Workflow Task</h2>
          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Project
                </label>
                <SearchableSelect
                  ariaLabel="Project"
                  searchPlaceholder="Search projects..."
                  value={projectId}
                  onChange={setProjectId}
                  options={[
                    { value: '', label: 'No project' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Template
                </label>
                <SearchableSelect
                  ariaLabel="Template"
                  searchPlaceholder="Search templates..."
                  value={templateType}
                  onChange={(val) =>
                    setTemplateType(val as WorkflowTemplateType)
                  }
                  options={WORKFLOW_TEMPLATES.map((t) => ({
                    value: t.value,
                    label: t.label,
                    hint: t.description,
                  }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Risk Level
                </label>
                <SearchableSelect
                  ariaLabel="Risk Level"
                  searchPlaceholder="Search risk levels..."
                  value={riskLevel}
                  onChange={(val) => setRiskLevel(val as RiskLevel)}
                  options={[
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'high', label: 'High' },
                    { value: 'critical', label: 'Critical' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium">Task Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Add Stripe webhook signature verification"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Objective *</label>
              <textarea
                rows={3}
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="What should be investigated, planned, and verified?"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowNew(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating...' : 'Create Workflow'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <LoadingScreen label="Loading workflows..." />
      ) : tasks.length === 0 ? (
        <Card className="animate-fade-up py-12 text-center">
          <GitBranch className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium">No workflow tasks yet</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {tasks.map((task, idx) => (
            <Card
              key={task.id}
              style={{ animationDelay: `${60 + idx * 45}ms` }}
              className="animate-fade-up group flex flex-wrap items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-500"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-transform duration-200 group-hover:scale-105 dark:bg-indigo-500/15 dark:text-indigo-400">
                  <GitBranch className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/workflows/${task.id}`}
                      className="text-sm font-semibold transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                    >
                      {task.title}
                    </Link>
                    <Badge
                      tone={
                        task.status === 'completed'
                          ? 'emerald'
                          : task.status === 'paused'
                            ? 'amber'
                            : 'indigo'
                      }
                    >
                      {task.status}
                    </Badge>
                    <Badge tone={getRiskTone(task.riskLevel)}>
                      {task.riskLevel} risk
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    Stage: {task.currentStage.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {task.status !== 'completed' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleTogglePause(task.id)}
                  >
                    {task.status === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </>
                    )}
                  </Button>
                )}
                <Link to={`/workflows/${task.id}`}>
                  <Button size="sm" variant="secondary" className="group/btn">
                    Open Timeline
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
