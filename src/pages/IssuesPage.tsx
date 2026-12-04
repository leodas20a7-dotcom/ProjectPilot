import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/useAuth'
import { getRiskTone } from '@/lib/badgeTones'
import { listProjects } from '@/lib/projectStore'
import { suggestIssueCategory, suggestIssueSeverity } from '@/lib/workflowEngine'
import { createIssue, listIssues } from '@/lib/workflowStore'
import type { Project } from '@/types/project'
import {
  ISSUE_CATEGORIES,
  type IssueCategory,
  type IssueRecord,
} from '@/types/workflow'
import type { RiskLevel } from '@/types/workspace'

/** Issue intake and list with AI-assisted category & severity classification. */
export function IssuesPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [issues, setIssues] = useState<IssueRecord[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [showNew, setShowNew] = useState(false)

  const [projectId, setProjectId] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [errorLogs, setErrorLogs] = useState('')
  const [codeSnippets, setCodeSnippets] = useState('')
  const [categoryOverride, setCategoryOverride] = useState<IssueCategory | ''>(
    '',
  )
  const [severityOverride, setSeverityOverride] = useState<RiskLevel | ''>('')
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadAll = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [issueList, projList] = await Promise.all([
        listIssues(user.id),
        listProjects(user.id),
      ])
      setIssues(issueList)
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

  const suggestedCategory = suggestIssueCategory(description, errorLogs)
  const suggestedSeverity = suggestIssueSeverity(suggestedCategory, description)

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !title.trim() || !description.trim()) return
    setCreating(true)
    try {
      const created = await createIssue(user.id, {
        projectId: projectId || null,
        title,
        description,
        errorLogs,
        codeSnippets,
        category: categoryOverride || suggestedCategory,
        severity: severityOverride || suggestedSeverity,
      })
      navigate(`/issues/${created.id}`)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Issues</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Investigate root causes before making changes.
          </p>
        </div>
        <Button
          onClick={() => setShowNew((v) => !v)}
          className="transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0"
        >
          <Plus className="h-4 w-4" />
          Report Issue
        </Button>
      </div>

      {showNew && (
        <Card className="animate-fade-up">
          <h2 className="text-sm font-semibold">Issue Intake</h2>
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
                  Category
                </label>
                <SearchableSelect
                  ariaLabel="Issue Category"
                  searchPlaceholder="Search categories..."
                  value={categoryOverride}
                  onChange={(val) =>
                    setCategoryOverride(val as IssueCategory | '')
                  }
                  options={[
                    { value: '', label: `Auto (${suggestedCategory})` },
                    ...ISSUE_CATEGORIES.map((c) => ({
                      value: c.value,
                      label: c.label,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Severity
                </label>
                <SearchableSelect
                  ariaLabel="Issue Severity"
                  searchPlaceholder="Search severity..."
                  value={severityOverride}
                  onChange={(val) =>
                    setSeverityOverride(val as RiskLevel | '')
                  }
                  options={[
                    { value: '', label: `Auto (${suggestedSeverity})` },
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'high', label: 'High' },
                    { value: 'critical', label: 'Critical' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., My payment system is failing"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Description *</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happens vs. what you expected..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium">
                  Logs (Optional)
                </label>
                <textarea
                  rows={3}
                  value={errorLogs}
                  onChange={(e) => setErrorLogs(e.target.value)}
                  placeholder="Paste stack traces or HTTP errors..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Code (Optional)
                </label>
                <textarea
                  rows={3}
                  value={codeSnippets}
                  onChange={(e) => setCodeSnippets(e.target.value)}
                  placeholder="Paste relevant code..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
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
                {creating ? 'Creating...' : 'Start Investigation'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <LoadingScreen label="Loading issues..." />
      ) : issues.length === 0 ? (
        <Card className="animate-fade-up py-12 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium">No issues logged yet</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {issues.map((issue, idx) => (
            <Link key={issue.id} to={`/issues/${issue.id}`} className="block">
              <Card
                style={{ animationDelay: `${60 + idx * 45}ms` }}
                className="animate-fade-up group flex flex-wrap items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-500"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition-transform duration-200 group-hover:scale-105 dark:bg-rose-500/15 dark:text-rose-400">
                    <AlertCircle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                        {issue.title}
                      </h2>
                      <Badge tone={getRiskTone(issue.severity)}>
                        {issue.severity}
                      </Badge>
                      <Badge tone="indigo">{issue.category}</Badge>
                      <Badge
                        tone={issue.status === 'closed' ? 'emerald' : 'neutral'}
                      >
                        {issue.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {issue.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{new Date(issue.updatedAt).toLocaleDateString()}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
