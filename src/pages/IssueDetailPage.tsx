import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, GitBranch, Plus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruMascot } from '@/components/ui/SheruMascot'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import { getRiskTone } from '@/lib/badgeTones'
import { listIssues, updateIssueInvestigation } from '@/lib/workflowStore'
import type { IssueRecord, IssueStatus } from '@/types/workflow'

/** 8-stage Intelligent Issue Handling detail view separating root cause from hypotheses. */
export function IssueDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()

  const [issue, setIssue] = useState<IssueRecord | null>(null)
  const [rootCause, setRootCause] = useState('')
  const [newHypothesis, setNewHypothesis] = useState('')
  const [status, setStatus] = useState<IssueStatus>('investigating')
  const [loading, setLoading] = useState(true)
  const [savedMsg, setSavedMsg] = useState(false)
  const [showBugFixedPopup, setShowBugFixedPopup] = useState(false)

  const loadIssue = useCallback(async () => {
    if (!user || !id) return
    setLoading(true)
    try {
      const list = await listIssues(user.id)
      const found = list.find((i) => i.id === id) ?? null
      setIssue(found)
      if (found) {
        setRootCause(found.rootCause)
        setStatus(found.status)
      }
    } finally {
      setLoading(false)
    }
  }, [user, id])

  useEffect(() => {
    let active = true
    async function init() {
      if (!active) return
      await loadIssue()
    }
    void init()
    return () => {
      active = false
    }
  }, [loadIssue])

  if (loading) {
    return <LoadingScreen label="Loading issue..." />
  }

  if (!issue) {
    return (
      <Card className="py-12 text-center">
        <p className="text-sm font-medium">Issue not found.</p>
        <Link to="/issues" className="mt-3 inline-block">
          <Button size="sm" variant="secondary">
            Back to Issues
          </Button>
        </Link>
      </Card>
    )
  }

  const handleSaveRootCause = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return
    setSavedMsg(false)
    await updateIssueInvestigation(user.id, issue.id, {
      rootCause,
      status,
    })
    setSavedMsg(true)
    if (status === 'closed') {
      setShowBugFixedPopup(true)
    }
    await loadIssue()
  }

  const handleAddHypothesis = async () => {
    if (!user || !newHypothesis.trim()) return
    await updateIssueInvestigation(user.id, issue.id, {
      hypotheses: [...issue.hypotheses, newHypothesis.trim()],
    })
    setNewHypothesis('')
    await loadIssue()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/issues"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Issues
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {issue.title}
            </h1>
            <Badge tone={getRiskTone(issue.severity)}>{issue.severity}</Badge>
            <Badge tone="indigo">{issue.category}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {issue.description}
          </p>
        </div>

        {issue.taskId && (
          <Link to={`/workflows/${issue.taskId}`}>
            <Button size="sm">
              <GitBranch className="h-4 w-4" />
              Open Investigation Workflow
            </Button>
          </Link>
        )}
      </div>

      {issue.status === 'closed' && (
        <Card className="animate-fade-up flex items-center gap-4 border-emerald-200 bg-white p-4 dark:border-emerald-500/40">
          <SheruMascot pose="bug-fixed" size="md" />
          <div>
            <p className="text-sm font-semibold">Issue Resolved</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Root cause documented and issue closed.
            </p>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">
            Confirmed Root Cause &amp; Status
          </h2>
          <form onSubmit={handleSaveRootCause} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Issue Status
              </label>
              <SearchableSelect
                ariaLabel="Issue Status"
                searchPlaceholder="Search statuses..."
                value={status}
                onChange={(val) => setStatus(val as IssueStatus)}
                options={[
                  { value: 'open', label: 'Open' },
                  { value: 'investigating', label: 'Investigating' },
                  { value: 'awaiting_approval', label: 'Awaiting Approval' },
                  { value: 'fixing', label: 'Fixing' },
                  { value: 'verifying', label: 'Verifying' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium">
                Confirmed Root Cause (Evidence-Backed Only)
              </label>
              <textarea
                rows={4}
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value)}
                placeholder="Record only verified root causes backed by logs or code inspection..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex items-center justify-end gap-3">
              {savedMsg && (
                <span className="text-xs font-medium text-emerald-600">
                  Saved
                </span>
              )}
              <Button type="submit" size="sm">
                Save Findings
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">
            Hypotheses (Unconfirmed Theories)
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newHypothesis}
              onChange={(e) => setNewHypothesis(e.target.value)}
              placeholder="Add an unverified hypothesis to test..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleAddHypothesis()}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
          {issue.hypotheses.length === 0 ? (
            <p className="text-xs text-slate-500">
              No hypotheses recorded yet.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {issue.hypotheses.map((h, i) => (
                <li
                  key={`${h}-${i}`}
                  className="rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                >
                  {h}
                </li>
              ))}
            </ul>
          )}

          {issue.errorLogs && (
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500">Error Logs</p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-50 p-2.5 font-mono text-[11px] dark:bg-slate-950">
                {issue.errorLogs}
              </pre>
            </div>
          )}
        </Card>
      </div>
      <SheruPopup
        pose={showBugFixedPopup ? 'bug-fixed' : null}
        onClose={() => setShowBugFixedPopup(false)}
      />
    </div>
  )
}
