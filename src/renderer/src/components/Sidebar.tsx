import type { ViewKey } from '../App'
import { formatHours } from '../lib/format'

interface SidebarProps {
  view: ViewKey
  onChange: (view: ViewKey) => void
  totalGames: number
  totalHours: number
}

const NAV_ITEMS: { key: ViewKey; label: string; icon: string; hint: string }[] = [
  { key: 'library', label: '记录库', icon: '▤', hint: '按年月浏览' },
  { key: 'wishlist', label: '待游玩清单', icon: '☆', hint: '想玩的游戏' },
  { key: 'stats', label: '年度看板', icon: '◈', hint: '统计与趋势' },
  { key: 'settings', label: '设置', icon: '⚙', hint: '数据与备份' }
]

export default function Sidebar({ view, onChange, totalGames, totalHours }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">GR</div>
        <div>
          <div className="brand-title">游戏记录</div>
          <div className="brand-sub">Game Record</div>
        </div>
      </div>

      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={view === item.key ? 'nav-item active' : 'nav-item'}
            onClick={() => onChange(item.key)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-text">
              <span className="nav-label">{item.label}</span>
              <span className="nav-hint">{item.hint}</span>
            </span>
          </button>
        ))}
      </nav>

      <div className="sidebar-foot">
        <div className="foot-row">
          <span>已记录</span>
          <strong>{totalGames}</strong>
        </div>
        <div className="foot-row">
          <span>累计时长</span>
          <strong>{formatHours(totalHours)} h</strong>
        </div>
        <div className="foot-tip">数据保存在本机，可随时导出备份</div>
      </div>
    </aside>
  )
}
