import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Game } from '@shared/types'
import Sidebar from './components/Sidebar'
import GameForm from './components/GameForm'
import ConfirmDialog from './components/ConfirmDialog'
import LibraryView from './views/LibraryView'
import StatsView from './views/StatsView'
import SettingsView from './views/SettingsView'

export type ViewKey = 'library' | 'stats' | 'settings'

const VIEW_TITLES: Record<ViewKey, { title: string; subtitle: string }> = {
  library: { title: '记录库', subtitle: '按开始日期归档的游玩记录' },
  stats: { title: '年度看板', subtitle: '时长、评分与类型分布' },
  settings: { title: '设置', subtitle: '数据文件、备份与导入导出' }
}

export default function App() {
  const [games, setGames] = useState<Game[]>([])
  const [loaded, setLoaded] = useState(false)
  const [view, setView] = useState<ViewKey>('library')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Game | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Game | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    window.api.loadData().then((data) => {
      setGames(data.games)
      setLoaded(true)
    })
  }, [])

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast((current) => (current === message ? '' : current)), 2400)
  }, [])

  const commit = useCallback(
    async (next: Game[], message: string) => {
      setGames(next)
      await window.api.saveData({ version: 1, games: next })
      showToast(message)
    },
    [showToast]
  )

  const openCreate = useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])

  const openEdit = useCallback((game: Game) => {
    setEditing(game)
    setFormOpen(true)
  }, [])

  const closeForm = useCallback(() => {
    setFormOpen(false)
    setEditing(null)
  }, [])

  const handleSubmit = useCallback(
    async (game: Game) => {
      const exists = games.some((item) => item.id === game.id)
      const next = exists ? games.map((item) => (item.id === game.id ? game : item)) : [game, ...games]
      await commit(next, exists ? '记录已更新' : '记录已保存')
      closeForm()
    },
    [games, commit, closeForm]
  )

  const requestDelete = useCallback(
    (id: string) => {
      const target = games.find((item) => item.id === id)
      if (target) setPendingDelete(target)
    },
    [games]
  )

  const handleDelete = useCallback(async () => {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await commit(
        games.filter((item) => item.id !== pendingDelete.id),
        '记录已删除'
      )
      setPendingDelete(null)
      closeForm()
    } finally {
      setDeleting(false)
    }
  }, [games, pendingDelete, commit, closeForm])

  const handleImport = useCallback(
    async (imported: Game[]) => {
      setGames(imported)
      showToast(`已导入 ${imported.length} 条记录`)
    },
    [showToast]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (pendingDelete) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        openCreate()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openCreate, pendingDelete])

  const totalGames = games.length
  const totalHours = useMemo(() => games.reduce((sum, game) => sum + game.hours, 0), [games])
  const header = VIEW_TITLES[view]

  return (
    <div className="app">
      <Sidebar view={view} onChange={setView} totalGames={totalGames} totalHours={totalHours} />

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{header.title}</h1>
            <p>{header.subtitle}</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <span className="plus">+</span> 新增记录
          </button>
        </header>

        <div className="page">
          {!loaded ? (
            <div className="empty-state">正在读取数据…</div>
          ) : view === 'library' ? (
            <LibraryView games={games} onEdit={openEdit} onDelete={requestDelete} onCreate={openCreate} />
          ) : view === 'stats' ? (
            <StatsView games={games} />
          ) : (
            <SettingsView games={games} onImport={handleImport} onToast={showToast} />
          )}
        </div>
      </main>

      {formOpen ? (
        <GameForm
          initial={editing}
          onCancel={closeForm}
          onSubmit={handleSubmit}
          onDelete={editing ? () => requestDelete(editing.id) : undefined}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="删除游戏记录"
          description={`确定删除「${pendingDelete.name}」的整条记录吗？`}
          detail="此操作不可撤销。每日自动备份仍保留在数据目录的 backups 文件夹中。"
          confirmText="删除记录"
          danger
          busy={deleting}
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleDelete}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  )
}
