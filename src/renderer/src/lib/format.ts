import type { Game } from '@shared/types'

/** 累计时长展示：去掉多余的小数 0，保留一位小数 */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0'
  const rounded = Math.round(hours * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

export function formatHoursUnit(hours: number): string {
  return `${formatHours(hours)} 小时`
}

/** 分钟数展示：不足 1 小时显示分钟，超过则显示小时 + 分钟 */
export function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 分钟'
  const total = Math.round(minutes)
  if (total < 60) return `${total} 分钟`
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`
}

/** 从 YYYY-MM-DD 中取出年份 */
export function yearOf(date: string): string {
  return date.slice(0, 4)
}

/** 从 YYYY-MM-DD 中取出年月，作为分组键 */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function formatMonthLabel(month: string): string {
  const [, m] = month.split('-')
  return `${Number(m)} 月`
}

export function formatDateLabel(date: string): string {
  if (!date) return ''
  const [y, m, d] = date.split('-')
  return `${y}.${m}.${d}`
}

export function formatDateRange(startDate: string, endDate: string): string {
  if (!startDate) return '未填日期'
  if (!endDate || endDate === startDate) return formatDateLabel(startDate)
  return `${formatDateLabel(startDate)} — ${formatDateLabel(endDate)}`
}

/** 封面对应的自定义协议地址 */
export function coverSrc(cover: string): string {
  const encoded = cover.split('/').map(encodeURIComponent).join('/')
  return `media://cover/${encoded}`
}

export function todayString(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function formatRating(rating: number): string {
  if (!rating) return '未评分'
  return Number.isInteger(rating) ? rating.toFixed(1) : String(Math.round(rating * 10) / 10)
}

export function sortGames(games: Game[]): Game[] {
  return [...games].sort((a, b) => {
    if (a.startDate === b.startDate) return b.updatedAt.localeCompare(a.updatedAt)
    return b.startDate.localeCompare(a.startDate)
  })
}
