import { useEffect, useState } from 'react'
import type { DirectoryListing, FileKind, FileSelection, FileSystemItem } from '@shared/types'

interface FileDialogProps {
  title: string
  kind: FileKind
  mode: 'open' | 'save'
  initialDirectory?: string
  initialFileName?: string
  confirmText?: string
  onCancel: () => void
  onConfirm: (selection: FileSelection) => void | Promise<void>
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
}

export default function FileDialog({
  title,
  kind,
  mode,
  initialDirectory,
  initialFileName = '',
  confirmText,
  onCancel,
  onConfirm
}: FileDialogProps) {
  const [listing, setListing] = useState<DirectoryListing | null>(null)
  const [selected, setSelected] = useState<FileSystemItem | null>(null)
  const [fileName, setFileName] = useState(initialFileName)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadDirectory = async (directoryPath?: string) => {
    setLoading(true)
    setError('')
    setSelected(null)
    try {
      setListing(await window.api.listDirectory(directoryPath, kind))
    } catch (reason) {
      setListing(null)
      setError(errorMessage(reason))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDirectory(initialDirectory)
    // 仅在打开窗口时载入初始目录
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || busy) return
      event.stopPropagation()
      onCancel()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [busy, onCancel])

  const handleConfirm = async (file?: FileSystemItem) => {
    const target = file ?? selected
    if (mode === 'open' && !target) return
    if (mode === 'save' && !fileName.trim()) {
      setError('请输入导出文件名')
      return
    }
    if (!listing) return
    setBusy(true)
    setError('')
    try {
      await onConfirm({
        path: target?.path ?? '',
        directory: listing.path,
        name: mode === 'save' ? fileName.trim() : target?.name ?? ''
      })
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const isCurrent = (itemPath: string) => listing?.path.toLowerCase() === itemPath.toLowerCase()
  const actionText = confirmText ?? (mode === 'save' ? '导出到这里' : '选择文件')

  return (
    <div className="modal-mask file-dialog-mask" onMouseDown={busy ? undefined : onCancel}>
      <section
        className="file-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="file-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2 id="file-dialog-title">{title}</h2>
            <p>{mode === 'save' ? '选择文件夹并填写备份文件名' : kind === 'images' ? '支持 JPG、PNG、WebP、GIF、BMP 图片' : '选择之前导出的 JSON 备份文件'}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} disabled={busy} aria-label="关闭">×</button>
        </header>

        <div className="file-dialog-body">
          <aside className="file-sidebar">
            <div className="file-side-title">快捷位置</div>
            {listing?.shortcuts.map((item) => (
              <button
                key={item.label}
                type="button"
                className={isCurrent(item.path) ? 'file-location active' : 'file-location'}
                onClick={() => void loadDirectory(item.path)}
                disabled={busy}
              >
                <span className="location-dot" />
                {item.label}
              </button>
            ))}
            <div className="file-side-title drives">磁盘</div>
            <div className="drive-list">
              {listing?.drives.map((drive) => (
                <button
                  key={drive.path}
                  type="button"
                  className={isCurrent(drive.path) ? 'file-location active' : 'file-location'}
                  onClick={() => void loadDirectory(drive.path)}
                  disabled={busy}
                >
                  <span className="drive-icon">▰</span>
                  {drive.name}
                </button>
              ))}
            </div>
          </aside>

          <div className="file-browser">
            <div className="file-toolbar">
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => listing?.parent && void loadDirectory(listing.parent)}
                disabled={!listing?.parent || loading || busy}
                title="返回上一级"
              >
                ← 上一级
              </button>
              <div className="current-directory" title={listing?.path}>{listing?.path || '读取目录中…'}</div>
              <button type="button" className="icon-btn" onClick={() => void loadDirectory(listing?.path)} disabled={loading || busy} aria-label="刷新" title="刷新">↻</button>
            </div>

            <div className="file-list" onDoubleClick={(event) => event.stopPropagation()}>
              {loading ? <div className="file-list-state">正在读取文件夹…</div> : null}
              {!loading && listing?.directories.length === 0 && listing.files.length === 0 ? (
                <div className="file-list-state">此文件夹没有可显示的{kind === 'images' ? '图片' : ' JSON 备份'}文件</div>
              ) : null}
              {!loading && listing ? (
                <>
                  {listing.directories.map((directory) => (
                    <button
                      key={directory.path}
                      type="button"
                      className="file-row"
                      onDoubleClick={() => void loadDirectory(directory.path)}
                      onClick={() => setSelected(null)}
                      title="双击打开文件夹"
                    >
                      <span className="file-type-icon folder">▰</span>
                      <span className="file-name">{directory.name}</span>
                      <span className="file-kind">文件夹</span>
                    </button>
                  ))}
                  {listing.files.map((file) => (
                    <button
                      key={file.path}
                      type="button"
                      className={selected?.path === file.path ? 'file-row selected' : 'file-row'}
                      onClick={() => {
                        setSelected(file)
                        if (mode === 'save') setFileName(file.name)
                      }}
                      onDoubleClick={() => mode === 'open' && void handleConfirm(file)}
                    >
                      <span className={`file-type-icon ${kind}`}>{kind === 'images' ? '▧' : '{}'}</span>
                      <span className="file-name">{file.name}</span>
                      <span className="file-kind">{kind === 'images' ? '图片' : 'JSON'}</span>
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          </div>
        </div>

        <footer className="file-dialog-foot">
          <div className="file-selection-field">
            <span>{mode === 'save' ? '文件名' : '已选择'}</span>
            {mode === 'save' ? (
              <input
                className="input"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void handleConfirm()
                  }
                }}
                placeholder="输入备份文件名"
              />
            ) : (
              <div className="selected-file-name">{selected?.name || '尚未选择文件'}</div>
            )}
          </div>
          {error ? <div className="form-error file-error">{error}</div> : null}
          <div className="file-dialog-actions">
            <button type="button" className="btn" onClick={onCancel} disabled={busy}>取消</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleConfirm()}
              disabled={busy || loading || !listing || (mode === 'open' && !selected)}
            >
              {busy ? '处理中…' : actionText}
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}
