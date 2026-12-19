import { useEffect, useState } from 'react'
import type { FileSelection, Game } from '@shared/types'
import ConfirmDialog from '../components/ConfirmDialog'
import FileDialog from '../components/FileDialog'

interface SettingsViewProps {
  games: Game[]
  onImport: (games: Game[]) => Promise<void>
  onToast: (message: string) => void
}

function exportFileName(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `游戏记录-${now.getFullYear()}${month}${day}.json`
}

export default function SettingsView({ games, onImport, onToast }: SettingsViewProps) {
  const [dataDir, setDataDir] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [pendingImportPath, setPendingImportPath] = useState('')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    window.api.getDataDir().then(setDataDir)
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

  return (
    <>
      <div className="settings">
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
