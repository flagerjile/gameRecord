import { app, BrowserWindow, ipcMain, Menu, nativeImage, net, protocol, shell, Tray } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type {
  AppData,
  AppSettings,
  DirectoryListing,
  FileKind,
  Game,
  PlayLogEntry,
  RunningProcess,
  TrackerState
} from '../shared/types'
import { commitCoverPreview, pruneCoverCache, searchSteamCovers, searchSteamCoversByAppId } from './coverSearch'

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'])

const DATA_FILE = 'data.json'
const COVERS_DIR = 'covers'
const BACKUP_DIR = 'backups'
const MAX_BACKUPS = 30
/** 自动计时扫描间隔：每分钟记一分钟 */
const TRACK_INTERVAL_MS = 60_000

let dataDir = ''
let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let trackerTimer: NodeJS.Timeout | null = null
let trackerScanning = false
let trackerState: TrackerState = { enabled: false, lastScan: '', activeGameIds: [], todayMinutes: {} }

/** 开机自启时附带的启动参数，识别后静默启动到托盘 */
const HIDDEN_ARG = '--hidden'
const launchedHidden = process.argv.includes(HIDDEN_ARG)

// 部分老显卡或驱动在 GPU 合成下会整窗黑屏，统一改为软件渲染，保证界面一定能画出来
app.disableHardwareAcceleration()

// 只允许一个实例：重复双击时直接唤起已运行的窗口，避免重新启动整个程序
if (!app.requestSingleInstanceLock()) {
  app.exit(0)
} else {
  app.on('second-instance', () => showMainWindow())
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

const emptyData = (): AppData => ({ version: 1, games: [], settings: { autoTrack: false, autoLaunch: false } })

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** 进程名统一成小写并补全 .exe，方便和 tasklist 结果比较 */
function normalizeProcessName(value: unknown): string {
  const raw = str(value).trim().toLowerCase()
  if (!raw) return ''
  return raw.endsWith('.exe') ? raw : `${raw}.exe`
}

function sanitizePlayLog(raw: unknown): PlayLogEntry[] {
  if (!Array.isArray(raw)) return []
  const byDate = new Map<string, number>()
  raw.forEach((item) => {
    const entry = (item ?? {}) as Partial<PlayLogEntry>
    const date = str(entry.date)
    const minutes = Math.max(0, Math.round(num(entry.minutes)))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || minutes <= 0) return
    byDate.set(date, (byDate.get(date) ?? 0) + minutes)
  })
  return Array.from(byDate.entries())
    .map(([date, minutes]) => ({ date, minutes }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

function sanitizeGame(raw: Partial<Game>): Game | null {
  const id = str(raw.id)
  const name = str(raw.name).trim()
  if (!id || !name) return null
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()) : []
  const processNames = Array.isArray(raw.processNames)
    ? Array.from(new Set(raw.processNames.map(normalizeProcessName).filter(Boolean)))
    : []
  return {
    id,
    name,
    platform: str(raw.platform),
    tags,
    status: (str(raw.status) || '已通关') as Game['status'],
    rating: Math.min(10, Math.max(0, num(raw.rating))),
    startDate: str(raw.startDate),
    endDate: str(raw.endDate),
    hours: Math.max(0, num(raw.hours)),
    cover: str(raw.cover),
    note: str(raw.note),
    processNames,
    priority: ['高', '中', '低'].includes(str(raw.priority)) ? (str(raw.priority) as Game['priority']) : '中',
    playLog: sanitizePlayLog(raw.playLog),
    createdAt: str(raw.createdAt, new Date().toISOString()),
    updatedAt: str(raw.updatedAt, new Date().toISOString())
  }
}

function normalize(raw: unknown): AppData {
  const source = raw as { games?: unknown; settings?: Partial<AppSettings> }
  const games = Array.isArray(source?.games) ? source.games : []
  const parsed = games
    .map((item) => sanitizeGame((item ?? {}) as Partial<Game>))
    .filter((item): item is Game => item !== null)
  return {
    version: 1,
    games: parsed,
    settings: {
      autoTrack: source?.settings?.autoTrack === true,
      autoLaunch: source?.settings?.autoLaunch === true
    }
  }
}

function dataPath(): string {
  return path.join(dataDir, DATA_FILE)
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(dataDir, { recursive: true })
  await fs.mkdir(path.join(dataDir, COVERS_DIR), { recursive: true })
  await fs.mkdir(path.join(dataDir, BACKUP_DIR), { recursive: true })
}

async function readData(): Promise<AppData> {
  await ensureDirs()
  try {
    const text = await fs.readFile(dataPath(), 'utf-8')
    return normalize(JSON.parse(text))
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return emptyData()
    // 文件损坏时先隔离，避免后续写入把现场覆盖掉
    try {
      await fs.rename(dataPath(), path.join(dataDir, `data.corrupted-${Date.now()}.json`))
    } catch {
      /* 隔离失败则不阻塞启动 */
    }
    return emptyData()
  }
}

async function writeData(raw: unknown): Promise<AppData> {
  await ensureDirs()
  const data = normalize(raw)
  const tmp = `${dataPath()}.tmp`
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8')
  // rename 在 Windows 上为原子替换，避免写入中断导致数据文件残缺
  await fs.rename(tmp, dataPath())
  return data
}

/** 本地日期键，YYYY-MM-DD */
function todayKey(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** 读取当前进程列表：用 PowerShell 取，强制 UTF-8 输出，并带上文件描述（通常是中文显示名） */
function scanRunningProcesses(): Promise<RunningProcess[]> {
  if (process.platform !== 'win32') return Promise.resolve([])
  const script =
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-Process | ForEach-Object { $_.ProcessName + "`t" + $_.Description }'
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          resolve([])
          return
        }
        // 同一个 exe 可能有多个实例，按进程名合并，描述取第一个非空值
        const table = new Map<string, string>()
        for (const line of stdout.split(/\r?\n/)) {
          const tab = line.indexOf('\t')
          const name = normalizeProcessName(tab >= 0 ? line.slice(0, tab) : line)
          if (!name) continue
          const description = tab >= 0 ? line.slice(tab + 1).trim() : ''
          const current = table.get(name)
          if (current === undefined || (!current && description)) table.set(name, description)
        }
        resolve(
          Array.from(table.entries())
            .map(([name, description]) => ({ name, description }))
            .sort((a, b) => a.name.localeCompare(b.name))
        )
      }
    )
  })
}

function todayMinutesOf(data: AppData): Record<string, number> {
  const today = todayKey()
  const map: Record<string, number> = {}
  for (const game of data.games) {
    const entry = game.playLog.find((item) => item.date === today)
    if (entry && entry.minutes > 0) map[game.id] = entry.minutes
  }
  return map
}

function activeGameIdsOf(data: AppData, running: string[]): string[] {
  return data.games
    .filter((game) => game.processNames.length > 0 && game.processNames.some((name) => running.includes(name)))
    .map((game) => game.id)
}

function publishTrackerState(data: AppData, running: string[], lastScan: string): void {
  trackerState = {
    enabled: data.settings.autoTrack,
    lastScan,
    activeGameIds: activeGameIdsOf(data, running),
    todayMinutes: todayMinutesOf(data)
  }
  mainWindow?.webContents.send('tracker:state', trackerState)
}

async function trackerTick(): Promise<void> {
  if (trackerScanning) return
  trackerScanning = true
  try {
    const running = (await scanRunningProcesses()).map((item) => item.name)
    const lastScan = new Date().toISOString()
    const data = await readData()
    // 开关关闭时也广播状态，界面仍能看到「正在游玩」，只是不累加时长
    if (!data.settings.autoTrack) {
      publishTrackerState(data, running, lastScan)
      return
    }
    const today = todayKey()
    let changed = false
    for (const game of data.games) {
      if (game.processNames.length === 0) continue
      if (!game.processNames.some((name) => running.includes(name))) continue
      const entry = game.playLog.find((item) => item.date === today)
      if (entry) entry.minutes += 1
      else game.playLog.push({ date: today, minutes: 1 })
      // 同步计入累计时长，卡片与统计口径保持一致
      game.hours += 1 / 60
      changed = true
    }
    if (changed) {
      await writeData(data)
      mainWindow?.webContents.send('tracker:dataChanged')
    }
    publishTrackerState(data, running, lastScan)
  } finally {
    trackerScanning = false
  }
}

function startTracker(): void {
  if (trackerTimer) return
  trackerTimer = setInterval(() => {
    void trackerTick()
  }, TRACK_INTERVAL_MS)
}

/** 渲染进程保存时会带上一份可能过期的快照，这里按日期取较大值，避免覆盖掉主进程刚记的时间 */
async function mergeWithDisk(payload: unknown): Promise<AppData> {
  const incoming = normalize(payload)
  const current = await readData()
  const byId = new Map(current.games.map((game) => [game.id, game]))
  for (const game of incoming.games) {
    const previous = byId.get(game.id)
    if (!previous) continue
    for (const entry of previous.playLog) {
      const mine = game.playLog.find((item) => item.date === entry.date)
      if (!mine) game.playLog.push({ ...entry })
      else mine.minutes = Math.max(mine.minutes, entry.minutes)
    }
  }
  // 自动计时与开机自启开关只由主进程维护，避免界面用旧快照覆盖
  incoming.settings = {
    ...incoming.settings,
    autoTrack: current.settings.autoTrack,
    autoLaunch: current.settings.autoLaunch
  }
  return incoming
}

async function dailyBackup(): Promise<void> {
  try {
    if (!existsSync(dataPath())) return
    const dir = path.join(dataDir, BACKUP_DIR)
    await fs.mkdir(dir, { recursive: true })
    const today = new Date()
    const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const target = path.join(dir, `data-${stamp}.json`)
    if (!existsSync(target)) {
      await fs.copyFile(dataPath(), target)
    }
    const files = (await fs.readdir(dir)).filter((f) => f.startsWith('data-')).sort()
    while (files.length > MAX_BACKUPS) {
      const oldest = files.shift()
      if (!oldest) break
      await fs.rm(path.join(dir, oldest), { force: true })
    }
  } catch {
    /* 备份失败不影响正常使用 */
  }
}

function fileLocation(label: string, getPath: () => string) {
  try {
    const location = getPath()
    return existsSync(location) ? { label, name: label, path: location } : null
  } catch {
    return null
  }
}

async function listDirectory(requestedPath: unknown, requestedKind: unknown): Promise<DirectoryListing> {
  const kind: FileKind = requestedKind === 'images' ? 'images' : 'json'
  const fallback = kind === 'images' ? app.getPath('pictures') : app.getPath('downloads')
  const target = path.resolve(str(requestedPath).trim() || fallback)
  const stats = await fs.stat(target)
  if (!stats.isDirectory()) throw new Error('所选位置不是文件夹')

  const entries = await fs.readdir(target, { withFileTypes: true })
  const directories = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => ({ name: entry.name, path: path.join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  const files = entries
    .filter((entry) => {
      if (!entry.isFile()) return false
      const extension = path.extname(entry.name).toLowerCase()
      return kind === 'images' ? IMAGE_EXTENSIONS.has(extension) : extension === '.json'
    })
    .map((entry) => ({ name: entry.name, path: path.join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))

  const shortcuts = [
    fileLocation('图片', () => app.getPath('pictures')),
    fileLocation('下载', () => app.getPath('downloads')),
    fileLocation('桌面', () => app.getPath('desktop')),
    fileLocation('文档', () => app.getPath('documents')),
    fileLocation('数据目录', () => dataDir)
  ].filter((item): item is NonNullable<typeof item> => item !== null)

  const drives = process.platform === 'win32'
    ? Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index))
        .map((letter) => `${letter}:\\`)
        .filter((drive) => existsSync(drive))
        .map((drive) => ({ name: drive, path: drive }))
    : [{ name: '/', path: '/' }]

  return {
    path: target,
    parent: path.dirname(target) === target ? null : path.dirname(target),
    shortcuts,
    drives,
    directories,
    files
  }
}

function validateFilePath(filePath: unknown, kind: FileKind): string {
  const target = path.resolve(str(filePath).trim())
  const extension = path.extname(target).toLowerCase()
  const valid = kind === 'images' ? IMAGE_EXTENSIONS.has(extension) : extension === '.json'
  if (!valid) throw new Error(kind === 'images' ? '请选择支持的图片文件' : '请选择 JSON 备份文件')
  return target
}

function registerMediaProtocol(): void {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url)
      const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '')
      const target = path.resolve(dataDir, relative)
      if (!target.startsWith(path.resolve(dataDir))) {
        return new Response('Forbidden', { status: 403 })
      }
      return await net.fetch(pathToFileURL(target).toString())
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  })
}

/** 记录启动与渲染异常，便于在复现不了的机器上定位黑屏原因 */
function logStartup(message: string): void {
  if (!dataDir) return
  const line = `[${new Date().toISOString()}] ${message}\n`
  void fs.appendFile(path.join(dataDir, 'startup.log'), line).catch(() => undefined)
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1040,
    minHeight: 660,
    show: false,
    frame: false,
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    title: '游戏记录',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    logStartup(`did-fail-load ${code} ${description} ${url}`)
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logStartup(`render-process-gone ${details.reason} exit=${details.exitCode}`)
  })
  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    logStartup(`preload-error ${preloadPath} ${error?.stack || error}`)
  })

  // 开机自启时静默启动，不弹主窗口
  mainWindow.on('ready-to-show', () => {
    if (!launchedHidden) mainWindow?.show()
  })
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximizeChanged', true))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:maximizeChanged', false))
  // 关闭按钮不退出程序，而是隐藏到系统托盘，让后台计时继续运行
  mainWindow.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    mainWindow?.hide()
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    mainWindow.loadURL(devUrl)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function resolveIconPath(): string {
  // 打包后 build/icon.png 会被打进 asar，开发时位于项目根目录
  return path.join(app.getAppPath(), 'build', 'icon.png')
}

function createTray(): void {
  if (tray) return
  const iconPath = resolveIconPath()
  if (!existsSync(iconPath)) {
    console.warn('[tray] icon not found:', iconPath)
    return
  }
  try {
    const icon = nativeImage.createFromPath(iconPath)
    tray = new Tray(icon)
    tray.setToolTip('游戏记录')
    const menu = Menu.buildFromTemplate([
      { label: '显示主窗口', click: showMainWindow },
      { type: 'separator' },
      { label: '退出游戏记录', click: () => app.quit() }
    ])
    tray.setContextMenu(menu)
    tray.on('click', showMainWindow)
  } catch (error) {
    console.warn('[tray] create failed:', error)
  }
}

/** 应用开机自启动，静默启动到托盘；关闭时清除注册表项 */
function applyAutoLaunch(enable: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: enable,
      args: enable ? [HIDDEN_ARG] : []
    })
  } catch (error) {
    console.warn('[autostart] failed:', error)
  }
}

function registerIpc(): void {
  ipcMain.handle('data:load', async () => readData())

  ipcMain.handle('data:save', async (_event, payload: unknown) => {
    const saved = await writeData(await mergeWithDisk(payload))
    trackerState = { ...trackerState, enabled: saved.settings.autoTrack, todayMinutes: todayMinutesOf(saved) }
    return saved
  })

  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle('window:toggleMaximize', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return false
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
    return window.isMaximized()
  })

  ipcMain.handle('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('window:isMaximized', (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })

  ipcMain.handle('fs:listDirectory', async (_event, directoryPath: unknown, kind: unknown) => {
    return listDirectory(directoryPath, kind)
  })

  ipcMain.handle('app:dataDir', () => dataDir)

  ipcMain.handle('app:openDataDir', async () => {
    await ensureDirs()
    await shell.openPath(dataDir)
    return true
  })

  ipcMain.handle('system:autoLaunch', async () => {
    const data = await readData()
    return {
      enabled: data.settings.autoLaunch,
      system: app.getLoginItemSettings().openAtLogin
    }
  })

  ipcMain.handle('system:setAutoLaunch', async (_event, value: unknown) => {
    const enable = Boolean(value)
    const data = await readData()
    data.settings = { ...data.settings, autoLaunch: enable }
    await writeData(data)
    applyAutoLaunch(enable)
    return {
      enabled: enable,
      system: app.getLoginItemSettings().openAtLogin
    }
  })

  ipcMain.handle('tracker:state', () => trackerState)

  ipcMain.handle('tracker:processes', async () => scanRunningProcesses())

  ipcMain.handle('tracker:setEnabled', async (_event, value: unknown) => {
    const enabled = Boolean(value)
    const data = await readData()
    data.settings = { ...data.settings, autoTrack: enabled }
    await writeData(data)
    // 无论开关状态都保留轮询，这样「正在游玩」始终准确；只有开启时才累加时长
    startTracker()
    // 立刻扫一次，切换后界面马上有反馈
    await trackerTick()
    return trackerState
  })

  ipcMain.handle('cover:pick', async (_event, sourcePath: unknown) => {
    const source = validateFilePath(sourcePath, 'images')
    const stats = await fs.stat(source)
    if (!stats.isFile()) throw new Error('请选择图片文件')
    const ext = path.extname(source).toLowerCase()
    const fileName = `cover-${Date.now()}${ext}`
    await ensureDirs()
    await fs.copyFile(source, path.join(dataDir, COVERS_DIR, fileName))
    return `${COVERS_DIR}/${fileName}`
  })

  ipcMain.handle('cover:search', async (_event, keyword: unknown) => {
    const term = str(keyword).trim()
    if (!term) throw new Error('请输入游戏名')
    return searchSteamCovers(term, dataDir)
  })

  ipcMain.handle('cover:searchByAppId', async (_event, appId: unknown) => {
    const raw = str(appId).trim()
    if (!raw) throw new Error('请输入 Steam App ID')
    return searchSteamCoversByAppId(raw, dataDir)
  })

  ipcMain.handle('cover:commitPreview', async (_event, preview: unknown) => {
    return commitCoverPreview(dataDir, preview)
  })

  ipcMain.handle('data:export', async (_event, payload: { directory?: unknown; fileName?: unknown }) => {
    const directory = path.resolve(str(payload?.directory).trim() || app.getPath('downloads'))
    const directoryStats = await fs.stat(directory)
    if (!directoryStats.isDirectory()) throw new Error('导出位置不是文件夹')
    const rawName = str(payload?.fileName).trim()
    if (!rawName || /[<>:"/\\|?*]/.test(rawName)) throw new Error('文件名包含无效字符')
    const fileName = rawName.toLowerCase().endsWith('.json') ? rawName : `${rawName}.json`
    const target = path.join(directory, fileName)
    const data = await readData()
    try {
      await fs.writeFile(target, JSON.stringify(data, null, 2), { encoding: 'utf-8', flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('同名文件已存在，请换一个文件名')
      throw error
    }
    return target
  })

  ipcMain.handle('data:import', async (_event, sourcePath: unknown) => {
    const filePath = validateFilePath(sourcePath, 'json')
    const stats = await fs.stat(filePath)
    if (!stats.isFile()) throw new Error('请选择备份文件')
    const text = await fs.readFile(filePath, 'utf-8')
    const parsed = normalize(JSON.parse(text))
    // 覆盖前先留一份现场，误导入可回退
    try {
      if (existsSync(dataPath())) {
        await fs.copyFile(dataPath(), path.join(dataDir, BACKUP_DIR, `data-before-import-${Date.now()}.json`))
      }
    } catch {
      /* 备份失败不阻塞导入 */
    }
    return writeData(parsed)
  })
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.gamerecord.app')
  // 固定目录，避免开发版和安装/便携版因 productName 不同而读取不同数据
  dataDir = path.join(app.getPath('appData'), 'game-record')
  logStartup(
    `start app=${app.getVersion()} electron=${process.versions.electron} os=${process.getSystemVersion()} render=software`
  )
  await ensureDirs()
  const initial = await readData()
  trackerState = {
    enabled: initial.settings.autoTrack,
    lastScan: '',
    activeGameIds: [],
    todayMinutes: todayMinutesOf(initial)
  }
  registerMediaProtocol()
  registerIpc()
  createWindow()
  createTray()
  applyAutoLaunch(initial.settings.autoLaunch)

  // 备份、缓存清理和首次进程扫描不阻塞窗口出现，启动更快
  void dailyBackup()
  void pruneCoverCache(dataDir)
  startTracker()
  setTimeout(() => void trackerTick(), 1500)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else showMainWindow()
  })
})

// 真正退出时放行 close 事件
app.on('before-quit', () => {
  quitting = true
})

// 窗口全部关闭后不再自动退出，程序继续在托盘后台运行
app.on('window-all-closed', () => {
  // 什么都不做：进程保留在系统托盘
})
