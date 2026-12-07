import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface SheruNicknameCutsceneProps {
  onSaveNickname: (nickname: string) => Promise<void>
  onContinue: () => void
}

const QUESTION_TEXT = 'My lord, how can I call you?'

/** One-time gaming-style RPG cutscene where Sheru Bhai asks for the user's nickname. */
export function SheruNicknameCutscene({
  onSaveNickname,
  onContinue,
}: SheruNicknameCutsceneProps) {
  const [typedCount, setTypedCount] = useState(0)
  const [nickname, setNickname] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmedName, setConfirmedName] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (typedCount >= QUESTION_TEXT.length) {
      inputRef.current?.focus()
      return
    }
    const timer = setTimeout(() => {
      setTypedCount((prev) => prev + 1)
    }, 28)
    return () => clearTimeout(timer)
  }, [typedCount])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = nickname.trim()
    if (!clean || saving) return
    setSaving(true)
    setError(null)
    try {
      await onSaveNickname(clean)
      setConfirmedName(clean)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save nickname.',
      )
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sheru Bhai Greeting"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 p-4"
    >
      <div className="animate-pop-in flex w-full max-w-lg flex-col items-center">
        {/* Big Sheru Bhai Character */}
        <img
          src="/assets/sheru/sheru-lord-greet.png"
          alt="Sheru Bhai"
          className="animate-sheru-pop-out pointer-events-none relative z-10 -mb-6 h-60 w-auto select-none object-contain sm:h-72"
        />

        {/* RPG Dialogue Box */}
        <div className="relative z-20 w-full rounded-2xl border-2 border-indigo-500 bg-white p-6 shadow-2xl dark:bg-slate-900">
          <span className="absolute -top-3.5 left-5 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold tracking-wide text-white shadow-sm">
            Sheru Bhai
          </span>

          {confirmedName ? (
            <div className="space-y-4 py-2 text-center">
              <p className="text-base font-semibold text-indigo-600 dark:text-indigo-400">
                At your command, {confirmedName}!
              </p>
              <Button
                type="button"
                onClick={onContinue}
                className="rounded-xl px-6 py-2.5"
              >
                Welcome
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 pt-1">
              <p className="min-h-[1.75rem] text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {QUESTION_TEXT.slice(0, typedCount)}
                {typedCount < QUESTION_TEXT.length && (
                  <span className="ml-0.5 inline-block h-5 w-0.5 animate-pulse bg-indigo-500 align-middle" />
                )}
              </p>

              {error && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  required
                  maxLength={32}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Enter your nickname..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <Button
                  type="submit"
                  disabled={saving || !nickname.trim()}
                  className="rounded-xl px-5 py-2.5"
                >
                  <Sparkles className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Confirm'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
