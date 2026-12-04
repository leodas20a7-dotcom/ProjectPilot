import { useState, type FormEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/context/useAuth'
import { isSupabaseConfigured } from '@/lib/supabase'

/** Login and registration screen with interactive Sheru Bhai security-guard poses. */
export function AuthPage() {
  const { signIn, signUp, enterDemoMode } = useAuth()
  const [isRegister, setIsRegister] = useState(false)
  const [hasFlipped, setHasFlipped] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setSubmitting(true)
    try {
      if (isRegister) {
        await signUp(email, password, displayName || email.split('@')[0])
        setMessage(
          'Account created. Check your email if confirmation is enabled, or sign in.',
        )
      } else {
        await signIn(email, password)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const baseSheruImage = isRegister
    ? '/assets/sheru/sheru-auth-signup.png'
    : '/assets/sheru/sheru-hi.png'

  const baseSheruAlt = isRegister
    ? 'Sheru Bhai giving thumbs up for signup'
    : 'Sheru Bhai waving hello'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <div className="w-full max-w-3xl [perspective:1200px]">
        <Card
          key={isRegister ? 'register' : 'signin'}
          className={`${hasFlipped ? 'animate-card-flip' : 'animate-fade-up'} grid w-full overflow-hidden p-0 md:grid-cols-12`}
        >
        {/* Left Mascot & Brand Panel */}
        <div className="flex flex-col items-center justify-between border-b border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-950 md:col-span-5 md:border-b-0 md:border-r">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.svg"
              alt="ProjectPilot"
              className="h-9 w-9 rounded-xl shadow-xs"
            />
            <span className="text-lg font-semibold tracking-tight">
              ProjectPilot
            </span>
          </div>

          <div className="my-4 flex flex-col items-center">
            <div className="relative flex h-56 w-56 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800">
              <img
                src={baseSheruImage}
                alt={baseSheruAlt}
                className={`absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] select-none object-contain transition-all duration-300 ease-out ${
                  passwordFocused
                    ? 'scale-95 opacity-0'
                    : 'scale-100 opacity-100'
                }`}
              />
              <img
                src="/assets/sheru/sheru-auth-privacy.png"
                alt="Sheru Bhai covering eyes for password privacy"
                className={`absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] select-none object-contain transition-all duration-300 ease-out ${
                  passwordFocused
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'translate-y-4 scale-95 opacity-0'
                }`}
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {passwordFocused
              ? 'Eyes covered — password private'
              : isRegister
                ? 'Ready to build together'
                : 'Welcome back'}
          </p>
        </div>

        {/* Right Form Panel */}
        <div className="space-y-5 p-6 sm:p-8 md:col-span-7">
          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                if (isRegister) {
                  setHasFlipped(true)
                  setIsRegister(false)
                  setError(null)
                }
              }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                !isRegister
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isRegister) {
                  setHasFlipped(true)
                  setIsRegister(true)
                  setError(null)
                }
              }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                isRegister
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Create Account
            </button>
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              Supabase not configured. Use <strong>Local Preview</strong> below.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {message}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || !isSupabaseConfigured}
            >
              {submitting
                ? 'Please wait...'
                : isRegister
                  ? 'Create Account'
                  : 'Sign In'}
            </Button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-400">
              or
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <Button
            variant="secondary"
            className="w-full"
            onClick={enterDemoMode}
          >
            <ShieldCheck className="h-4 w-4 text-indigo-500" />
            Continue in Local Preview Mode
          </Button>
        </div>
        </Card>
      </div>
    </div>
  )
}
