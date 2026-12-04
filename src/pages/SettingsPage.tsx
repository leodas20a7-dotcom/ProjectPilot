import { useState, type FormEvent } from 'react'
import { LogOut, Save } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import { useWorkspace } from '@/context/useWorkspace'
import type { ExperienceMode, TargetAgent } from '@/types/workspace'

/** User profile, workspace defaults, and session settings. */
export function SettingsPage() {
  const { user, isDemoMode, signOut, updateProfile } = useAuth()
  const { mode, setMode, theme, toggleTheme } = useWorkspace()

  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [defaultAgent, setDefaultAgent] = useState<TargetAgent>(
    user?.defaultAgent ?? 'antigravity',
  )
  const [defaultMode, setDefaultMode] = useState<ExperienceMode>(
    user?.experienceMode ?? mode,
  )
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPopup, setShowPopup] = useState(false)

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      await updateProfile({
        displayName: displayName.trim() || 'Developer',
        experienceMode: defaultMode,
        defaultAgent,
      })
      setMode(defaultMode)
      setSaved(true)
      setShowPopup(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Profile and workspace defaults.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Profile &amp; Defaults</h2>
            <Badge tone={isDemoMode ? 'amber' : 'emerald'}>
              {isDemoMode ? 'Local Preview' : 'Supabase Auth'}
            </Badge>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email
            </label>
            <input
              type="text"
              disabled
              value={user?.email ?? ''}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Mode
              </label>
              <SearchableSelect
                ariaLabel="Default Mode"
                searchPlaceholder="Search modes..."
                value={defaultMode}
                onChange={(val) => setDefaultMode(val as ExperienceMode)}
                options={[
                  {
                    value: 'beginner',
                    label: 'Beginner Mode (Guided)',
                    hint: 'Plain-language explanations & step-by-step guidance',
                  },
                  {
                    value: 'advanced',
                    label: 'Advanced Mode (Technical)',
                    hint: 'Concise technical specs & audit controls',
                  },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Target Agent
              </label>
              <SearchableSelect
                ariaLabel="Default Target Agent"
                searchPlaceholder="Search agents..."
                value={defaultAgent}
                onChange={(val) => setDefaultAgent(val as TargetAgent)}
                options={[
                  { value: 'antigravity', label: 'Antigravity' },
                  { value: 'cursor', label: 'Cursor' },
                  { value: 'claude_code', label: 'Claude Code' },
                  { value: 'codex', label: 'OpenAI Codex' },
                  { value: 'generic', label: 'Generic AI Agent' },
                ]}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={toggleTheme}>
              Theme: {theme === 'dark' ? 'Dark' : 'Light'}
            </Button>

            <div className="flex items-center gap-3">
              {saved && (
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Saved
                </span>
              )}
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">Session</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign out of your current workspace session.
          </p>
        </div>
        <Button variant="danger" size="sm" onClick={() => void signOut()}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </Card>
      <SheruPopup
        pose={showPopup ? 'welcome' : null}
        onClose={() => setShowPopup(false)}
      />
    </div>
  )
}
