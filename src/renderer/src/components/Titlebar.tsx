import { useEffect, useState } from 'react'

export default function Titlebar() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    window.api.isWindowMaximized().then(setMaximized)
    return window.api.onWindowMaximizeChange(setMaximized)
  }, [])

  const toggleMaximize = async () => {
    setMaximized(await window.api.toggleMaximizeWindow())
  }

  return (
    <header className="window-titlebar" onDoubleClick={toggleMaximize}>
      <div className="window-title">
        <span className="window-title-mark">GR</span>
        <span>游戏记录</span>
      </div>
      <div className="window-controls" onDoubleClick={(event) => event.stopPropagation()}>
        <button type="button" className="window-control" onClick={() => window.api.minimizeWindow()} aria-label="最小化" title="最小化">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" /></svg>
        </button>
        <button type="button" className="window-control" onClick={toggleMaximize} aria-label={maximized ? '还原' : '最大化'} title={maximized ? '还原' : '最大化'}>
          {maximized ? (
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 3.5V2h6.5v6.5H8.5M2 3.5h6.5V10H2z" /></svg>
          ) : (
            <svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="0.5" /></svg>
          )}
        </button>
        <button type="button" className="window-control close" onClick={() => window.api.closeWindow()} aria-label="关闭" title="关闭">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 2.5 7 7m0-7-7 7" /></svg>
        </button>
      </div>
    </header>
  )
}
