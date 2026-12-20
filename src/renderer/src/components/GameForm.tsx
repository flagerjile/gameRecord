import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { GAME_PRIORITIES, GAME_STATUSES, GAME_TAG_GROUPS, PLATFORM_OPTIONS } from '@shared/types'
import type { FileSelection, Game, GamePriority, GameStatus, RunningProcess } from '@shared/types'
import { coverSrc, todayString } from '../lib/format'
import FileDialog from './FileDialog'
import CoverFinder from './CoverFinder'

interface GameFormProps {
  initial: Game | null
  onCancel: () => void
  onSubmit: (game: Game) => void
  onDelete?: () => void
}

function splitTags(value: string): string[] {
  return value
    .split(/[,，、;；\s]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

/** 与主进程保持一致：小写并补全 .exe */
function normalizeProcessName(value: string): string {
  const raw = value.trim().toLowerCase()
  if (!raw) return ''
  return raw.endsWith('.exe') ? raw : `${raw}.exe`
}

export default function GameForm({ initial, onCancel, onSubmit, onDelete }: GameFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [platform, setPlatform] = useState(initial?.platform ?? '')
  const [platformOpen, setPlatformOpen] = useState(false)
  const [platformQuery, setPlatformQuery] = useState('')
  const [status, setStatus] = useState<GameStatus>(initial?.status ?? '已通关')
  const [startDate, setStartDate] = useState(initial?.startDate || todayString())
  const [endDate, setEndDate] = useState(initial?.endDate ?? '')
  const [hours, setHours] = useState(initial ? String(Math.round(initial.hours * 100) / 100) : '')
  const [rating, setRating] = useState(initial?.rating ?? 0)
  const [tagsText, setTagsText] = useState(initial?.tags.join('，') ?? '')
  const [tagQuery, setTagQuery] = useState('')
  const [note, setNote] = useState(initial?.note ?? '')
  const [priority, setPriority] = useState<GamePriority>(initial?.priority ?? '中')
  const [cover, setCover] = useState(initial?.cover ?? '')
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  const [coverFinderOpen, setCoverFinderOpen] = useState(false)
  const [processNames, setProcessNames] = useState<string[]>(initial?.processNames ?? [])
  const [processInput, setProcessInput] = useState('')
  const [processPickerOpen, setProcessPickerOpen] = useState(false)
  const [processQuery, setProcessQuery] = useState('')
  const [runningProcesses, setRunningProcesses] = useState<RunningProcess[]>([])
  const [scanning, setScanning] = useState(false)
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

  const tags = useMemo(() => splitTags(tagsText), [tagsText])
  const filteredTagGroups = useMemo(() => {
    const query = tagQuery.trim().toLowerCase()
    return GAME_TAG_GROUPS.map((group) => ({
      ...group,
      tags: group.tags.filter((tag) => !query || tag.toLowerCase().includes(query))
    })).filter((group) => group.tags.length > 0)
  }, [tagQuery])
  const visibleProcesses = useMemo(() => {
    const query = processQuery.trim().toLowerCase()
    return runningProcesses.filter(
      (item) => !query || item.name.includes(query) || item.description.toLowerCase().includes(query)
    )
  }, [processQuery, runningProcesses])
  const platformChoices = useMemo(() => {
    const query = platformQuery.trim().toLowerCase()
    const options = platform && !PLATFORM_OPTIONS.includes(platform)
      ? [platform, ...PLATFORM_OPTIONS]
      : PLATFORM_OPTIONS
    return options.filter((item) => !query || item.toLowerCase().includes(query))
  }, [platform, platformQuery])

  const changeHours = (delta: number) => {
    const next = Math.max(0, Math.round(((Number(hours) || 0) + delta) * 2) / 2)
    setHours(String(next))
  }

  const selectPlatform = (value: string) => {
    setPlatform(value.trim())
    setPlatformOpen(false)
    setPlatformQuery('')
  }

  const toggleTag = (tag: string) => {
    const next = tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag]
    setTagsText(next.join('，'))
  }

  const addCustomTags = () => {
    const incoming = splitTags(tagQuery)
    if (incoming.length === 0) return
    setTagsText(Array.from(new Set([...tags, ...incoming])).join('，'))
    setTagQuery('')
  }

  const handleCoverSelected = async (selection: FileSelection) => {
    const picked = await window.api.pickCover(selection.path)
    setCover(picked)
    setCoverPickerOpen(false)
  }

  const addProcess = () => {
    const normalized = normalizeProcessName(processInput)
    if (!normalized) return
    setProcessNames((current) => (current.includes(normalized) ? current : [...current, normalized]))
    setProcessInput('')
  }

  const toggleProcess = (name: string) => {
    setProcessNames((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name]
    )
  }

  const scanProcesses = async () => {
    setProcessPickerOpen(true)
    setScanning(true)
    try {
      setRunningProcesses(await window.api.listRunningProcesses())
    } catch {
      setRunningProcesses([])
    } finally {
      setScanning(false)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('请填写游戏名')
      nameRef.current?.focus()
      return
    }
    if (!startDate) {
      setError('请填写开始日期')
      return
    }
    const now = new Date().toISOString()
    onSubmit({
      id: initial?.id ?? `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      platform: platform.trim(),
      tags,
      status,
      rating,
      startDate,
      endDate: endDate && endDate >= startDate ? endDate : '',
      hours: Math.max(0, Math.round((Number(hours) || 0) * 100) / 100),
      cover,
      note: note.trim(),
      processNames,
      priority,
      playLog: initial?.playLog ?? [],
      createdAt: initial?.createdAt ?? now,
      updatedAt: now
    })
  }

  return (
    <>
      <div className="modal-mask" onMouseDown={onCancel}>
      <form
        className="modal"
        onSubmit={handleSubmit}
        onMouseDown={(event) => event.stopPropagation()}
        noValidate
      >
        <header className="modal-head">
          <div>
            <h2>{initial ? '编辑记录' : '新增记录'}</h2>
            <p>开始日期决定这条记录归入哪个年份与月份</p>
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
            <p className="hint">图片会被复制到数据目录，删除原图不影响显示</p>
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

            <div className="field-row">
              <label className="field">
                <span className="field-label">
                  开始日期 <em>*</em>
                </span>
                <input
                  className="input"
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">结束日期</span>
                <input
                  className="input"
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
              </label>
            </div>

            <div className="field-row">
              <div className="field">
                <span className="field-label">累计时长</span>
                <div className="number-stepper">
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => changeHours(-0.5)}
                    disabled={(Number(hours) || 0) <= 0}
                    aria-label="减少半小时"
                  >
                    −
                  </button>
                  <div className="stepper-value">
                    <input
                      className="stepper-input"
                      type="number"
                      min={0}
                      step={0.5}
                      value={hours}
                      onChange={(event) => setHours(event.target.value)}
                      placeholder="0"
                      aria-label="累计游玩小时数"
                    />
                    <span>小时</span>
                  </div>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => changeHours(0.5)}
                    aria-label="增加半小时"
                  >
                    +
                  </button>
                </div>
              </div>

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
            </div>

            <div className="field">
              <span className="field-label">状态</span>
              <div className="segmented">
                {GAME_STATUSES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={status === item ? 'seg active' : 'seg'}
                    onClick={() => setStatus(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">
                优先级
                <span className="field-meta">用于待游玩清单排序</span>
              </span>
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

            <div className="field">
              <span className="field-label">
                评分
                <span className="rating-value">{rating > 0 ? rating.toFixed(1) : '未评分'}</span>
              </span>
              <div className="rating-row">
                <input
                  className="range"
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={rating}
                  onChange={(event) => setRating(Number(event.target.value))}
                  style={{ '--fill': `${rating * 10}%` } as CSSProperties}
                />
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRating(0)}>
                  清除
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">
                标签
                <span className="field-meta">已选 {tags.length} 个</span>
              </span>
              {tags.length > 0 ? (
                <div className="tag-list selected-tags">
                  {tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="tag selected-tag"
                      onClick={() => toggleTag(tag)}
                      title={`移除 ${tag}`}
                    >
                      {tag}<span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              <input
                className="input"
                value={tagQuery}
                onChange={(event) => setTagQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  addCustomTags()
                }}
                placeholder="搜索预设标签，回车添加自定义标签"
              />
              <div className="tag-library">
                {filteredTagGroups.map((group) => (
                  <div className="tag-group" key={group.label}>
                    <div className="tag-group-title">{group.label}</div>
                    <div className="tag-options">
                      {group.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={tags.includes(tag) ? 'tag-option active' : 'tag-option'}
                          onClick={() => toggleTag(tag)}
                          aria-pressed={tags.includes(tag)}
                        >
                          {tags.includes(tag) ? <span className="tag-check">✓</span> : null}
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {filteredTagGroups.length === 0 ? (
                  <div className="tag-empty">没有匹配的预设标签，按回车添加“{tagQuery.trim()}”</div>
                ) : null}
                {tagQuery.trim() ? (
                  <button type="button" className="tag-custom" onClick={addCustomTags}>
                    + 添加“{tagQuery.trim()}”
                  </button>
                ) : null}
              </div>
              <p className="hint">点击标签即可选择或取消；支持搜索预设和添加自己的标签</p>
            </div>

            <div className="field">
              <span className="field-label">
                自动计时
                <span className="field-meta">{processNames.length > 0 ? `已绑定 ${processNames.length} 个进程` : '未绑定'}</span>
              </span>
              {processNames.length > 0 ? (
                <div className="tag-list selected-tags">
                  {processNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className="tag selected-tag"
                      onClick={() => toggleProcess(name)}
                      title={`移除 ${name}`}
                    >
                      {name}<span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="process-add">
                <input
                  className="input"
                  value={processInput}
                  onChange={(event) => setProcessInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    addProcess()
                  }}
                  placeholder="输入 exe 名，例如 eldenring.exe"
                />
                <button type="button" className="btn btn-sm" onClick={addProcess} disabled={!processInput.trim()}>
                  添加
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void scanProcesses()} disabled={scanning}>
                  {scanning ? '扫描中…' : '扫描运行中程序'}
                </button>
              </div>
              {processPickerOpen ? (
                <div className="process-picker">
                  <input
                    className="input"
                    value={processQuery}
                    onChange={(event) => setProcessQuery(event.target.value)}
                    placeholder="搜索进程名或中文名"
                  />
                  <div className="process-list">
                    {visibleProcesses.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        className={processNames.includes(item.name) ? 'process-item active' : 'process-item'}
                        onClick={() => toggleProcess(item.name)}
                      >
                        <span className="process-name">{item.name}</span>
                        {item.description ? <span className="process-desc">{item.description}</span> : null}
                        {processNames.includes(item.name) ? <span className="tag-check">✓</span> : null}
                      </button>
                    ))}
                    {visibleProcesses.length === 0 ? (
                      <div className="process-empty">{scanning ? '正在读取进程列表…' : '没有匹配的进程'}</div>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <p className="hint">
                列表按 exe 去重，同一程序开多个窗口只显示一条；右侧灰色文字是文件描述，任务管理器里的中文名通常对应它。
                绑定后还需到「设置」页打开自动计时，才会开始累计时长。
              </p>
            </div>

            <label className="field">
              <span className="field-label">短评</span>
              <textarea
                className="input textarea"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="一句话记下感受，例如：后期难度陡增但值得"
              />
            </label>

            {error ? <div className="form-error">{error}</div> : null}
          </div>
        </div>

        <footer className="modal-foot">
          {onDelete ? (
            <button type="button" className="btn btn-ghost danger-text" onClick={onDelete}>
              删除记录
            </button>
          ) : null}
          <div className="spacer" />
          <button type="button" className="btn" onClick={onCancel}>
            取消
          </button>
          <button type="submit" className="btn btn-primary">
            保存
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
