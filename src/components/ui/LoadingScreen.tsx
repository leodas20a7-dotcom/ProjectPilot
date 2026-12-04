import { cn } from '@/lib/utils'

interface LoadingScreenProps {
  fullScreen?: boolean
  label?: string
  className?: string
}

/** Branded ProjectPilot loading screen using the app logo to hide data fetch delays. */
export function LoadingScreen({
  fullScreen = false,
  label = 'Loading...',
  className,
}: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-4',
        fullScreen
          ? 'min-h-screen bg-[var(--bg-canvas)] px-4'
          : 'min-h-[320px] rounded-xl border border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-slate-900',
        className,
      )}
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-2xl bg-indigo-500/20" />
        <img
          src="/logo.svg"
          alt="ProjectPilot"
          className="relative h-14 w-14 select-none rounded-2xl shadow-sm"
        />
      </div>

      <div className="flex flex-col items-center gap-2">
        <div className="h-1 w-32 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="animate-loading-bar h-full w-1/2 rounded-full bg-indigo-600 dark:bg-indigo-500" />
        </div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {label}
        </p>
      </div>
    </div>
  )
}
