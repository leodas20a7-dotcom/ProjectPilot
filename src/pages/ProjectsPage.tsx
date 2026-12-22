import { useEffect, useState } from 'react'
import { Archive, ArrowRight, FolderKanban, Plus, Search, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SheruMascot } from '@/components/ui/SheruMascot'
import { useAuth } from '@/context/useAuth'
import { stripMarkdownPreview } from '@/lib/pendingImplementationStore'
import { deleteProject, listProjects } from '@/lib/projectStore'
import { listTasks } from '@/lib/workflowStore'
import type { Project } from '@/types/project'
import type { WorkflowTask } from '@/types/workflow'

/** My Projects list with active/archived filter, search, and animated project cards. */
export function ProjectsPage() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<WorkflowTask[]>([])
  const [filter, setFilter] = useState<'active' | 'archived'>('active')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    async function load() {
      if (!user) return
      setLoading(true)
      try {
        const [items, taskList] = await Promise.all([
          listProjects(user.id),
          listTasks(user.id),
        ])
        if (active) {
          setProjects(items)
          setTasks(taskList)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [user])

  const filtered = projects.filter((p) => {
    if (p.status !== filter) return false
    if (!query.trim()) return true
    const q = query.toLowerCase()
    return (
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    )
  })

  const handleDelete = async (projectId: string) => {
    if (!user) return
    await deleteProject(user.id, projectId)
    setConfirmDeleteId(null)
    setProjects((prev) => prev.filter((p) => p.id !== projectId))
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Projects</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage project context and constraints.
          </p>
        </div>
        <Link to="/projects/new">
          <Button className="transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0">
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div
        style={{ animationDelay: '60ms' }}
        className="animate-fade-up flex flex-wrap items-center justify-between gap-3"
      >
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setFilter('active')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filter === 'active'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Active ({projects.filter((p) => p.status === 'active').length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('archived')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filter === 'archived'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Archive className="mr-1 inline h-3 w-3" />
            Archived ({projects.filter((p) => p.status === 'archived').length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      {loading ? (
        <LoadingScreen label="Loading projects..." />
      ) : filtered.length === 0 ? (
        <Card className="animate-fade-up py-10 text-center">
          <SheruMascot
            pose={filter === 'active' ? 'motivation' : 'approval'}
            size="lg"
            className="mx-auto"
          />
          <p className="mt-4 text-sm font-medium">
            {filter === 'active'
              ? 'No active projects found'
              : 'No archived projects'}
          </p>
          {filter === 'active' && (
            <Link to="/projects/new" className="mt-4 inline-block">
              <Button size="sm">Create Project</Button>
            </Link>
          )}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project, idx) => {
            const stackSummary = [
              project.techStack.frontend,
              project.techStack.backend,
              project.techStack.database,
            ]
              .filter(Boolean)
              .join(' · ')
            const activeTaskCount = tasks.filter(
              (t) => t.projectId === project.id && t.status !== 'completed',
            ).length

            return (
              <Link key={project.id} to={`/projects/${project.id}`}>
                <Card
                  style={{ animationDelay: `${90 + idx * 45}ms` }}
                  className="animate-fade-up group flex h-full flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-500"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-transform duration-200 group-hover:scale-105 dark:bg-indigo-500/15 dark:text-indigo-400">
                          <FolderKanban className="h-4 w-4" />
                        </div>
                        <h2 className="font-semibold text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                          {project.name}
                        </h2>
                      </div>
                      <Badge
                        tone={
                          project.healthStatus === 'healthy'
                            ? 'emerald'
                            : project.healthStatus === 'attention'
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {project.healthStatus}
                      </Badge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {project.description
                        ? stripMarkdownPreview(project.description)
                        : 'No description'}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="indigo">
                        {project.projectType.replace('_', ' ')}
                      </Badge>
                      <Badge tone="neutral">
                        {activeTaskCount} active{' '}
                        {activeTaskCount === 1 ? 'task' : 'tasks'}
                      </Badge>
                    </div>
                    {stackSummary && (
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {stackSummary}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Updated{' '}
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                      >
                        {confirmDeleteId === project.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(project.id)}
                              className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-700 cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Delete ${project.name}`}
                              onClick={() => setConfirmDeleteId(project.id)}
                              className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
