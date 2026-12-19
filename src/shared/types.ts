export type GameStatus = '想玩' | '在玩' | '已通关' | '搁置' | '弃坑'

export const GAME_STATUSES: GameStatus[] = ['想玩', '在玩', '已通关', '搁置', '弃坑']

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
  createdAt: string
  updatedAt: string
}

export interface AppData {
  version: number
  games: Game[]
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
