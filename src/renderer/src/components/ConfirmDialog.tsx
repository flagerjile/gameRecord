import { useEffect } from 'react'

interface ConfirmDialogProps {
  title: string
  description: string
  detail?: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function ConfirmDialog({
  title,
  description,
  detail,
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
  busy = false,
  onCancel,
  onConfirm
}: ConfirmDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || busy) return
      event.stopPropagation()
      onCancel()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [busy, onCancel])

  return (
    <div className="modal-mask confirm-mask" onMouseDown={busy ? undefined : onCancel}>
      <section
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={danger ? 'confirm-icon danger' : 'confirm-icon'}>{danger ? '!' : '↻'}</div>
        <div className="confirm-content">
          <h2 id="confirm-title">{title}</h2>
          <p id="confirm-description">{description}</p>
          {detail ? <div className="confirm-detail">{detail}</div> : null}
        </div>
        <footer className="confirm-actions">
          <button type="button" className="btn" onClick={onCancel} disabled={busy} autoFocus>
            {cancelText}
          </button>
          <button
            type="button"
            className={danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? '处理中…' : confirmText}
          </button>
        </footer>
      </section>
    </div>
  )
}
