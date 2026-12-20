export type GameStatus = '想玩' | '在玩' | '已通关' | '搁置' | '弃坑'

export const GAME_STATUSES: GameStatus[] = ['想玩', '在玩', '已通关', '搁置', '弃坑']

/** 想玩优先级，用于待游玩清单排序 */
export type GamePriority = '高' | '中' | '低'

export const GAME_PRIORITIES: GamePriority[] = ['高', '中', '低']

/** 优先级排序权重，数值越大越靠前 */
export const PRIORITY_WEIGHT: Record<GamePriority, number> = { 高: 3, 中: 2, 低: 1 }

export const PLATFORM_OPTIONS = [
  'PC',
  'Steam Deck',
  'ROG Ally',
  'PS5',
  'PS4',
  'Switch 2',
  'Switch',
  'Xbox Series X|S',
  'Xbox One',
  'iOS',
  'Android',
  '其他'
]

export const GAME_TAG_GROUPS = [
  {
    label: '游戏类型',
    tags: [
      '角色扮演',
      '动作',
      '动作冒险',
      '冒险',
      '射击',
      '策略',
      '模拟经营',
      '体育竞速',
      '音乐节奏',
      '格斗',
      '平台跳跃',
      '解谜',
      '卡牌构筑',
      '视觉小说',
      '生存',
      '恐怖',
      '派对'
    ]
  },
  {
    label: '玩法机制',
    tags: [
      '开放世界',
      '魂系',
      'Roguelike',
      '类银河恶魔城',
      '回合制',
      '即时战略',
      '4X',
      '塔防',
      '沙盒',
      '建造',
      '潜行',
      '刷宝',
      '战棋',
      '自走棋'
    ]
  },
  {
    label: '题材风格',
    tags: [
      '像素',
      '手绘',
      '二次元',
      '科幻',
      '奇幻',
      '武侠',
      '神话',
      '赛博朋克',
      '悬疑',
      '剧情向',
      '复古',
      '暗黑'
    ]
  },
  {
    label: '游玩方式',
    tags: ['单人', '合作', '多人联机', '本地同屏', '休闲', '高难度', '独立游戏', '国产', '长篇', '短篇']
  }
]

/** 按天聚合的自动计时记录 */
export interface PlayLogEntry {
  /** YYYY-MM-DD（本地日期） */
  date: string
  /** 当天进程在线累计的分钟数 */
  minutes: number
}

export interface AppSettings {
  /** 是否开启进程自动计时 */
  autoTrack: boolean
  /** 是否开机自启动（静默启动到系统托盘） */
  autoLaunch: boolean
}

/** 扫描到的运行中进程 */
export interface RunningProcess {
  /** 小写 exe 名，如 eldenring.exe */
  name: string
  /** 文件描述/显示名，如「艾尔登法环」，可能为空 */
  description: string
}

/** 在线找封面的图源 */
export type CoverSource = 'steam'

/** 在线搜索到的一张候选封面，preview 是缓存图的相对路径 */
export interface CoverCandidate {
  id: string
  source: CoverSource
  /** 图源里匹配到的游戏名，可能与用户填写的关键字不同 */
  gameName: string
  /** 图片规格，例如「竖版封面」 */
  label: string
  /** 相对数据目录的缓存图片路径 */
  preview: string
  width: number
  height: number
}

/** 主进程定时扫描后同步给界面的实时状态 */
export interface TrackerState {
  enabled: boolean
  /** 最近一次扫描时间，未扫描过为空字符串 */
  lastScan: string
  /** 当前正在运行的游戏 id */
  activeGameIds: string[]
  /** 今日各游戏的自动计时分钟数，key 为游戏 id */
  todayMinutes: Record<string, number>
}

export interface Game {
  id: string
  name: string
  platform: string
  tags: string[]
  status: GameStatus
  /** 0 - 10，步长 0.5 */
  rating: number
  /** YYYY-MM-DD，决定该游戏归属的年月 */
  startDate: string
  /** YYYY-MM-DD，可为空 */
  endDate: string
  /** 累计游玩时长（小时） */
  hours: number
  /** 相对数据目录的封面路径，可为空 */
  cover: string
  note: string
  /** 绑定的进程名，统一小写并带 .exe */
  processNames: string[]
  /** 想玩优先级，仅在待游玩清单中用于排序 */
  priority: GamePriority
  /** 自动计时明细，同一天只有一条 */
  playLog: PlayLogEntry[]
  createdAt: string
  updatedAt: string
}

export interface AppData {
  version: number
  games: Game[]
  settings: AppSettings
}

export type FileKind = 'images' | 'json'

export interface FileSystemItem {
  name: string
  path: string
}

export interface FileLocation extends FileSystemItem {
  label: string
}

export interface DirectoryListing {
  path: string
  parent: string | null
  shortcuts: FileLocation[]
  drives: FileSystemItem[]
  directories: FileSystemItem[]
  files: FileSystemItem[]
}

export interface FileSelection {
  path: string
  directory: string
  name: string
}
