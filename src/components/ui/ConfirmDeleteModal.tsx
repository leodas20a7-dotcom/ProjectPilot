import { Button } from '@/components/ui/Button'

interface ConfirmDeleteModalProps {
  open: boolean
  title: string
  description?: string
  deleting?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** Reusable Yes/No confirmation modal for destructive delete actions. */
export function ConfirmDeleteModal({
  open,
  title,
  description = 'Are you sure you want to delete this?',
  deleting = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
      onClick={() => !deleting && onCancel()}
    >
      <div
        className="animate-pop-in w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {description}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={deleting}
            onClick={onCancel}
          >
            No
          </Button>
          <Button
            type="button"
            size="sm"
            variant="danger"
            disabled={deleting}
            onClick={onConfirm}
          >
            {deleting ? 'Deleting...' : 'Yes'}
          </Button>
        </div>
      </div>
    </div>
  )
}
