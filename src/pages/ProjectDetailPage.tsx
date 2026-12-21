import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import {
  addProjectContext,
  deleteProject,
  deleteProjectContext,
  getProjectById,
  listActivityLogs,
  listProjectContext,
  updateContextStatus,
  updateProject,
} from '@/lib/projectStore'
import {
  CONTEXT_CATEGORIES,
  type ActivityLogItem,
  type ContextCategory,
  type ContextStatus,
  type Project,
  type ProjectContextItem,
} from '@/types/project'

type DetailTab = 'overview' | 'context' | 'architecture' | 'history' | 'settings'

const STATUS_TONE: Record<
  ContextStatus,
  'emerald' | 'amber' | 'neutral' | 'rose'
> = {
  confirmed: 'emerald',
  inferred: 'amber',
  unverified: 'neutral',
  outdated: 'rose',
}

/** Project detail view with Overview, 8-category Context Memory, Architecture, History, and Settings. */
export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isJustCreated = searchParams.get('created') === '1'
  const { user } = useAuth()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pendingContextId, setPendingContextId] = useState<string | null>(null)
  const [deletingContext, setDeletingContext] = useState(false)

  const [project, setProject] = useState<Project | null>(null)
  const [contextItems, setContextItems] = useState<ProjectContextItem[]>([])
  const [history, setHistory] = useState<ActivityLogItem[]>([])
  const [tab, setTab] = useState<DetailTab>('overview')
  const [loading, setLoading] = useState(true)

  // Add context form
  const [category, setCategory] = useState<ContextCategory>(
    'confirmed_architecture',
  )
  const [ctxTitle, setCtxTitle] = useState('')
  const [ctxContent, setCtxContent] = useState('')
  const [ctxSource, setCtxSource] = useState('user_input')
  const [ctxStatus, setCtxStatus] = useState<ContextStatus>('confirmed')
  const [ctxNotes, setCtxNotes] = useState('')

  // Edit project settings & overview modal
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editRestrictions, setEditRestrictions] = useState('')
  const [editRepoUrl, setEditRepoUrl] = useState('')
  const [editIsExisting, setEditIsExisting] = useState(false)
  const [editTechStack, setEditTechStack] = useState({
    frontend: '',
    backend: '',
    database: '',
    authentication: '',
    hosting: '',
    devEnvironment: '',
  })
  const [savingSettings, setSavingSettings] = useState(false)

  const loadAll = useCallback(async () => {
    if (!user || !id) return
    setLoading(true)
    try {
      const [proj, ctx, logs] = await Promise.all([
        getProjectById(user.id, id),
        listProjectContext(user.id, id),
        listActivityLogs(user.id, id),
      ])
      setProject(proj)
      setContextItems(ctx)
      setHistory(logs)
      if (proj) {
        setEditName(proj.name)
        setEditDescription(proj.description)
        setEditRestrictions(proj.restrictions)
        setEditRepoUrl(proj.repoUrl ?? '')
        setEditIsExisting(proj.isExisting)
        setEditTechStack({
          frontend: proj.techStack.frontend ?? '',
          backend: proj.techStack.backend ?? '',
          database: proj.techStack.database ?? '',
          authentication: proj.techStack.authentication ?? '',
          hosting: proj.techStack.hosting ?? '',
          devEnvironment: proj.techStack.devEnvironment ?? '',
        })
      }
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

  const handleAddContext = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !project || !ctxTitle.trim() || !ctxContent.trim()) return
    await addProjectContext(user.id, {
      projectId: project.id,
      category,
      title: ctxTitle,
      content: ctxContent,
      source: ctxSource,
      status: ctxStatus,
      notes: ctxNotes,
    })
    setCtxTitle('')
    setCtxContent('')
    setCtxNotes('')
    await loadAll()
  }

  const handleStatusChange = async (
    contextId: string,
    nextStatus: ContextStatus,
  ) => {
    if (!user) return
    await updateContextStatus(user.id, contextId, nextStatus)
    await loadAll()
  }

  const handleConfirmDeleteContext = async () => {
    if (!user || !pendingContextId) return
    setDeletingContext(true)
    try {
      await deleteProjectContext(user.id, pendingContextId)
      setPendingContextId(null)
      await loadAll()
    } finally {
      setDeletingContext(false)
    }
  }

  const openEditModal = () => {
    if (!project) return
    setEditName(project.name)
    setEditDescription(project.description)
    setEditRestrictions(project.restrictions)
    setEditRepoUrl(project.repoUrl ?? '')
    setEditIsExisting(project.isExisting)
    setEditTechStack({
      frontend: project.techStack.frontend ?? '',
      backend: project.techStack.backend ?? '',
      database: project.techStack.database ?? '',
      authentication: project.techStack.authentication ?? '',
      hosting: project.techStack.hosting ?? '',
      devEnvironment: project.techStack.devEnvironment ?? '',
    })
    setEditModalOpen(true)
  }

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !project) return
    setSavingSettings(true)
    try {
      await updateProject(user.id, project.id, {
        name: editName,
        description: editDescription,
        restrictions: editRestrictions,
        repoUrl: editRepoUrl,
        isExisting: editIsExisting,
        techStack: {
          frontend: editTechStack.frontend.trim(),
          backend: editTechStack.backend.trim(),
          database: editTechStack.database.trim(),
          authentication: editTechStack.authentication.trim(),
          hosting: editTechStack.hosting.trim(),
          devEnvironment: editTechStack.devEnvironment.trim(),
        },
      })
      setEditModalOpen(false)
      await loadAll()
    } finally {
      setSavingSettings(false)
    }
  }

  const handleToggleArchive = async () => {
    if (!user || !project) return
    await updateProject(user.id, project.id, {
      status: project.status === 'active' ? 'archived' : 'active',
    })
    await loadAll()
  }

  const handleDeleteProject = async () => {
    if (!user || !project) return
    await deleteProject(user.id, project.id)
    navigate('/projects')
  }

  if (loading) {
    return <LoadingScreen label="Loading project..." />
  }

  if (!project) {
    return (
      <Card className="py-12 text-center">
        <p className="text-sm font-medium">Project not found.</p>
        <Link to="/projects" className="mt-3 inline-block">
          <Button size="sm" variant="secondary">
            Back to Projects
          </Button>
        </Link>
      </Card>
    )
  }

  const confirmedCount = contextItems.filter(
    (c) => c.status === 'confirmed',
  ).length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My Projects
          </Link>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {project.name}
            </h1>
            <Badge tone={project.status === 'active' ? 'emerald' : 'neutral'}>
              {project.status}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {project.description || 'No description provided.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={openEditModal}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Link to="/prompt-studio">
            <Button size="sm">Generate Prompt</Button>
          </Link>
        </div>
      </div>

      <SheruPopup
        pose={isJustCreated ? 'motivation' : null}
        onClose={() => {
          searchParams.delete('created')
          setSearchParams(searchParams, { replace: true })
        }}
      />

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {(
          [
            ['overview', 'Overview'],
            ['context', `Context (${contextItems.length})`],
            ['architecture', 'Architecture'],
            ['history', 'History'],
            ['settings', 'Settings'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === key
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Technology Stack</h2>
              <Button
                size="sm"
                variant="ghost"
                onClick={openEditModal}
                aria-label="Edit technology stack"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </Button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Frontend</dt>
                <dd>{project.techStack.frontend || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Backend</dt>
                <dd>{project.techStack.backend || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Database</dt>
                <dd>{project.techStack.database || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Authentication</dt>
                <dd>{project.techStack.authentication || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Hosting</dt>
                <dd>{project.techStack.hosting || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Dev Environment</dt>
                <dd>{project.techStack.devEnvironment || '—'}</dd>
              </div>
            </dl>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Context Health &amp; Guardrails
              </h2>
              <Button
                size="sm"
                variant="ghost"
                onClick={openEditModal}
                aria-label="Edit guardrails"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </Button>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Confirmed Context</p>
                <p className="text-lg font-semibold">
                  {confirmedCount} / {contextItems.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Origin</p>
                <p className="text-sm font-medium">
                  {project.isExisting ? 'Existing Codebase' : 'New Project'}
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Project-Specific Restrictions
              </p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                {project.restrictions || 'No custom restrictions recorded yet.'}
              </p>
            </div>
          </Card>
        </div>
      )}

      {tab === 'context' && (
        <div className="space-y-6">
          <Card>
            <h2 className="text-sm font-semibold">Add Context Item</h2>
            <form onSubmit={handleAddContext} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Category
                  </label>
                  <SearchableSelect
                    ariaLabel="Context Category"
                    searchPlaceholder="Search categories..."
                    value={category}
                    onChange={(val) => setCategory(val as ContextCategory)}
                    options={CONTEXT_CATEGORIES.map((c) => ({
                      value: c.value,
                      label: c.label,
                      hint: c.description,
                    }))}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Verification Status
                  </label>
                  <SearchableSelect
                    ariaLabel="Verification Status"
                    searchPlaceholder="Search statuses..."
                    value={ctxStatus}
                    onChange={(val) => setCtxStatus(val as ContextStatus)}
                    options={[
                      { value: 'confirmed', label: 'Confirmed' },
                      { value: 'inferred', label: 'Inferred' },
                      { value: 'unverified', label: 'Unverified' },
                      { value: 'outdated', label: 'Outdated' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium">Source</label>
                  <input
                    type="text"
                    value={ctxSource}
                    onChange={(e) => setCtxSource(e.target.value)}
                    placeholder="e.g., package.json, schema.sql"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium">Title *</label>
                <input
                  type="text"
                  required
                  value={ctxTitle}
                  onChange={(e) => setCtxTitle(e.target.value)}
                  placeholder="e.g., Stripe Webhook Idempotency Rule"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium">Details *</label>
                <textarea
                  rows={3}
                  required
                  value={ctxContent}
                  onChange={(e) => setCtxContent(e.target.value)}
                  placeholder="Exact facts, file paths, or constraints..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" size="sm">
                  <Plus className="h-4 w-4" />
                  Add Context Item
                </Button>
              </div>
            </form>
          </Card>

          <div className="space-y-3">
            {contextItems.length === 0 ? (
              <Card className="py-8 text-center text-xs text-slate-500">
                No context items recorded yet.
              </Card>
            ) : (
              contextItems.map((item) => (
                <Card key={item.id} className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">{item.title}</h3>
                        <Badge tone={STATUS_TONE[item.status]}>
                          {item.status}
                        </Badge>
                        <Badge tone="indigo">
                          {CONTEXT_CATEGORIES.find(
                            (c) => c.value === item.category,
                          )?.label ?? item.category}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Source: {item.source}
                        {item.lastVerifiedAt &&
                          ` · Verified ${new Date(item.lastVerifiedAt).toLocaleDateString()}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.status !== 'confirmed' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            void handleStatusChange(item.id, 'confirmed')
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          Verify
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setPendingContextId(item.id)}
                        aria-label="Delete context item"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                    {item.content}
                  </p>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'architecture' && (
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">
            Confirmed Architecture &amp; Database Memory
          </h2>
          {contextItems.filter(
            (c) =>
              c.category === 'confirmed_architecture' ||
              c.category === 'database_api',
          ).length === 0 ? (
            <p className="text-xs text-slate-500">
              Add items under &ldquo;Confirmed Architecture&rdquo; or &ldquo;Database &amp; API&rdquo; in the Context tab to see them summarized here.
            </p>
          ) : (
            <div className="space-y-3">
              {contextItems
                .filter(
                  (c) =>
                    c.category === 'confirmed_architecture' ||
                    c.category === 'database_api',
                )
                .map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{item.title}</span>
                      <Badge tone={STATUS_TONE[item.status]}>
                        {item.status}
                      </Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                      {item.content}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'history' && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Project Activity History</h2>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {history.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-none dark:border-slate-800"
                >
                  <span>{log.summary}</span>
                  <span className="text-xs text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          <Card>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <h2 className="text-sm font-semibold">Edit Project Details</h2>
              <div>
                <label className="block text-xs font-medium">Project Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Description</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Repository URL
                </label>
                <input
                  type="url"
                  value={editRepoUrl}
                  onChange={(e) => setEditRepoUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Restrictions</label>
                <textarea
                  rows={3}
                  value={editRestrictions}
                  onChange={(e) => setEditRestrictions(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">
                {project.status === 'active'
                  ? 'Archive Project'
                  : 'Restore Project'}
              </h2>
              <p className="text-xs text-slate-500">
                Archived projects remain read-only in history until restored.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleToggleArchive()}
            >
              {project.status === 'active' ? (
                <>
                  <Archive className="h-4 w-4" />
                  Archive
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Restore
                </>
              )}
            </Button>
          </Card>

          <Card className="flex flex-wrap items-center justify-between gap-3 border-rose-200 dark:border-rose-500/30">
            <div>
              <h2 className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                Delete Project
              </h2>
              <p className="text-xs text-slate-500">
                Permanently remove this project and its context.
              </p>
            </div>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void handleDeleteProject()}
                >
                  <Trash2 className="h-4 w-4" />
                  Confirm Delete
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </Card>
        </div>
      )}
      {/* Edit Project Overview & Tech Stack Modal */}
      {editModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => !savingSettings && setEditModalOpen(false)}
        >
          <div
            className="animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Edit Project</h2>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium">
                    Project Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium">
                    Repository URL
                  </label>
                  <input
                    type="url"
                    value={editRepoUrl}
                    onChange={(e) => setEditRepoUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Short description..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium">Origin</label>
                <div className="mt-1 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setEditIsExisting(false)}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium ${
                      !editIsExisting
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    New Project
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditIsExisting(true)}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium ${
                      editIsExisting
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Existing Codebase
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Technology Stack
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium">
                      Frontend
                    </label>
                    <input
                      type="text"
                      value={editTechStack.frontend}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          frontend: e.target.value,
                        }))
                      }
                      placeholder="React, Vite, Tailwind..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">Backend</label>
                    <input
                      type="text"
                      value={editTechStack.backend}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          backend: e.target.value,
                        }))
                      }
                      placeholder="Node, Supabase Edge..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      Database
                    </label>
                    <input
                      type="text"
                      value={editTechStack.database}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          database: e.target.value,
                        }))
                      }
                      placeholder="PostgreSQL, Supabase..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      Authentication
                    </label>
                    <input
                      type="text"
                      value={editTechStack.authentication}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          authentication: e.target.value,
                        }))
                      }
                      placeholder="Supabase Auth, JWT..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">Hosting</label>
                    <input
                      type="text"
                      value={editTechStack.hosting}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          hosting: e.target.value,
                        }))
                      }
                      placeholder="Vercel..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      Dev Environment
                    </label>
                    <input
                      type="text"
                      value={editTechStack.devEnvironment}
                      onChange={(e) =>
                        setEditTechStack((s) => ({
                          ...s,
                          devEnvironment: e.target.value,
                        }))
                      }
                      placeholder="Windows, VS Code..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium">
                  Project-Specific Restrictions
                </label>
                <textarea
                  rows={2}
                  value={editRestrictions}
                  onChange={(e) => setEditRestrictions(e.target.value)}
                  placeholder="Constraints or rules..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={savingSettings}
                  onClick={() => setEditModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingContextId)}
        title="Delete context item?"
        description="Are you sure you want to delete this context item?"
        deleting={deletingContext}
        onCancel={() => setPendingContextId(null)}
        onConfirm={() => void handleConfirmDeleteContext()}
      />
    </div>
  )
}
