import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { GAME_PRIORITIES, PLATFORM_OPTIONS } from '@shared/types'
import type { FileSelection, GamePriority } from '@shared/types'
import { coverSrc } from '../lib/format'
import FileDialog from './FileDialog'
import CoverFinder from './CoverFinder'

interface WishlistFormProps {
  onCancel: () => void
  onSubmit: (data: { name: string; platform: string; cover: string; priority: GamePriority; note: string }) => void
}

export default function WishlistForm({ onCancel, onSubmit }: WishlistFormProps) {
  const [name, setName] = useState('')
  const [platform, setPlatform] = useState('')
  const [platformOpen, setPlatformOpen] = useState(false)
  const [platformQuery, setPlatformQuery] = useState('')
  const [cover, setCover] = useState('')
  const [priority, setPriority] = useState<GamePriority>('中')
  const [note, setNote] = useState('')
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  const [coverFinderOpen, setCoverFinderOpen] = useState(false)
  const [error, setError] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const platformRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (platformOpen) setPlatformOpen(false)
      else onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel, platformOpen])

  useEffect(() => {
    if (!platformOpen) return
    const onMouseDown = (event: MouseEvent) => {
      if (!platformRef.current?.contains(event.target as Node)) setPlatformOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [platformOpen])

  const platformChoices = useMemo(() => {
    const query = platformQuery.trim().toLowerCase()
    const options = platform && !PLATFORM_OPTIONS.includes(platform) ? [platform, ...PLATFORM_OPTIONS] : PLATFORM_OPTIONS
    return options.filter((item) => !query || item.toLowerCase().includes(query))
  }, [platform, platformQuery])

  const selectPlatform = (value: string) => {
    setPlatform(value.trim())
    setPlatformOpen(false)
    setPlatformQuery('')
  }

  const handleCoverSelected = async (selection: FileSelection) => {
    const picked = await window.api.pickCover(selection.path)
    setCover(picked)
    setCoverPickerOpen(false)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('请填写游戏名')
      nameRef.current?.focus()
      return
    }
    onSubmit({ name, platform, cover, priority, note })
  }

  return (
    <>
      <div className="modal-mask" onMouseDown={onCancel}>
        <form
          className="modal modal-sm"
          onSubmit={handleSubmit}
          onMouseDown={(event) => event.stopPropagation()}
          noValidate
        >
          <header className="modal-head">
            <div>
              <h2>添加想玩的游戏</h2>
              <p>先记下名字，其他信息开始游玩时再补全</p>
            </div>
            <button type="button" className="icon-btn" onClick={onCancel} aria-label="关闭">
              ×
            </button>
          </header>

          <div className="modal-body">
            <aside className="cover-panel">
              <div className="cover-preview">
                {cover ? <img src={coverSrc(cover)} alt="封面预览" /> : <span>无封面</span>}
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setCoverFinderOpen(true)}>
                在线找图
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setCoverPickerOpen(true)}>
                选择图片
              </button>
              {cover ? (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCover('')}>
                  移除封面
                </button>
              ) : null}
            </aside>

            <div className="fields">
              <label className="field">
                <span className="field-label">
                  游戏名 <em>*</em>
                </span>
                <input
                  ref={nameRef}
                  className="input"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setError('')
                  }}
                  placeholder="例如：艾尔登法环"
                />
              </label>

              <div className="field">
                <span className="field-label">平台</span>
                <div className="select-shell" ref={platformRef}>
                  <button
                    type="button"
                    className={platformOpen ? 'select-trigger open' : 'select-trigger'}
                    onClick={() => {
                      setPlatformQuery('')
                      setPlatformOpen((open) => !open)
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={platformOpen}
                  >
                    <span className={platform ? '' : 'placeholder'}>{platform || '选择游戏平台'}</span>
                    <span className="select-arrow" aria-hidden="true">▾</span>
                  </button>
                  {platformOpen ? (
                    <div className="select-menu">
                      <input
                        className="input select-search"
                        value={platformQuery}
                        onChange={(event) => setPlatformQuery(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          const value = platformChoices[0] || platformQuery.trim()
                          if (value) selectPlatform(value)
                        }}
                        placeholder="搜索或输入自定义平台"
                        autoFocus
                      />
                      <div className="select-options" role="listbox" aria-label="游戏平台">
                        {platformChoices.map((item) => (
                          <button
                            key={item}
                            type="button"
                            className={platform === item ? 'select-option selected' : 'select-option'}
                            onClick={() => selectPlatform(item)}
                            role="option"
                            aria-selected={platform === item}
                          >
                            <span>{item}</span>
                            {platform === item ? <span className="option-check">✓</span> : null}
                          </button>
                        ))}
                        {platformChoices.length === 0 && !platformQuery.trim() ? (
                          <div className="select-empty">没有匹配的平台</div>
                        ) : null}
                        {platformQuery.trim() && !platformChoices.some((item) => item === platformQuery.trim()) ? (
                          <button
                            type="button"
                            className="select-option custom"
                            onClick={() => selectPlatform(platformQuery)}
                          >
                            使用“{platformQuery.trim()}”
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="field">
                <span className="field-label">优先级</span>
                <div className="segmented">
                  {GAME_PRIORITIES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={priority === item ? 'seg active' : 'seg'}
                      onClick={() => setPriority(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="field-label">想玩理由（可选）</span>
                <textarea
                  className="input textarea"
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="为什么想玩？例如：朋友推荐、打折入的"
                />
              </label>

              {error ? <div className="form-error">{error}</div> : null}
            </div>
          </div>

          <footer className="modal-foot">
            <div className="spacer" />
            <button type="button" className="btn" onClick={onCancel}>
              取消
            </button>
            <button type="submit" className="btn btn-primary">
              加入清单
            </button>
          </footer>
        </form>
      </div>

      {coverPickerOpen ? (
        <FileDialog
          title="选择游戏封面"
          kind="images"
          mode="open"
          confirmText="使用这张图片"
          onCancel={() => setCoverPickerOpen(false)}
          onConfirm={handleCoverSelected}
        />
      ) : null}

      {coverFinderOpen ? (
        <CoverFinder
          initialName={name}
          onCancel={() => setCoverFinderOpen(false)}
          onSelect={(picked) => {
            setCover(picked)
            setCoverFinderOpen(false)
          }}
        />
      ) : null}
    </>
  )
}
