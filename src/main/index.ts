import { app, BrowserWindow, ipcMain, net, protocol, shell } from 'electron'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { AppData, DirectoryListing, FileKind, Game } from '../shared/types'

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'])

const DATA_FILE = 'data.json'
const COVERS_DIR = 'covers'
const BACKUP_DIR = 'backups'
const MAX_BACKUPS = 30

let dataDir = ''
let mainWindow: BrowserWindow | null = null

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

const emptyData = (): AppData => ({ version: 1, games: [] })

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function sanitizeGame(raw: Partial<Game>): Game | null {
  const id = str(raw.id)
  const name = str(raw.name).trim()
  if (!id || !name) return null
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()) : []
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
    createdAt: str(raw.createdAt, new Date().toISOString()),
    updatedAt: str(raw.updatedAt, new Date().toISOString())
  }
}

function normalize(raw: unknown): AppData {
  const source = raw as { games?: unknown }
  const games = Array.isArray(source?.games) ? source.games : []
  const parsed = games
    .map((item) => sanitizeGame((item ?? {}) as Partial<Game>))
    .filter((item): item is Game => item !== null)
  return { version: 1, games: parsed }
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

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximizeChanged', true))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:maximizeChanged', false))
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

function registerIpc(): void {
  ipcMain.handle('data:load', async () => readData())

  ipcMain.handle('data:save', async (_event, payload: unknown) => {
    const saved = await writeData(payload)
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
  await ensureDirs()
  await dailyBackup()
  registerMediaProtocol()
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
