import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { CoverCandidate } from '@shared/types'
import { coverSrc } from '../lib/format'

type SearchMode = 'name' | 'appId'

interface CoverFinderProps {
  initialName: string
  onCancel: () => void
  onSelect: (cover: string) => void
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
}

export default function CoverFinder({ initialName, onCancel, onSelect }: CoverFinderProps) {
  const [mode, setMode] = useState<SearchMode>('name')
  const [nameKeyword, setNameKeyword] = useState(initialName)
  const [appId, setAppId] = useState('')
  const [candidates, setCandidates] = useState<CoverCandidate[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(0)

  const activeTerm = mode === 'name' ? nameKeyword : appId

  const runSearch = useCallback(async (term: string, searchMode: SearchMode) => {
    const trimmed = term.trim()
    if (!trimmed) {
      setError(searchMode === 'name' ? '请输入游戏名' : '请输入 Steam App ID')
      return
    }
    const requestId = requestRef.current + 1
    requestRef.current = requestId
    setLoading(true)
    setSearched(true)
    setError('')
    setCandidates([])
    setSelectedId('')
    try {
      const found =
        searchMode === 'name'
          ? await window.api.searchCovers(trimmed)
          : await window.api.searchCoversByAppId(trimmed)
      if (requestRef.current === requestId) setCandidates(found)
    } catch (reason) {
      if (requestRef.current === requestId) setError(errorMessage(reason))
    } finally {
      if (requestRef.current === requestId) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (initialName.trim()) void runSearch(initialName, 'name')
    // 仅在打开弹窗时用当前游戏名自动搜索一次
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || applying) return
      // 阻止父表单的 Esc 监听同时关闭两层弹窗
      event.stopPropagation()
      onCancel()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [applying, onCancel])

  const selected = candidates.find((item) => item.id === selectedId) ?? null

  const switchMode = (next: SearchMode) => {
    if (next === mode) return
    setMode(next)
    setError('')
    setCandidates([])
    setSelectedId('')
    setSearched(false)
  }

  const handleSearch = (event: FormEvent) => {
    event.preventDefault()
    void runSearch(activeTerm, mode)
  }

  const handleConfirm = async () => {
    if (!selected || applying) return
    setApplying(true)
    setError('')
    try {
      onSelect(await window.api.commitCoverPreview(selected.preview))
    } catch (reason) {
      setError(errorMessage(reason))
      setApplying(false)
    }
  }

  return (
    <div className="modal-mask" onMouseDown={applying ? undefined : onCancel}>
      <section
        className="modal cover-finder"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cover-finder-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2 id="cover-finder-title">在线找封面</h2>
            <p>图片来自 Steam 商店，可按游戏名或 App ID 搜索；选中后会复制到本地</p>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} disabled={applying} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="cover-finder-body">
          <div className="segmented cover-finder-modes">
            <button
              type="button"
              className={mode === 'name' ? 'seg active' : 'seg'}
              onClick={() => switchMode('name')}
              disabled={loading}
            >
              按游戏名
            </button>
            <button
              type="button"
              className={mode === 'appId' ? 'seg active' : 'seg'}
              onClick={() => switchMode('appId')}
              disabled={loading}
            >
              按 App ID
            </button>
          </div>

          <form className="cover-finder-search" onSubmit={handleSearch}>
            <input
              className="input"
              value={activeTerm}
              onChange={(event) => {
                if (mode === 'name') setNameKeyword(event.target.value)
                else setAppId(event.target.value)
                setError('')
              }}
              placeholder={mode === 'name' ? '输入游戏名，例如：Elden Ring' : '输入数字 App ID，例如：1245620'}
              inputMode={mode === 'appId' ? 'numeric' : undefined}
              disabled={loading}
            />
            <button type="submit" className="btn btn-primary" disabled={loading || !activeTerm.trim()}>
              {loading ? '搜索中…' : '搜索'}
            </button>
          </form>

          {error ? <div className="form-error cover-finder-error">{error}</div> : null}

          {loading ? (
            <div className="cover-finder-grid" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="cover-finder-skeleton" />
              ))}
            </div>
          ) : candidates.length > 0 ? (
            <div className="cover-finder-grid">
              {candidates.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  className={candidate.id === selectedId ? 'cover-choice selected' : 'cover-choice'}
                  onClick={() => setSelectedId(candidate.id)}
                  title={`${candidate.gameName} · ${candidate.label}`}
                >
                  <span className="cover-choice-thumb">
                    <img
                      src={coverSrc(candidate.preview)}
                      alt={`${candidate.gameName} ${candidate.label}`}
                      loading="lazy"
                    />
                  </span>
                  <span className="cover-choice-name">{candidate.gameName}</span>
                  <span className="cover-choice-meta">
                    {candidate.label} · {candidate.width}×{candidate.height}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="cover-finder-empty">
              {searched
                ? mode === 'name'
                  ? '没有找到匹配的封面。Steam 按官方名匹配，试试英文名或更短的关键词'
                  : '没有找到该 App ID 对应的封面，请确认 ID 是否正确'
                : mode === 'name'
                  ? '输入游戏名开始搜索 Steam 商店封面'
                  : '输入 Steam App ID 开始查找封面，ID 可在商店链接中找到'}
            </div>
          )}
        </div>

        <footer className="modal-foot">
          <span className="cover-finder-selected">
            {selected ? `已选择：${selected.gameName} · ${selected.label}` : '点选一张候选图'}
          </span>
          <div className="spacer" />
          <button type="button" className="btn" onClick={onCancel} disabled={applying}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleConfirm()} disabled={!selected || applying}>
            {applying ? '保存中…' : '使用这张'}
          </button>
        </footer>
      </section>
    </div>
  )
}
