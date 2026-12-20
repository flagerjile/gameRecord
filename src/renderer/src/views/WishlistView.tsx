import { useMemo, useState } from 'react'
import { GAME_PRIORITIES, PRIORITY_WEIGHT } from '@shared/types'
import type { Game, GamePriority } from '@shared/types'
import { coverSrc, formatDateLabel } from '../lib/format'

interface WishlistViewProps {
  games: Game[]
  onAdd: () => void
  onStartPlay: (game: Game) => void
  onEdit: (game: Game) => void
  onDelete: (id: string) => void
}

const COVER_GRADIENTS = [
  'linear-gradient(160deg, #2b1d4f 0%, #16111f 100%)',
  'linear-gradient(160deg, #123544 0%, #0d1620 100%)',
  'linear-gradient(160deg, #3a2233 0%, #170f16 100%)',
  'linear-gradient(160deg, #23331f 0%, #101510 100%)',
  'linear-gradient(160deg, #3b2a18 0%, #17110b 100%)'
]

const PRIORITY_CLASS: Record<GamePriority, string> = { 高: 'high', 中: 'medium', 低: 'low' }

function gradientFor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997
  return COVER_GRADIENTS[hash % COVER_GRADIENTS.length]
}

export default function WishlistView({ games, onAdd, onStartPlay, onEdit, onDelete }: WishlistViewProps) {
  const [filterPriority, setFilterPriority] = useState<string>('all')

  const wishlist = useMemo(() => {
    const list = games.filter((game) => game.status === '想玩')
    if (filterPriority !== 'all') {
      return list.filter((game) => game.priority === filterPriority)
    }
    return [...list].sort((a, b) => {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]
      if (diff !== 0) return diff
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [games, filterPriority])

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: wishlist.length }
    for (const p of GAME_PRIORITIES) map[p] = 0
    for (const game of games.filter((g) => g.status === '想玩')) {
      map[game.priority] = (map[game.priority] ?? 0) + 1
    }
    return map
  }, [games, wishlist.length])

  if (games.filter((g) => g.status === '想玩').length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-mark">☆</div>
        <h2>待游玩清单还是空的</h2>
        <p>把想玩的游戏先记下来，准备好就一键开始游玩。</p>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          添加第一款想玩的游戏
        </button>
      </div>
    )
  }

  return (
    <div className="wishlist">
      <div className="wishlist-head">
        <div className="chip-row">
          <button
            type="button"
            className={filterPriority === 'all' ? 'chip active' : 'chip'}
            onClick={() => setFilterPriority('all')}
          >
            全部 <span className="chip-count">{counts.all}</span>
          </button>
          {GAME_PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              className={filterPriority === p ? 'chip active' : 'chip'}
              onClick={() => setFilterPriority(p)}
            >
              {p}优先 <span className="chip-count">{counts[p] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="list-summary">
          共 <strong>{wishlist.length}</strong> 款待玩游戏
        </div>
      </div>

      {wishlist.length === 0 ? (
        <div className="empty-state small">
          <p>这个优先级下还没有游戏，换个筛选条件试试。</p>
        </div>
      ) : (
        <div className="card-grid">
          {wishlist.map((game) => {
            const initial = game.name.trim().slice(0, 1) || '?'
            return (
              <article key={game.id} className="game-card wishlist-card">
                <div className="game-cover">
                  {game.cover ? (
                    <img src={coverSrc(game.cover)} alt={game.name} loading="lazy" />
                  ) : (
                    <div className="cover-fallback" style={{ background: gradientFor(game.name) }}>
                      <span>{initial}</span>
                    </div>
                  )}
                  <span className={`priority-pill priority-${PRIORITY_CLASS[game.priority]}`}>{game.priority}优先</span>
                </div>

                <div className="game-body">
                  <h3 className="game-name" title={game.name}>
                    {game.name}
                  </h3>
                  <div className="game-meta">
                    {[game.platform, game.tags.slice(0, 2).join(' · ')].filter(Boolean).join(' · ') || '未填平台与标签'}
                  </div>
                  {game.note ? <p className="wishlist-note">{game.note}</p> : null}
                  <div className="game-date">
                    <span>加入于 {formatDateLabel(game.startDate)}</span>
                  </div>
                  <div className="card-actions-row">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartPlay(game)}>
                      开始游玩
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => onEdit(game)}>
                      编辑
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost danger-text" onClick={() => onDelete(game.id)}>
                      删除
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
