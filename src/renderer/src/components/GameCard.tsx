import type { Game, GameStatus } from '@shared/types'
import { coverSrc, formatDateRange, formatHours, formatRating } from '../lib/format'

interface GameCardProps {
  game: Game
  onEdit: () => void
  onDelete: () => void
}

const STATUS_CLASS: Record<GameStatus, string> = {
  想玩: 'wish',
  在玩: 'playing',
  已通关: 'done',
  搁置: 'paused',
  弃坑: 'dropped'
}

const COVER_GRADIENTS = [
  'linear-gradient(160deg, #2b1d4f 0%, #16111f 100%)',
  'linear-gradient(160deg, #123544 0%, #0d1620 100%)',
  'linear-gradient(160deg, #3a2233 0%, #170f16 100%)',
  'linear-gradient(160deg, #23331f 0%, #101510 100%)',
  'linear-gradient(160deg, #3b2a18 0%, #17110b 100%)'
]

function gradientFor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997
  return COVER_GRADIENTS[hash % COVER_GRADIENTS.length]
}

export default function GameCard({ game, onEdit, onDelete }: GameCardProps) {
  const initial = game.name.trim().slice(0, 1) || '?'
  const meta = [game.platform, game.tags.slice(0, 2).join(' · ')].filter(Boolean).join(' · ')

  return (
    <article className="game-card" onClick={onEdit} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onEdit()}>
      <div className="game-cover">
        {game.cover ? (
          <img src={coverSrc(game.cover)} alt={game.name} loading="lazy" />
        ) : (
          <div className="cover-fallback" style={{ background: gradientFor(game.name) }}>
            <span>{initial}</span>
          </div>
        )}
        <span className={`status-pill ${STATUS_CLASS[game.status]}`}>{game.status}</span>
        <div className="card-actions">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onEdit()
            }}
          >
            编辑
          </button>
          <button
            type="button"
            className="danger"
            onClick={(event) => {
              event.stopPropagation()
              onDelete()
            }}
          >
            删除
          </button>
        </div>
      </div>

      <div className="game-body">
        <h3 className="game-name" title={game.name}>
          {game.name}
        </h3>
        <div className="game-meta">{meta || '未填平台与标签'}</div>
        <div className="game-figures">
          <span className={game.rating > 0 ? 'figure-rating' : 'figure-rating empty'}>
            {game.rating > 0 ? <span className="star">★</span> : null}
            {formatRating(game.rating)}
          </span>
          <span className="figure-hours">{formatHours(game.hours)} h</span>
        </div>
        <div className="game-date">{formatDateRange(game.startDate, game.endDate)}</div>
      </div>
    </article>
  )
}
