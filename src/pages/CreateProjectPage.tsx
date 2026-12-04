import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/context/useAuth'
import { useWorkspace } from '@/context/useWorkspace'
import { addProjectContext, createProject } from '@/lib/projectStore'
import type { ProjectType } from '@/types/project'

const STEPS = [
  'Identity',
  'Project Type',
  'Tech Stack',
  'Existing / New',
  'Architecture & DB',
  'Constraints',
  'Review & Save',
]

/** 7-step guided Create Project wizard (allows skipping optional steps). */
export function CreateProjectPage() {
  const { user } = useAuth()
  const { mode } = useWorkspace()
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [projectType, setProjectType] = useState<ProjectType>('web_app')
  const [frontend, setFrontend] = useState('')
  const [backend, setBackend] = useState('')
  const [database, setDatabase] = useState('')
  const [authentication, setAuthentication] = useState('')
  const [hosting, setHosting] = useState('')
  const [devEnvironment, setDevEnvironment] = useState('')
  const [isExisting, setIsExisting] = useState(false)
  const [repoUrl, setRepoUrl] = useState('')
  const [initialArchitecture, setInitialArchitecture] = useState('')
  const [restrictions, setRestrictions] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canAdvance = step === 0 ? name.trim().length > 0 : true

  const handleSave = async () => {
    if (!user) return
    if (!name.trim()) {
      setError('Project name is required.')
      setStep(0)
      return
    }

    setSaving(true)
    setError(null)
    try {
      const project = await createProject(user.id, {
        name,
        description,
        projectType,
        isExisting,
        techStack: {
          frontend: frontend.trim() || undefined,
          backend: backend.trim() || undefined,
          database: database.trim() || undefined,
          authentication: authentication.trim() || undefined,
          hosting: hosting.trim() || undefined,
          devEnvironment: devEnvironment.trim() || undefined,
        },
        repoUrl,
        restrictions,
      })

      if (initialArchitecture.trim()) {
        await addProjectContext(user.id, {
          projectId: project.id,
          category: 'confirmed_architecture',
          title: 'Initial Architecture Notes',
          content: initialArchitecture.trim(),
          source: 'project_wizard',
          status: 'unverified',
          notes: 'Captured during project setup.',
        })
      }

      navigate(`/projects/${project.id}?created=1`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Create Project
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'beginner'
              ? 'Guided setup. Skip optional steps anytime.'
              : 'Configure stack, context, and constraints.'}
          </p>
        </div>
        <Badge tone="indigo">
          Step {step + 1} of {STEPS.length}
        </Badge>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-7 gap-1.5">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => (idx <= step || canAdvance ? setStep(idx) : null)}
            className={`rounded-md px-2 py-1.5 text-center text-[11px] font-medium transition-colors cursor-pointer ${
              idx === step
                ? 'bg-indigo-600 text-white'
                : idx < step
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      <Card className="space-y-4">
        {step === 0 && (
          <>
            <h2 className="text-base font-semibold">1. Project Identity</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Project Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., InvoiceFlow SaaS"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Project Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this software do and who is it for?"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-base font-semibold">2. Project Type</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['web_app', 'Web Application'],
                  ['mobile_app', 'Mobile Application'],
                  ['backend_api', 'Backend / API System'],
                  ['fullstack', 'Fullstack Platform'],
                  ['library_cli', 'Library / CLI Tool'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setProjectType(value)}
                  className={`rounded-lg border p-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                    projectType === value
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-base font-semibold">
              3. Technology Stack (Optional)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium">
                  Frontend Framework
                </label>
                <input
                  type="text"
                  value={frontend}
                  onChange={(e) => setFrontend(e.target.value)}
                  placeholder="React, Next.js, Vue..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Backend Technology
                </label>
                <input
                  type="text"
                  value={backend}
                  onChange={(e) => setBackend(e.target.value)}
                  placeholder="Supabase Edge Functions, Node..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Database</label>
                <input
                  type="text"
                  value={database}
                  onChange={(e) => setDatabase(e.target.value)}
                  placeholder="PostgreSQL, MySQL, MongoDB..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Authentication
                </label>
                <input
                  type="text"
                  value={authentication}
                  onChange={(e) => setAuthentication(e.target.value)}
                  placeholder="Supabase Auth, Clerk, Auth0..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Hosting &amp; Deployment
                </label>
                <input
                  type="text"
                  value={hosting}
                  onChange={(e) => setHosting(e.target.value)}
                  placeholder="Vercel, AWS, Cloudflare..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Dev Environment
                </label>
                <input
                  type="text"
                  value={devEnvironment}
                  onChange={(e) => setDevEnvironment(e.target.value)}
                  placeholder="Windows + Vite, Docker..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-base font-semibold">
              4. Existing or New Project
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setIsExisting(false)}
                className={`rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                  !isExisting
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-sm font-semibold">New Project</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Planning architecture and building from scratch.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setIsExisting(true)}
                className={`rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                  isExisting
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-sm font-semibold">Existing Project</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Auditing, fixing, or extending an active codebase.
                </p>
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium">
                Repository URL (Optional)
              </label>
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/username/repo"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-base font-semibold">
              5. Architecture &amp; Database Notes (Optional)
            </h2>
            <textarea
              rows={5}
              value={initialArchitecture}
              onChange={(e) => setInitialArchitecture(e.target.value)}
              placeholder="Summarize key tables, API routes, or core modules. Saved as an unverified context item until confirmed."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="text-base font-semibold">
              6. Project-Specific Restrictions (Optional)
            </h2>
            <textarea
              rows={4}
              value={restrictions}
              onChange={(e) => setRestrictions(e.target.value)}
              placeholder="e.g., Never modify billing tables without approval; always preserve existing RLS policies."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </>
        )}

        {step === 6 && (
          <>
            <h2 className="text-base font-semibold">7. Review &amp; Save</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Name</dt>
                <dd className="font-medium">{name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Type</dt>
                <dd className="font-medium">
                  {projectType.replace('_', ' ')} ({isExisting ? 'Existing' : 'New'})
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Description</dt>
                <dd>{description || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Stack</dt>
                <dd>
                  {[frontend, backend, database, authentication, hosting]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Restrictions</dt>
                <dd>{restrictions || '—'}</dd>
              </div>
            </dl>
          </>
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button
            variant="secondary"
            onClick={() => (step === 0 ? navigate('/projects') : setStep(step - 1))}
          >
            <ArrowLeft className="h-4 w-4" />
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>

          <div className="flex items-center gap-2">
            {step > 0 && step < STEPS.length - 1 && (
              <Button variant="ghost" onClick={() => setStep(step + 1)}>
                Skip
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button
                disabled={!canAdvance}
                onClick={() => setStep(step + 1)}
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button disabled={saving} onClick={() => void handleSave()}>
                <Check className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Project'}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}
