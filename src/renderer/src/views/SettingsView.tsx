import { useEffect, useState } from 'react'
import type { FileSelection, Game, TrackerState } from '@shared/types'
import ConfirmDialog from '../components/ConfirmDialog'
import FileDialog from '../components/FileDialog'
import { formatMinutes } from '../lib/format'

interface SettingsViewProps {
  games: Game[]
  tracker: TrackerState
  onAutoTrackChange: (enabled: boolean) => void
  onImport: (games: Game[]) => Promise<void>
  onToast: (message: string) => void
}

function exportFileName(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `游戏记录-${now.getFullYear()}${month}${day}.json`
}

export default function SettingsView({ games, tracker, onAutoTrackChange, onImport, onToast }: SettingsViewProps) {
  const [dataDir, setDataDir] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [pendingImportPath, setPendingImportPath] = useState('')
  const [importing, setImporting] = useState(false)
  const [autoLaunch, setAutoLaunch] = useState(false)

  useEffect(() => {
    window.api.getDataDir().then(setDataDir)
    window.api.getAutoLaunch().then((state) => setAutoLaunch(state.enabled))
  }, [])

  const handleExport = async (selection: FileSelection) => {
    const filePath = await window.api.exportData(selection.directory, selection.name)
    setExportOpen(false)
    onToast(`已导出到 ${filePath}`)
  }

  const performImport = async (filePath: string) => {
    setImporting(true)
    try {
      const imported = await window.api.importData(filePath)
      await onImport(imported.games)
      setPendingImportPath('')
    } catch {
      onToast('导入失败：文件不是有效的备份 JSON，或文件无法读取')
    } finally {
      setImporting(false)
    }
  }

  const handleImportFile = (selection: FileSelection) => {
    setImportOpen(false)
    if (games.length > 0) setPendingImportPath(selection.path)
    else void performImport(selection.path)
  }

  const handleOpenDir = async () => {
    await window.api.openDataDir()
  }

  const activeNames = games.filter((game) => tracker.activeGameIds.includes(game.id)).map((game) => game.name)
  const todayRows = games
    .map((game) => ({ id: game.id, name: game.name, minutes: tracker.todayMinutes[game.id] ?? 0 }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)

  return (
    <>
      <div className="settings">
        <section className="panel">
          <div className="panel-head">
            <h3>自动计时</h3>
            <span>{tracker.enabled ? '运行中' : '已关闭'}</span>
          </div>
          <p className="settings-text">
            开启后程序每分钟扫描一次系统进程：只要游戏绑定的 exe 在运行（前台后台都算），就把 1 分钟记进该游戏当天的记录和累计时长。
            关闭主窗口会停止计时，想持续记录就让窗口保持后台运行。
          </p>
          <div className="settings-actions">
            <button
              type="button"
              className={tracker.enabled ? 'btn btn-primary' : 'btn'}
              onClick={() => onAutoTrackChange(!tracker.enabled)}
            >
              {tracker.enabled ? '关闭自动计时' : '开启自动计时'}
            </button>
          </div>
          {activeNames.length > 0 ? (
            tracker.enabled ? (
              <p className="settings-text today-active">正在游玩：{activeNames.join('、')}</p>
            ) : (
              <p className="settings-text today-warn">
                检测到「{activeNames.join('、')}」正在运行，但自动计时已关闭，当前不会记录时长。
              </p>
            )
          ) : null}
          {todayRows.length > 0 ? (
            <div className="today-list">
              {todayRows.map((row) => (
                <div className="today-row" key={row.id}>
                  <span>{row.name}</span>
                  <strong>{formatMinutes(row.minutes)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint">今天还没有自动计时记录。先到记录的「编辑」里绑定游戏的 exe 名称。</p>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>后台运行与开机自启</h3>
            <span>{autoLaunch ? '已开启' : '已关闭'}</span>
          </div>
          <p className="settings-text">
            点击窗口右上角的关闭按钮时，程序不会退出，而是缩到系统托盘继续在后台运行（自动计时不会中断）。从托盘图标的右键菜单可以显示主窗口或彻底退出。
          </p>
          <div className="settings-actions">
            <button
              type="button"
              className={autoLaunch ? 'btn btn-primary' : 'btn'}
              onClick={async () => {
                try {
                  const next = await window.api.setAutoLaunch(!autoLaunch)
                  setAutoLaunch(next.enabled)
                  onToast(next.enabled ? '开机自启已开启' : '开机自启已关闭')
                } catch {
                  onToast('切换开机自启失败')
                }
              }}
            >
              {autoLaunch ? '关闭开机自启' : '开启开机自启'}
            </button>
          </div>
          <p className="hint">
            开启后登录系统会自动静默启动到托盘（不弹出窗口）。便携版请把 exe 放在固定位置不要移动，否则自启项可能失效。
          </p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>数据文件</h3>
            <span>{games.length} 条记录</span>
          </div>
          <p className="settings-text">
            所有记录保存在下面目录的 <code>data.json</code> 中，封面图片位于 <code>covers/</code> 子目录，每日启动会自动在{' '}
            <code>backups/</code> 里留一份当天备份（保留最近 30 天）。
          </p>
          <div className="path-box">{dataDir || '读取中…'}</div>
          <div className="settings-actions">
            <button type="button" className="btn" onClick={handleOpenDir}>
              打开数据目录
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>备份与恢复</h3>
            <span>JSON 格式</span>
          </div>
          <p className="settings-text">
            导出的备份包含全部记录，可以直接用记事本查看或修改；导入会覆盖当前全部记录，覆盖前会自动留存一份当前数据。
          </p>
          <div className="settings-actions">
            <button type="button" className="btn btn-primary" onClick={() => setExportOpen(true)} disabled={importing}>
              导出备份
            </button>
            <button type="button" className="btn" onClick={() => setImportOpen(true)} disabled={importing}>
              从备份导入
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>快捷键</h3>
          </div>
          <ul className="shortcut-list">
            <li>
              <kbd>Ctrl</kbd> + <kbd>N</kbd> 新增记录
            </li>
            <li>
              <kbd>Esc</kbd> 关闭弹窗
            </li>
            <li>
              <kbd>Enter</kbd> 点击卡片可编辑记录
            </li>
          </ul>
        </section>
      </div>

      {exportOpen ? (
        <FileDialog
          title="导出游戏记录备份"
          kind="json"
          mode="save"
          initialFileName={exportFileName()}
          confirmText="导出到这里"
          onCancel={() => setExportOpen(false)}
          onConfirm={handleExport}
        />
      ) : null}

      {importOpen ? (
        <FileDialog
          title="从备份导入"
          kind="json"
          mode="open"
          confirmText="选择这个备份"
          onCancel={() => setImportOpen(false)}
          onConfirm={handleImportFile}
        />
      ) : null}

      {pendingImportPath ? (
        <ConfirmDialog
          title="覆盖当前记录"
          description={`导入会覆盖当前 ${games.length} 条记录，是否继续？`}
          detail={`${pendingImportPath}\n覆盖前会自动备份当前数据。`}
          confirmText="覆盖并导入"
          danger
          busy={importing}
          onCancel={() => setPendingImportPath('')}
          onConfirm={() => void performImport(pendingImportPath)}
        />
      ) : null}
    </>
  )
}
