import { cn } from '@/lib/utils'

export type SheruPose =
  | 'welcome'
  | 'task-completed'
  | 'bug-fixed'
  | 'audit-completed'
  | 'approval'
  | 'milestone'
  | 'project-launched'
  | 'motivation'
  | 'thinking'
  | 'done'
  | 'success'
  | 'report'
  | 'victory'

type SheruSize = 'sm' | 'md' | 'lg'

interface SheruMascotProps {
  pose: SheruPose
  alt?: string
  size?: SheruSize
  className?: string
}

const SIZE_CLASSES: Record<SheruSize, string> = {
  sm: 'h-16 w-auto',
  md: 'h-24 w-auto',
  lg: 'h-32 w-auto',
}

/** Consistent, lightweight mascot image component for Sheru Bhai poses. */
export function SheruMascot({
  pose,
  alt,
  size = 'md',
  className,
}: SheruMascotProps) {
  return (
    <img
      src={`/assets/sheru/sheru-${pose}.png`}
      alt={alt ?? `Sheru Bhai — ${pose.replace(/-/g, ' ')}`}
      loading="lazy"
      decoding="async"
      className={cn(
        'animate-fade-up select-none rounded-xl border border-slate-200 bg-white object-contain shadow-xs dark:border-slate-800',
        SIZE_CLASSES[size],
        className,
      )}
    />
  )
}
