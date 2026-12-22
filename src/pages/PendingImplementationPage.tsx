import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  History,
  ListTodo,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import {
  createBulkImplementations,
  createImplementation,
  deleteImplementation,
  listImplementations,
  parseBulkImplementations,
  updateImplementation,
  updateImplementationStatus,
  type ImplementationStatus,
  type PendingImplementation,
} from '@/lib/pendingImplementationStore'
import { listProjects } from '@/lib/projectStore'
import type { Project } from '@/types/project'

const PAGE_SIZE = 8

/** Track pending project implementations with status bar, review remarks tooltip, and History handoff. */
export function PendingImplementationPage() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [projects, setProjects] = useState<Project[]>([])
  const [items, setItems] = useState<PendingImplementation[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'need_review'
  >('all')
  const [page, setPage] = useState(1)

  // Add item modal
  const [addOpen, setAddOpen] = useState(false)
  const [addProjectId, setAddProjectId] = useState<string>('')
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single')
  const [heading, setHeading] = useState('')
  const [description, setDescription] = useState('')
  const [bulkInput, setBulkInput] = useState('')
  const [adding, setAdding] = useState(false)

  // Heading action / View / Edit modals
  const [actionItem, setActionItem] = useState<PendingImplementation | null>(
    null,
  )
  const [viewingItem, setViewingItem] = useState<PendingImplementation | null>(
    null,
  )
  const [editingItem, setEditingItem] = useState<PendingImplementation | null>(
    null,
  )
  const [editProjectId, setEditProjectId] = useState('')
  const [editHeading, setEditHeading] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Need Review remarks modal
  const [reviewTarget, setReviewTarget] =
    useState<PendingImplementation | null>(null)
  const [remarksInput, setRemarksInput] = useState('')
  const [savingReview, setSavingReview] = useState(false)

  // Delete confirmation
  const [pendingDelete, setPendingDelete] =
    useState<PendingImplementation | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [error, setError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    if (!user) return
    setError(null)
    try {
      const [projList, implList] = await Promise.all([
        listProjects(user.id),
        listImplementations(user.id),
      ])
      setProjects(projList)
      setItems(implList)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load pending implementations.',
      )
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true
    const currentUser = user

    async function init() {
      try {
        const [projList, implList] = await Promise.all([
          listProjects(currentUser.id),
          listImplementations(currentUser.id),
        ])
        if (!active) return
        setProjects(projList)
        setItems(implList)
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load pending implementations.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void init()
    return () => {
      active = false
    }
  }, [user])

  const handleOpenAdd = () => {
    setAddProjectId(selectedProjectId)
    setAddOpen(true)
  }

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !addProjectId || !heading.trim()) return
    setAdding(true)
    setError(null)
    try {
      await createImplementation(user.id, {
        projectId: addProjectId,
        heading,
        description,
      })
      setHeading('')
      setDescription('')
      setAddOpen(false)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item.')
    } finally {
      setAdding(false)
    }
  }

  const bulkItems = parseBulkImplementations(bulkInput)

  const handleBulkAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !addProjectId || bulkItems.length === 0) return
    setAdding(true)
    setError(null)
    try {
      await createBulkImplementations(user.id, addProjectId, bulkItems)
      setBulkInput('')
      setAddOpen(false)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to bulk add.')
    } finally {
      setAdding(false)
    }
  }

  const handleStatusChange = async (
    item: PendingImplementation,
    nextStatus: ImplementationStatus,
  ) => {
    if (!user) return
    if (nextStatus === 'need_review') {
      setReviewTarget(item)
      setRemarksInput(item.remarks ?? '')
      return
    }

    setError(null)
    try {
      await updateImplementationStatus(user.id, item.id, nextStatus)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.')
    }
  }

  const handleSaveReviewRemarks = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !reviewTarget || !remarksInput.trim()) return
    setSavingReview(true)
    setError(null)
    try {
      await updateImplementationStatus(
        user.id,
        reviewTarget.id,
        'need_review',
        remarksInput,
      )
      setReviewTarget(null)
      setRemarksInput('')
      await loadAll()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save review remarks.',
      )
    } finally {
      setSavingReview(false)
    }
  }

  const openEditModal = (item: PendingImplementation) => {
    setActionItem(null)
    setViewingItem(null)
    setEditingItem(item)
    setEditProjectId(item.projectId)
    setEditHeading(item.heading)
    setEditDescription(item.description)
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !editingItem || !editProjectId || !editHeading.trim()) return
    setSavingEdit(true)
    setError(null)
    try {
      await updateImplementation(user.id, editingItem.id, {
        projectId: editProjectId,
        heading: editHeading,
        description: editDescription,
      })
      setEditingItem(null)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update item.')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleCopyItem = async (item: PendingImplementation) => {
    const text = item.description
      ? `${item.heading}\n\n${item.description}`
      : item.heading
    await navigator.clipboard.writeText(text)
    setCopiedId(item.id)
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === item.id ? null : curr))
    }, 1800)
  }

  const handleConfirmDelete = async () => {
    if (!user || !pendingDelete) return
    setDeleting(true)
    setError(null)
    try {
      await deleteImplementation(user.id, pendingDelete.id)
      setPendingDelete(null)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <LoadingScreen label="Loading pending implementations..." />
  }

  const projectMap = new Map(projects.map((p) => [p.id, p.name]))
  const activeItems = items.filter((item) => item.status !== 'done')
  const doneCount = items.filter((item) => item.status === 'done').length

  const projectScopedItems = selectedProjectId
    ? activeItems.filter((item) => item.projectId === selectedProjectId)
    : activeItems

  const pendingCount = projectScopedItems.filter(
    (item) => item.status === 'pending',
  ).length
  const reviewCount = projectScopedItems.filter(
    (item) => item.status === 'need_review',
  ).length

  const q = searchQuery.trim().toLowerCase()
  const filteredItems = projectScopedItems.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false
    if (!q) return true
    const projName = (projectMap.get(item.projectId) ?? '').toLowerCase()
    return (
      item.heading.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.remarks ?? '').toLowerCase().includes(q) ||
      projName.includes(q)
    )
  })

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIdx = (currentPage - 1) * PAGE_SIZE
  const visibleItems = filteredItems.slice(startIdx, startIdx + PAGE_SIZE)

  const projectCounts = projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      count: activeItems.filter((item) => item.projectId === p.id).length,
    }))
    .filter((p) => p.count > 0)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          Pending Implementation
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={handleOpenAdd}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
          <Link to="/history">
            <Button size="sm" variant="secondary">
              <History className="h-4 w-4" />
              History ({doneCount})
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Search + Quick Finds */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all')
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === 'all'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              All ({projectScopedItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('pending')
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === 'pending'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('need_review')
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === 'need_review'
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Need Review ({reviewCount})
            </button>
          </div>
        </div>

        {projectCounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId('')
                setPage(1)
              }}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedProjectId === ''
                  ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
              }`}
            >
              All Projects
            </button>
            {projectCounts.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => {
                  setSelectedProjectId(proj.id)
                  setPage(1)
                }}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedProjectId === proj.id
                    ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                {proj.name} ({proj.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pending Checklist */}
      {visibleItems.length === 0 ? (
        <Card className="py-12 text-center">
          <ListTodo className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium">
            {selectedProjectId
              ? 'No pending items for this project'
              : 'Select a project above to add pending items'}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const projectName = projectMap.get(item.projectId) ?? 'Project'
            const isReview = item.status === 'need_review'
            return (
              <Card
                key={item.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                  isReview ? 'border-amber-300 dark:border-amber-500/40' : ''
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {/* Done Checkbox */}
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(item, 'done')}
                    aria-label={`Mark ${item.heading} as done`}
                    className="mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border-2 border-slate-300 bg-white text-white transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-600 dark:bg-slate-950 dark:hover:border-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5 text-transparent hover:text-emerald-500" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActionItem(item)}
                        className="cursor-pointer text-left text-sm font-semibold text-slate-900 transition-colors hover:text-indigo-600 hover:underline dark:text-slate-100 dark:hover:text-indigo-400"
                      >
                        {item.heading}
                      </button>
                      {!selectedProjectId && (
                        <Badge tone="indigo">{projectName}</Badge>
                      )}
                      {isReview && item.remarks && (
                        <div className="group relative inline-flex">
                          <span
                            tabIndex={0}
                            title={item.remarks}
                            className="inline-flex cursor-help items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Need Review
                          </span>
                          <div className="pointer-events-none absolute bottom-full left-0 z-30 mb-1.5 hidden w-64 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-within:block">
                            <p className="font-semibold text-amber-300">
                              Remarks
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap">
                              {item.remarks}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                    {item.description && (
                      <p className="whitespace-pre-wrap break-words text-xs text-slate-600 dark:text-slate-400">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Status Bar + Delete */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(item, 'pending')}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.status === 'pending'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      Pending
                    </button>

                    <div className="group relative inline-flex">
                      <button
                        type="button"
                        onClick={() =>
                          void handleStatusChange(item, 'need_review')
                        }
                        title={item.remarks ?? undefined}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          isReview
                            ? 'bg-amber-500 text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3" />
                        Need Review
                      </button>
                      {isReview && item.remarks && (
                        <div className="pointer-events-none absolute bottom-full right-0 z-30 mb-1.5 hidden w-64 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg group-hover:block">
                          <p className="font-semibold text-amber-300">
                            Remarks
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">
                            {item.remarks}
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleStatusChange(item, 'done')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-emerald-600 hover:text-white dark:text-slate-400"
                    >
                      <Check className="h-3 w-3" />
                      Done
                    </button>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingDelete(item)}
                    aria-label="Delete item"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Pagination */}
      {filteredItems.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span>
            Showing {startIdx + 1}–
            {Math.min(startIdx + PAGE_SIZE, filteredItems.length)} of{' '}
            {filteredItems.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
              {currentPage} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Add Pending Implementation Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => !adding && setAddOpen(false)}
        >
          <div
            className="animate-pop-in w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                Add Pending Implementation
              </h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Project
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Select Project"
                  searchPlaceholder="Search..."
                  value={addProjectId}
                  onChange={setAddProjectId}
                  options={[
                    { value: '', label: 'Select project...' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                    })),
                  ]}
                />
              </div>

              {addProjectId && (
                <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setAddMode('single')}
                      className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        addMode === 'single'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddMode('bulk')}
                      className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        addMode === 'bulk'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      Bulk
                    </button>
                  </div>

                  {addMode === 'single' ? (
                    <form onSubmit={handleAddItem} className="space-y-3">
                      <input
                        type="text"
                        required
                        autoFocus
                        value={heading}
                        onChange={(e) => setHeading(e.target.value)}
                        placeholder="Heading"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                      />
                      <textarea
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Description"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                      />
                      <div className="flex justify-end gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setAddOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={adding || !heading.trim()}
                        >
                          <Plus className="h-4 w-4" />
                          {adding ? 'Adding...' : 'Add'}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleBulkAdd} className="space-y-3">
                      <textarea
                        rows={5}
                        required
                        autoFocus
                        value={bulkInput}
                        onChange={(e) => setBulkInput(e.target.value)}
                        placeholder="Item 1, Item 2 or one per line (Heading – Description)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                      />
                      <div className="flex justify-end gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setAddOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={adding || bulkItems.length === 0}
                        >
                          <Plus className="h-4 w-4" />
                          {adding
                            ? 'Adding...'
                            : `Bulk Add (${bulkItems.length})`}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Heading Action Popup (View / Edit / Delete) */}
      {actionItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setActionItem(null)}
        >
          <div
            className="animate-pop-in w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold">
                  {actionItem.heading}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {projectMap.get(actionItem.projectId) ?? 'Project'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionItem(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const target = actionItem
                  setActionItem(null)
                  setViewingItem(target)
                }}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openEditModal(actionItem)}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  const target = actionItem
                  setActionItem(null)
                  setPendingDelete(target)
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Item Popup */}
      {viewingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setViewingItem(null)}
        >
          <div
            className="animate-pop-in max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  {viewingItem.heading}
                </h2>
                <Badge tone="indigo">
                  {projectMap.get(viewingItem.projectId) ?? 'Project'}
                </Badge>
                {viewingItem.status === 'need_review' ? (
                  <Badge tone="amber">Need Review</Badge>
                ) : (
                  <Badge tone="neutral">Pending</Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewingItem.description ? (
              <div className="mt-4 max-h-[45vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {viewingItem.description}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-400">No description.</p>
            )}

            {viewingItem.status === 'need_review' && viewingItem.remarks && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950 dark:text-amber-300">
                <span className="font-semibold">Remarks: </span>
                {viewingItem.remarks}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleCopyItem(viewingItem)}
              >
                {copiedId === viewingItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => openEditModal(viewingItem)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button size="sm" onClick={() => setViewingItem(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Item Popup */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => !savingEdit && setEditingItem(null)}
        >
          <div
            className="animate-pop-in w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Edit Implementation</h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Project
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Edit Project"
                  searchPlaceholder="Search..."
                  value={editProjectId}
                  onChange={setEditProjectId}
                  options={projects.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Heading *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={editHeading}
                  onChange={(e) => setEditHeading(e.target.value)}
                  placeholder="Heading"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Description
                </label>
                <textarea
                  rows={5}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={savingEdit}
                  onClick={() => setEditingItem(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingEdit || !editHeading.trim()}
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Need Review Remarks Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => !savingReview && setReviewTarget(null)}
        >
          <div
            className="animate-pop-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-semibold">
                Remarks — {reviewTarget.heading}
              </h2>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveReviewRemarks} className="mt-4 space-y-3">
              <textarea
                rows={4}
                required
                autoFocus
                value={remarksInput}
                onChange={(e) => setRemarksInput(e.target.value)}
                placeholder="Reason why it needs review..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={savingReview}
                  onClick={() => setReviewTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingReview || !remarksInput.trim()}
                >
                  {savingReview ? 'Saving...' : 'Save Remarks'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `Delete "${pendingDelete.heading}"?` : ''}
        description="Are you sure you want to delete this item?"
        deleting={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
