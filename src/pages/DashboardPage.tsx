import { useEffect, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import { useWorkspace } from '@/context/useWorkspace'
import { listActivityLogs, listProjects } from '@/lib/projectStore'
import { listTasks } from '@/lib/workflowStore'
import type { ActivityLogItem, Project } from '@/types/project'
import type { WorkflowTask } from '@/types/workflow'

/** Main Dashboard with energetic, animated workspace overview. */
export function DashboardPage() {
  const { user } = useAuth()
  const { mode } = useWorkspace()
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<WorkflowTask[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [activity, setActivity] = useState<ActivityLogItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      if (!user) return
      setLoading(true)
      try {
        const [projList, logs, taskList] = await Promise.all([
          listProjects(user.id),
          listActivityLogs(user.id),
          listTasks(user.id),
        ])
        if (!active) return
        const activeProjects = projList.filter((p) => p.status === 'active')
        setProjects(activeProjects)
        setTasks(taskList)
        setSelectedProjectId((prev) => prev || activeProjects[0]?.id || '')
        setActivity(logs)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [user])

  const selectedProject = projects.find((p) => p.id === selectedProjectId)

  const pendingApprovals = tasks.filter(
    (t) => t.currentStage === 'user_approval',
  ).length
  const awaitingVerification = tasks.filter(
    (t) =>
      t.currentStage === 'verification_prompt' ||
      t.currentStage === 'verification_results',
  ).length
  const completedTasks = tasks.filter((t) => t.status === 'completed').length

  if (loading) {
    return <LoadingScreen label="Loading workspace..." />
  }

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-4">
          <div className="group relative flex h-14 w-14 shrink-0 items-end justify-center rounded-2xl border-2 border-indigo-200 bg-indigo-50 shadow-xs dark:border-indigo-500/40 dark:bg-indigo-950">
            <img
              src="/assets/sheru/sheru-hi.png"
              alt="Sheru Bhai saying Hi"
              className="animate-sheru-pop-out pointer-events-none h-[68px] w-auto max-w-none select-none object-contain transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105"
            />
            <span className="animate-hi-pill absolute -right-3 -top-2.5 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm">
              Hi!
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Welcome back, {user?.displayName || 'Developer'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {mode === 'beginner'
                ? 'Pick a project or start a new task.'
                : 'Projects, approvals, and verification overview.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/projects/new">
            <Button className="transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0">
              <Plus className="h-4 w-4" />
              Create Project
            </Button>
          </Link>
          <Link to="/prompt-studio">
            <Button
              variant="secondary"
              className="group transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0"
            >
              <Sparkles className="h-4 w-4 text-indigo-500 transition-transform duration-200 group-hover:rotate-12" />
              Open Prompt Studio
            </Button>
          </Link>
        </div>
      </div>

      {/* Project Selector */}
      <Card
        style={{ animationDelay: '60ms' }}
        className="animate-fade-up flex flex-wrap items-center justify-between gap-4 border-indigo-200 bg-white transition-all duration-200 hover:shadow-md dark:border-indigo-500/40 dark:bg-slate-900"
      >
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <FolderKanban className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Focus Project
            </p>
            {projects.length > 0 ? (
              <div className="mt-1 w-56">
                <SearchableSelect
                  compact
                  ariaLabel="Select active project"
                  searchPlaceholder="Search projects..."
                  value={selectedProjectId}
                  onChange={setSelectedProjectId}
                  options={projects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    hint: p.projectType.replace('_', ' '),
                  }))}
                />
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No active projects yet
              </p>
            )}
          </div>
        </div>

        {selectedProject ? (
          <div className="flex items-center gap-2">
            <Badge tone="indigo">
              {selectedProject.projectType.replace('_', ' ')}
            </Badge>
            <Link to={`/projects/${selectedProject.id}`}>
              <Button variant="secondary" size="sm" className="group">
                Open Project
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Button>
            </Link>
          </div>
        ) : (
          <Link to="/projects/new">
            <Button size="sm">Start Guided Setup</Button>
          </Link>
        )}
      </Card>

      {/* Key Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          style={{ animationDelay: '110ms' }}
          className="animate-fade-up group transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-500/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Projects
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-transform duration-200 group-hover:scale-110 dark:bg-indigo-500/15 dark:text-indigo-400">
              <FolderKanban className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {loading ? '—' : projects.length}
          </p>
        </Card>

        <Card
          style={{ animationDelay: '160ms' }}
          className="animate-fade-up group transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md dark:hover:border-amber-500/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending Approvals
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 transition-transform duration-200 group-hover:scale-110 dark:bg-amber-500/15 dark:text-amber-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {loading ? '—' : pendingApprovals}
          </p>
        </Card>

        <Card
          style={{ animationDelay: '210ms' }}
          className="animate-fade-up group transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:hover:border-sky-500/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Awaiting Verification
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 transition-transform duration-200 group-hover:scale-110 dark:bg-sky-500/15 dark:text-sky-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {loading ? '—' : awaitingVerification}
          </p>
        </Card>

        <Card
          style={{ animationDelay: '260ms' }}
          className="animate-fade-up group transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completed Tasks
            </p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 transition-transform duration-200 group-hover:scale-110 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {loading ? '—' : completedTasks}
          </p>
        </Card>
      </div>

      {/* Two-Column Overview */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Active Projects */}
        <Card
          style={{ animationDelay: '300ms' }}
          className="animate-fade-up space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Active Projects</h2>
            <Link
              to="/projects"
              className="text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-700 hover:underline dark:text-indigo-400"
            >
              View all
            </Link>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Create your first project
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Store your tech stack, architecture, and constraints once—reuse them in every AI prompt.
              </p>
              <Link to="/projects/new" className="mt-3 inline-block">
                <Button size="sm">Create Project</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {projects.slice(0, 4).map((proj) => (
                <Link
                  key={proj.id}
                  to={`/projects/${proj.id}`}
                  className="group flex items-center justify-between rounded-lg border border-slate-200 p-3 transition-all duration-150 hover:translate-x-0.5 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
                >
                  <div>
                    <p className="text-sm font-medium transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {proj.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {proj.techStack.frontend ||
                        proj.techStack.backend ||
                        proj.projectType.replace('_', ' ')}
                    </p>
                  </div>
                  <Badge
                    tone={
                      proj.healthStatus === 'healthy'
                        ? 'emerald'
                        : proj.healthStatus === 'attention'
                          ? 'amber'
                          : 'neutral'
                    }
                  >
                    {proj.healthStatus}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Recent Activity */}
        <Card
          style={{ animationDelay: '340ms' }}
          className="animate-fade-up space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Activity</h2>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>

          {activity.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Activity will appear here as you create projects and verify context.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {activity.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-lg p-1.5 text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-slate-700 dark:text-slate-300">
                      {item.summary}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
