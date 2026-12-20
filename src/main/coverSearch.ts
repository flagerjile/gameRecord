import { net } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import type { CoverCandidate } from '../shared/types'

const CACHE_RELATIVE = 'covers/_cache'
const COVERS_RELATIVE = 'covers'
/** 只取商店搜索结果的前几个游戏，避免一次请求过多图片 */
const MAX_GAMES = 4
const FETCH_TIMEOUT_MS = 8_000
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const DOWNLOAD_CONCURRENCY = 3
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
}

interface CoverSpec {
  key: string
  label: string
  fileName: string
  width: number
  height: number
}

/** Steam 商店常见的三种封面规格，竖版优先 */
const STEAM_SPECS: CoverSpec[] = [
  { key: 'library', label: '竖版封面', fileName: 'library_600x900.jpg', width: 600, height: 900 },
  { key: 'header', label: '商店页头', fileName: 'header.jpg', width: 460, height: 215 },
  { key: 'capsule', label: '商店胶囊', fileName: 'capsule_616x353.jpg', width: 616, height: 353 }
]

interface SteamStoreItem {
  id?: number
  name?: string
}

interface SteamStoreSearch {
  items?: SteamStoreItem[]
}

interface SteamAppDetailsEntry {
  success?: boolean
  data?: { name?: string }
}

type SteamAppDetails = Record<string, SteamAppDetailsEntry | undefined>

interface CandidateGame {
  appId: number
  gameName: string
}

function steamImageUrl(appId: number, fileName: string): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/${fileName}`
}

/** 带超时的请求；失败返回 null，交给调用方决定降级方式 */
async function fetchWithTimeout(url: string, accept?: string): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await net.fetch(url, {
      signal: controller.signal,
      headers: accept ? { Accept: accept } : undefined
    })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** 下载图片到缓存目录，已缓存则直接复用；返回相对数据目录的路径 */
async function downloadImage(url: string, dataDir: string): Promise<string | null> {
  const urlExtension = path.extname(new URL(url).pathname).toLowerCase()
  const extension = IMAGE_EXTENSIONS.has(urlExtension) ? urlExtension : '.jpg'
  const fileName = `${createHash('sha1').update(url).digest('hex')}${extension}`
  const relative = `${CACHE_RELATIVE}/${fileName}`
  const target = path.join(dataDir, relative)
  if (existsSync(target)) return relative

  const response = await fetchWithTimeout(url, 'image/*')
  if (!response?.ok) return null
  const mime = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!MIME_EXTENSIONS[mime]) return null
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null

  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, buffer)
  return relative
}

/** 固定并发数的任务池，结果保持输入顺序 */
async function runPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R | null>
): Promise<R[]> {
  const results: (R | null)[] = new Array(items.length).fill(null)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(items[index])
    }
  })
  await Promise.all(runners)
  return results.filter((item): item is R => item !== null)
}

/** 按游戏批量下载三种规格的封面，结果按游戏顺序排列 */
async function buildCandidates(games: CandidateGame[], dataDir: string): Promise<CoverCandidate[]> {
  const tasks = games.flatMap((game) => STEAM_SPECS.map((spec) => ({ game, spec })))
  return runPool(tasks, DOWNLOAD_CONCURRENCY, async ({ game, spec }) => {
    const preview = await downloadImage(steamImageUrl(game.appId, spec.fileName), dataDir)
    if (!preview) return null
    return {
      id: `${game.appId}-${spec.key}`,
      source: 'steam' as const,
      gameName: game.gameName,
      label: spec.label,
      preview,
      width: spec.width,
      height: spec.height
    }
  })
}

/** 用 Steam 商店搜索匹配游戏，再下载各规格封面作为候选 */
export async function searchSteamCovers(keyword: string, dataDir: string): Promise<CoverCandidate[]> {
  const term = keyword.trim()
  if (!term) return []

  const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&cc=cn&l=schinese`
  const response = await fetchWithTimeout(searchUrl)
  if (!response?.ok) throw new Error('Steam 搜索失败，请检查网络或代理设置')

  let payload: SteamStoreSearch
  try {
    payload = (await response.json()) as SteamStoreSearch
  } catch {
    throw new Error('Steam 返回的数据无法解析，请稍后重试')
  }

  const games = (payload.items ?? [])
    .filter((item) => typeof item?.id === 'number' && item.id > 0 && !!item.name?.trim())
    .slice(0, MAX_GAMES)
    .map((item) => ({ appId: item.id as number, gameName: (item.name as string).trim() }))
  if (games.length === 0) return []

  return buildCandidates(games, dataDir)
}

/** 直接用 Steam App ID 取封面，适合从商店链接里拿到数字 id 的情况 */
export async function searchSteamCoversByAppId(rawAppId: string, dataDir: string): Promise<CoverCandidate[]> {
  const appId = Number(rawAppId)
  if (!Number.isInteger(appId) || appId <= 0) throw new Error('请输入正确的 Steam App ID')

  const detailUrl = `https://store.steampowered.com/api/appdetails?appids=${appId}&filters=basic&cc=cn&l=schinese`
  const response = await fetchWithTimeout(detailUrl)
  if (!response?.ok) throw new Error('Steam 应用信息获取失败，请检查网络或代理设置')

  let payload: SteamAppDetails
  try {
    payload = (await response.json()) as SteamAppDetails
  } catch {
    throw new Error('Steam 返回的数据无法解析，请稍后重试')
  }

  const entry = payload[String(appId)]
  const gameName = entry?.data?.name?.trim()
  if (!entry?.success || !gameName) throw new Error('没有找到该 App ID 对应的游戏，请检查 ID 是否正确')

  return buildCandidates([{ appId, gameName }], dataDir)
}

/** 把选中的缓存图转存到 covers/，与手动上传的封面走同一套路径 */
export async function commitCoverPreview(dataDir: string, preview: unknown): Promise<string> {
  const relative = typeof preview === 'string' ? preview : ''
  if (!relative) throw new Error('请选择一张候选封面')

  const cacheRoot = path.resolve(dataDir, CACHE_RELATIVE)
  const source = path.resolve(dataDir, relative)
  if (source !== cacheRoot && !source.startsWith(cacheRoot + path.sep)) {
    throw new Error('封面缓存路径无效')
  }

  const stats = await fs.stat(source).catch(() => null)
  if (!stats?.isFile()) throw new Error('候选封面已失效，请重新搜索')
  const extension = path.extname(source).toLowerCase()
  if (!IMAGE_EXTENSIONS.has(extension)) throw new Error('不支持的图片格式')

  const fileName = `cover-${Date.now()}${extension}`
  await fs.mkdir(path.join(dataDir, COVERS_RELATIVE), { recursive: true })
  await fs.copyFile(source, path.join(dataDir, COVERS_RELATIVE, fileName))
  return `${COVERS_RELATIVE}/${fileName}`
}

/** 启动时清理过期的候选图缓存 */
export async function pruneCoverCache(dataDir: string): Promise<void> {
  const cacheDir = path.join(dataDir, CACHE_RELATIVE)
  let names: string[]
  try {
    names = await fs.readdir(cacheDir)
  } catch {
    return
  }
  const now = Date.now()
  await Promise.all(
    names.map(async (name) => {
      const target = path.join(cacheDir, name)
      try {
        const stats = await fs.stat(target)
        if (stats.isFile() && now - stats.mtimeMs > CACHE_MAX_AGE_MS) await fs.unlink(target)
      } catch {
        /* 单个文件清理失败不影响其余缓存 */
      }
    })
  )
}
