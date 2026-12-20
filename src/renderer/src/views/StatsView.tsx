import { useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import type { Game } from '@shared/types'
import EChart from '../components/EChart'
import { formatHours, yearOf } from '../lib/format'

interface StatsViewProps {
  games: Game[]
}

const PALETTE = ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa', '#a78bfa', '#fb923c']

const TOOLTIP_STYLE = {
  backgroundColor: '#161a23',
  borderColor: '#2b3140',
  borderWidth: 1,
  textStyle: { color: '#e8ecf4', fontSize: 12 }
}

const AXIS_LABEL = { color: '#8b93a7', fontSize: 11 }

export default function StatsView({ games }: StatsViewProps) {
  const years = useMemo(() => {
    const set = new Set(games.map((game) => yearOf(game.startDate)).filter(Boolean))
    return Array.from(set).sort().reverse()
  }, [games])

  const currentYear = String(new Date().getFullYear())
  const [selected, setSelected] = useState<string>(() => {
    if (years.includes(currentYear)) return currentYear
    return years[0] ?? 'all'
  })

  const scope = useMemo(
    () => (selected === 'all' ? games : games.filter((game) => yearOf(game.startDate) === selected)),
    [games, selected]
  )

  const summary = useMemo(() => {
    const totalHours = scope.reduce((sum, game) => sum + game.hours, 0)
    const scored = scope.filter((game) => game.rating > 0)
    const avgRating = scored.length ? scored.reduce((sum, game) => sum + game.rating, 0) / scored.length : 0
    const cleared = scope.filter((game) => game.status === '已通关').length
    return { totalHours, avgRating, cleared, count: scope.length, scoredCount: scored.length }
  }, [scope])

  const timelineOption = useMemo<EChartsOption>(() => {
    let labels: string[]
    let hours: number[]
    let counts: number[]

    if (selected === 'all') {
      const map = new Map<string, { hours: number; count: number }>()
      games.forEach((game) => {
        const key = yearOf(game.startDate) || '未知'
        const current = map.get(key) ?? { hours: 0, count: 0 }
        map.set(key, { hours: current.hours + game.hours, count: current.count + 1 })
      })
      const keys = Array.from(map.keys()).sort()
      labels = keys.map((key) => `${key} 年`)
      hours = keys.map((key) => Math.round((map.get(key)?.hours ?? 0) * 10) / 10)
      counts = keys.map((key) => map.get(key)?.count ?? 0)
    } else {
      labels = Array.from({ length: 12 }, (_, index) => `${index + 1} 月`)
      hours = Array.from({ length: 12 }, () => 0)
      counts = Array.from({ length: 12 }, () => 0)
      scope.forEach((game) => {
        const month = Number(game.startDate.slice(5, 7))
        if (month >= 1 && month <= 12) {
          hours[month - 1] += game.hours
          counts[month - 1] += 1
        }
      })
      hours = hours.map((value) => Math.round(value * 10) / 10)
    }

    return {
      backgroundColor: 'transparent',
      color: ['#7c5cff', '#22d3ee'],
      grid: { left: 46, right: 42, top: 40, bottom: 28 },
      tooltip: { trigger: 'axis', ...TOOLTIP_STYLE },
      legend: {
        data: ['时长', '款数'],
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        icon: 'roundRect',
        textStyle: { color: '#99a2b5', fontSize: 12 }
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#2b3140' } },
        axisLabel: AXIS_LABEL
      },
      yAxis: [
        {
          type: 'value',
          name: '小时',
          nameTextStyle: { color: '#6b7488', fontSize: 11 },
          axisLabel: AXIS_LABEL,
          splitLine: { lineStyle: { color: '#1c2130' } }
        },
        {
          type: 'value',
          name: '款',
          nameTextStyle: { color: '#6b7488', fontSize: 11 },
          axisLabel: AXIS_LABEL,
          splitLine: { show: false }
        }
      ],
      series: [
        {
          name: '时长',
          type: 'bar',
          data: hours,
          barMaxWidth: 26,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: '#9b7bff' },
                { offset: 1, color: '#4526c9' }
              ]
            }
          }
        },
        {
          name: '款数',
          type: 'line',
          yAxisIndex: 1,
          data: counts,
          smooth: true,
          symbolSize: 6,
          lineStyle: { width: 2, color: '#22d3ee' },
          itemStyle: { color: '#22d3ee' }
        }
      ]
    }
  }, [games, scope, selected])

  const tagOption = useMemo<EChartsOption>(() => {
    const counter = new Map<string, number>()
    scope.forEach((game) => {
      game.tags.forEach((tag) => counter.set(tag, (counter.get(tag) ?? 0) + 1))
    })
    const data = Array.from(counter.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }))

    return {
      backgroundColor: 'transparent',
      color: PALETTE,
      tooltip: { trigger: 'item', ...TOOLTIP_STYLE },
      series: [
        {
          type: 'pie',
          radius: ['50%', '74%'],
          center: ['50%', '52%'],
          itemStyle: { borderColor: '#0b0d12', borderWidth: 2, borderRadius: 6 },
          label: { color: '#99a2b5', fontSize: 11, formatter: '{b}  {d}%' },
          labelLine: { lineStyle: { color: '#2b3140' }, length: 8, length2: 8 },
          data
        }
      ]
    }
  }, [scope])

  const ratingOption = useMemo<EChartsOption>(() => {
    const labels = ['0-2', '2-4', '4-6', '6-8', '8-10']
    const buckets = [0, 0, 0, 0, 0]
    scope.forEach((game) => {
      if (game.rating <= 0) return
      const index = Math.min(4, Math.floor(game.rating / 2))
      buckets[index] += 1
    })

    return {
      backgroundColor: 'transparent',
      grid: { left: 40, right: 20, top: 24, bottom: 28 },
      tooltip: { trigger: 'axis', ...TOOLTIP_STYLE },
      xAxis: {
        type: 'category',
        data: labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#2b3140' } },
        axisLabel: AXIS_LABEL
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: AXIS_LABEL,
        splitLine: { lineStyle: { color: '#1c2130' } }
      },
      series: [
        {
          type: 'bar',
          data: buckets,
          barMaxWidth: 38,
          itemStyle: { borderRadius: [6, 6, 0, 0], color: '#7c5cff' }
        }
      ]
    }
  }, [scope])

  const topGames = useMemo(() => [...scope].sort((a, b) => b.hours - a.hours).slice(0, 5), [scope])
  const maxHours = topGames[0]?.hours ?? 0

  return (
    <div className="stats">
      <div className="chip-row">
        <button
          type="button"
          className={selected === 'all' ? 'chip active' : 'chip'}
          onClick={() => setSelected('all')}
        >
          全部
        </button>
        {years.map((year) => (
          <button
            key={year}
            type="button"
            className={selected === year ? 'chip active' : 'chip'}
            onClick={() => setSelected(year)}
          >
            {year} 年
          </button>
        ))}
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">游戏数量</span>
          <strong className="stat-value">
            {summary.count}
            <small>款</small>
          </strong>
          <span className="stat-hint">
            其中 {summary.cleared} 款已通关
            {summary.count > 0 ? ` · 通关率 ${Math.round((summary.cleared / summary.count) * 100)}%` : ''}
          </span>
        </div>
        <div className="stat-card accent">
          <span className="stat-label">累计时长</span>
          <strong className="stat-value">
            {formatHours(summary.totalHours)}
            <small>小时</small>
          </strong>
          <span className="stat-hint">
            {summary.count > 0 ? `平均每款 ${formatHours(summary.totalHours / summary.count)} 小时` : '暂无数据'}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">平均评分</span>
          <strong className="stat-value">
            {summary.avgRating ? summary.avgRating.toFixed(1) : '—'}
            <small>/ 10</small>
          </strong>
          <span className="stat-hint">{summary.scoredCount} 款已评分</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">平均单款时长</span>
          <strong className="stat-value">
            {summary.count ? formatHours(summary.totalHours / summary.count) : '—'}
            <small>小时</small>
          </strong>
          <span className="stat-hint">按开始日期归入{selected === 'all' ? '全部年份' : `${selected} 年`}</span>
        </div>
      </div>

      <div className="panel-grid">
        <section className="panel wide">
          <div className="panel-head">
            <h3>{selected === 'all' ? '年度时长分布' : `${selected} 年月度分布`}</h3>
            <span>柱状为时长，折线为款数</span>
          </div>
          <EChart option={timelineOption} height={280} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>标签占比</h3>
            <span>Top 8</span>
          </div>
          {scope.some((game) => game.tags.length > 0) ? (
            <EChart option={tagOption} height={260} />
          ) : (
            <div className="panel-empty">还没有填写标签</div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>评分分布</h3>
            <span>不含未评分</span>
          </div>
          {summary.scoredCount > 0 ? (
            <EChart option={ratingOption} height={260} />
          ) : (
            <div className="panel-empty">还没有打分</div>
          )}
        </section>

        <section className="panel wide">
          <div className="panel-head">
            <h3>时长 Top 5</h3>
            <span>{selected === 'all' ? '全部年份' : `${selected} 年`}</span>
          </div>
          {topGames.length === 0 ? (
            <div className="panel-empty">暂无数据</div>
          ) : (
            <ul className="rank-list">
              {topGames.map((game, index) => (
                <li key={game.id}>
                  <span className="rank-index">{index + 1}</span>
                  <span className="rank-name">{game.name}</span>
                  <div className="rank-bar">
                    <div
                      className="rank-bar-fill"
                      style={{ width: `${maxHours > 0 ? (game.hours / maxHours) * 100 : 0}%` }}
                    />
                  </div>
                  <span className="rank-hours">{formatHours(game.hours)} h</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
