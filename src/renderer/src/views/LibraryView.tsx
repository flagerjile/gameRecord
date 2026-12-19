import { useMemo, useState } from 'react'
import { GAME_STATUSES } from '@shared/types'
import type { Game, TrackerState } from '@shared/types'
import GameCard from '../components/GameCard'
import { formatHours, formatMonthLabel, monthOf, sortGames, yearOf } from '../lib/format'

interface LibraryViewProps {
  games: Game[]
  tracker: TrackerState
  onEdit: (game: Game) => void
  onDelete: (id: string) => void
  onCreate: () => void
}

export default function LibraryView({ games, tracker, onEdit, onDelete, onCreate }: LibraryViewProps) {
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('all')
  const [status, setStatus] = useState('all')

  const years = useMemo(() => {
    const set = new Set(games.map((game) => yearOf(game.startDate)).filter(Boolean))
    return Array.from(set).sort().reverse()
  }, [games])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return sortGames(games).filter((game) => {
      if (year !== 'all' && yearOf(game.startDate) !== year) return false
      if (status !== 'all' && game.status !== status) return false
      if (!keyword) return true
      return (
        game.name.toLowerCase().includes(keyword) ||
        game.platform.toLowerCase().includes(keyword) ||
        game.note.toLowerCase().includes(keyword) ||
        game.tags.some((tag) => tag.toLowerCase().includes(keyword))
      )
    })
  }, [games, query, year, status])

  const groups = useMemo(() => {
    const buckets = new Map<string, Game[]>()
    filtered.forEach((game) => {
      const key = monthOf(game.startDate) || '未知'
      const list = buckets.get(key)
      if (list) list.push(game)
      else buckets.set(key, [game])
    })
    return Array.from(buckets.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, list]) => ({
        key,
        year: key.slice(0, 4),
        games: list,
        hours: list.reduce((sum, game) => sum + game.hours, 0)
      }))
  }, [filtered])

  const totalHours = useMemo(() => filtered.reduce((sum, game) => sum + game.hours, 0), [filtered])

  const yearTotals = useMemo(() => {
    const map = new Map<string, { count: number; hours: number }>()
    filtered.forEach((game) => {
      const key = yearOf(game.startDate)
      const current = map.get(key) ?? { count: 0, hours: 0 }
      map.set(key, { count: current.count + 1, hours: current.hours + game.hours })
    })
    return map
  }, [filtered])

  if (games.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-mark">◈</div>
        <h2>还没有任何记录</h2>
        <p>点右上角「新增记录」，或按 Ctrl + N 开始记下第一款游戏。</p>
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          新增第一条记录
        </button>
      </div>
    )
  }

  return (
    <div className="library">
      <div className="filters">
        <div className="filter-search">
          <span className="search-icon">⌕</span>
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索游戏名、平台、标签、短评"
          />
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={year === 'all' ? 'chip active' : 'chip'}
            onClick={() => setYear('all')}
          >
            全部年份
          </button>
          {years.map((item) => (
            <button
              key={item}
              type="button"
              className={year === item ? 'chip active' : 'chip'}
              onClick={() => setYear(item)}
            >
              {item} 年
            </button>
          ))}
        </div>

        <div className="chip-row muted">
          <button
            type="button"
            className={status === 'all' ? 'chip active' : 'chip'}
            onClick={() => setStatus('all')}
          >
            全部状态
          </button>
          {GAME_STATUSES.map((item) => (
            <button
              key={item}
              type="button"
              className={status === item ? 'chip active' : 'chip'}
              onClick={() => setStatus(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="list-summary">
        共 <strong>{filtered.length}</strong> 款 · 合计 <strong>{formatHours(totalHours)}</strong> 小时
      </div>

      {groups.length === 0 ? (
        <div className="empty-state small">
          <p>没有符合条件的记录，换个筛选条件试试。</p>
        </div>
      ) : (
        groups.map((group, index) => {
          const previousYear = index > 0 ? groups[index - 1].year : ''
          const showYear = group.year !== previousYear
          const yearTotal = yearTotals.get(group.year) ?? { count: 0, hours: 0 }
          return (
            <section key={group.key} className="month-block">
              {showYear ? (
                <h2 className="year-head">
                  {group.year || '未填日期'}
                  <span>
                    {yearTotal.count} 款 · {formatHours(yearTotal.hours)} 小时
                  </span>
                </h2>
              ) : null}

              <div className="month-head">
                <h3>{group.key === '未知' ? '未填日期' : formatMonthLabel(group.key)}</h3>
                <span>
                  {group.games.length} 款 · {formatHours(group.hours)} 小时
                </span>
              </div>

              <div className="card-grid">
                {group.games.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    todayMinutes={tracker.todayMinutes[game.id] ?? 0}
                    playing={tracker.activeGameIds.includes(game.id)}
                    tracking={tracker.enabled}
                    onEdit={() => onEdit(game)}
                    onDelete={() => onDelete(game.id)}
                  />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
