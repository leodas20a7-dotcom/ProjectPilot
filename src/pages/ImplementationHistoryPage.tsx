import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { FormattedMarkdown } from '@/components/ui/FormattedMarkdown'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import {
  deleteImplementation,
  listImplementations,
  stripMarkdownPreview,
  updateImplementationStatus,
  type PendingImplementation,
} from '@/lib/pendingImplementationStore'
import { listProjects } from '@/lib/projectStore'
import type { Project } from '@/types/project'

/** Completed project implementations history with project filter, restore, and delete. */
export function ImplementationHistoryPage() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [projects, setProjects] = useState<Project[]>([])
  const [items, setItems] = useState<PendingImplementation[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewingItem, setViewingItem] = useState<PendingImplementation | null>(
    null,
  )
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
      setError(err instanceof Error ? err.message : 'Failed to load history.')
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
            err instanceof Error ? err.message : 'Failed to load history.',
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

  const handleRestore = async (item: PendingImplementation) => {
    if (!user) return
    setError(null)
    try {
      await updateImplementationStatus(user.id, item.id, 'pending')
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore item.')
    }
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
    return <LoadingScreen label="Loading history..." />
  }

  const projectMap = new Map(projects.map((p) => [p.id, p.name]))
  const q = searchQuery.trim().toLowerCase()
  const doneItems = items
    .filter((item) => item.status === 'done')
    .filter((item) => {
      if (selectedProjectId && item.projectId !== selectedProjectId) {
        return false
      }
      if (!q) return true
      const projName = (projectMap.get(item.projectId) ?? '').toLowerCase()
      return (
        item.heading.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        projName.includes(q)
      )
    })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <Link to="/pending">
          <Button size="sm" variant="secondary">
            <ArrowLeft className="h-4 w-4" />
            Pending Implementation
          </Button>
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <SearchableSelect
            compact
            ariaLabel="Filter by Project"
            searchPlaceholder="Search..."
            value={selectedProjectId}
            onChange={setSelectedProjectId}
            options={[
              { value: '', label: 'All Projects' },
              ...projects.map((p) => ({
                value: p.id,
                label: p.name,
              })),
            ]}
          />
        </div>
        <div className="relative sm:col-span-8">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Done List */}
      {doneItems.length === 0 ? (
        <Card className="py-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium">No completed items yet</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {doneItems.map((item) => {
            const projectName = projectMap.get(item.projectId) ?? 'Project'
            return (
              <Card
                key={item.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    <span className="text-sm font-semibold">{item.heading}</span>
                    <Badge tone="indigo">{projectName}</Badge>
                    <Badge tone="emerald">Done</Badge>
                  </div>
                  {item.description && (
                    <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {stripMarkdownPreview(item.description)}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Completed{' '}
                    {new Date(
                      item.completedAt ?? item.updatedAt,
                    ).toLocaleString()}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setViewingItem(item)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRestore(item)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </Button>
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

      {viewingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setViewingItem(null)}
        >
          <div
            className="animate-pop-in max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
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
                <Badge tone="emerald">Done</Badge>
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
              <div className="mt-4 max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <FormattedMarkdown content={viewingItem.description} />
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-400">No description.</p>
            )}

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <Button size="sm" onClick={() => setViewingItem(null)}>
                Close
              </Button>
            </div>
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
