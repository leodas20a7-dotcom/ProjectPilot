import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { SheruPose } from '@/components/ui/SheruMascot'

interface SheruPopupProps {
  pose: SheruPose | null
  onClose: () => void
}

/** Animated celebration/feedback popup displaying the event-matched Sheru Bhai image. */
export function SheruPopup({ pose, onClose }: SheruPopupProps) {
  useEffect(() => {
    if (!pose) return
    const timer = window.setTimeout(onClose, 2000)
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleKey)
    }
  }, [pose, onClose])

  if (!pose) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sheru Bhai — ${pose.replace(/-/g, ' ')}`}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-pop-in relative flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <img
          src={`/assets/sheru/sheru-${pose}.png`}
          alt={`Sheru Bhai — ${pose.replace(/-/g, ' ')}`}
          className="h-72 w-auto select-none rounded-xl object-contain sm:h-80"
        />
      </div>
    </div>,
    document.body,
  )
}
