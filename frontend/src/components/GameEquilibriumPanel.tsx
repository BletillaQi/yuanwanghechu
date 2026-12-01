import { Button, InputNumber, Segmented, Select, Tag } from 'antd'
import ReactECharts from 'echarts-for-react'
import { Network, ScanSearch } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import { useSceneDocument } from '../useSceneDocument'
import { participationGap, type ActorPayoff, type Equilibrium, type Trajectory } from '../gameEquilibrium'

type DraftPayoff = Record<keyof ActorPayoff, number | null>
type Draft = Record<string, DraftPayoff>
type Result = { signature: string; before: Equilibrium[]; after: Equilibrium[]; trajectory: Trajectory }
export type ConflictComparison = { actor: string; before: number; after: number; beforePayoff: number; afterPayoff: number }[]
export type GameTrace = {
  actors: string[]
  beforeInputs: ActorPayoff[]
  afterInputs: ActorPayoff[]
  before: Equilibrium | null
  after: Equilibrium | null
  trajectory: Trajectory
}
const storageKey = 'yuanwanghechu-game-payoffs-v1'
const baselineStorageKey = 'yuanwanghechu-game-baseline-payoffs-v1'
const fields = [
  { key: 'outside', label: '不参与收益' },
  { key: 'inside', label: '参与收益' },
  { key: 'synergy', label: '每位协同主体增益' },
] as const

function storedDraft(sceneId: string, actors: string[], key = storageKey): Draft {
  const draft: Draft = Object.fromEntries(actors.map((actor) => [actor, { outside: null, inside: null, synergy: null }]))
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return draft
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return draft
    for (const actor of actors) {
      const row = (scene as Record<string, unknown>)[actor]
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      for (const field of fields) {
        const value = (row as Record<string, unknown>)[field.key]
        if (typeof value === 'number' && Number.isFinite(value) && value >= -100 && value <= 100) draft[actor][field.key] = value
      }
    }
  } catch { return draft }
  return draft
}

function saveDraft(sceneId: string, draft: Draft, key = storageKey) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(key, JSON.stringify({ ...saved, [sceneId]: draft }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function GameEquilibriumPanel({ sceneId, actors, onComparisonChange, onTraceChange }: {
  sceneId: string; actors: string[]
  onComparisonChange?: (value: ConflictComparison | null) => void
  onTraceChange?: (value: GameTrace | null) => void
}) {
  const [draft, setDraft] = useState(() => storedDraft(sceneId, actors))
  const [baseline, setBaseline] = useState(() => storedDraft(sceneId, actors, baselineStorageKey))
  const backend = useSceneDocument<{ before: Draft; after: Draft }>(sceneId, 'game-inputs', (saved) => {
    setBaseline(saved.before); setDraft(saved.after)
    saveDraft(sceneId, saved.before, baselineStorageKey); saveDraft(sceneId, saved.after)
  })
  const [phase, setPhase] = useState<'before' | 'after'>('before')
  const [lastRun, setLastRun] = useState<Result | null>(null)
  const [selectedBefore, setSelectedBefore] = useState(0)
  const [selectedAfter, setSelectedAfter] = useState(0)
  const signature = JSON.stringify([actors.map((actor) => baseline[actor]), actors.map((actor) => draft[actor])])
  const result = lastRun?.signature === signature ? lastRun : null
  const missing = (['before', 'after'] as const).flatMap((period) => actors.flatMap((actor) => fields.filter((field) =>
    (period === 'before' ? baseline : draft)[actor][field.key] === null).map((field) => `${period === 'before' ? '政策前' : '政策后'}·${actor}·${field.label}`)))
  const [showMissing, setShowMissing] = useState(false)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState(false)
  const update = (actor: string, field: keyof ActorPayoff, value: number | null) => {
    const current = phase === 'before' ? baseline : draft
    const next = { ...current, [actor]: { ...current[actor], [field]: value } }
    if (phase === 'before') { setBaseline(next); saveDraft(sceneId, next, baselineStorageKey) }
    else { setDraft(next); saveDraft(sceneId, next) }
    backend.save({ before: phase === 'before' ? next : baseline, after: phase === 'after' ? next : draft })
    onComparisonChange?.(null)
    onTraceChange?.(null)
  }
  const publishComparison = (before: Equilibrium | undefined, after: Equilibrium | undefined, beforePayoffs: ActorPayoff[], payoffs: ActorPayoff[], trajectory: Trajectory) => {
    onComparisonChange?.(before && after ? actors.map((actor, index) => ({
      actor,
      before: participationGap(beforePayoffs, before.strategies, index),
      after: participationGap(payoffs, after.strategies, index),
      beforePayoff: before.payoffs[index],
      afterPayoff: after.payoffs[index],
    })) : null)
    onTraceChange?.({ actors, beforeInputs: beforePayoffs, afterInputs: payoffs, before: before ?? null, after: after ?? null, trajectory })
  }
  const run = async () => {
    if (missing.length) { setShowMissing(true); setPhase(missing[0].startsWith('政策前') ? 'before' : 'after'); onComparisonChange?.(null); onTraceChange?.(null); return }
    setShowMissing(false)
    setSelectedBefore(0)
    setSelectedAfter(0)
    const beforePayoffs = actors.map((actor) => baseline[actor] as ActorPayoff)
    const payoffs = actors.map((actor) => draft[actor] as ActorPayoff)
    setRunning(true)
    setRunError(false)
    try {
      const { before, after, trajectory } = await api.runGame(sceneId, actors, beforePayoffs, payoffs)
      setLastRun({ signature, before, after, trajectory })
      publishComparison(before[0], after[0], beforePayoffs, payoffs, trajectory)
    } catch { setRunError(true) }
    finally { setRunning(false) }
  }
  const equilibrium = result?.after[selectedAfter]
  const beforeEquilibrium = result?.before[selectedBefore]
  const trajectory = result?.trajectory
  const conflicts = beforeEquilibrium && equilibrium ? actors.map((actor, index) => ({
    actor,
    before: participationGap(actors.map((name) => baseline[name] as ActorPayoff), beforeEquilibrium.strategies, index),
    after: participationGap(actors.map((name) => draft[name] as ActorPayoff), equilibrium.strategies, index),
  })) : []
  const hotspots = conflicts.filter((item) => item.before > 0 || item.after > 0)
  const originalCount = hotspots.filter((item) => item.before > 0).length
  const resolvedCount = hotspots.filter((item) => item.before > 0 && item.after === 0).length
  const improvedCount = hotspots.filter((item) => item.before > item.after && item.after > 0).length
  const newCount = hotspots.filter((item) => item.before === 0 && item.after > 0).length
  const maxGap = Math.max(1, ...conflicts.flatMap(({ before, after }) => [before, after]))
  const bubbleOption = {
    animationDuration: 220,
    grid: { left: 125, right: 30, top: 24, bottom: 38 },
    tooltip: { formatter: (item: { data: { value: [number, number, number]; name: string } }) =>
      `${item.data.name}<br/>${item.data.value[0] === 0 ? '政策前' : '政策后'}：参与收益缺口 ${Number(item.data.value[2].toFixed(2))} 分` },
    xAxis: { type: 'category', data: ['政策前', '政策后'], axisTick: { alignWithLabel: true } },
    yAxis: { type: 'category', data: actors, axisLabel: { width: 105, overflow: 'truncate' } },
    series: [
      { type: 'scatter', data: conflicts.map((item, index) => ({ name: item.actor, value: [0, index, item.before] })), symbolSize: (value: number[]) => 10 + value[2] / maxGap * 34, itemStyle: { color: '#d97745' } },
      { type: 'scatter', data: conflicts.map((item, index) => ({ name: item.actor, value: [1, index, item.after] })), symbolSize: (value: number[]) => 10 + value[2] / maxGap * 34, itemStyle: { color: '#178777' } },
    ],
  }
  const chartOption = trajectory && {
    animationDuration: 220,
    grid: { left: 65, right: 25, top: 30, bottom: 50 },
    tooltip: { trigger: 'axis', formatter: (params: { axisValue: string; seriesName: string; value: number; marker: string }[]) =>
      `第 ${params[0]?.axisValue} 轮<br/>${params.map((item) => `${item.marker}${item.seriesName}：${item.value ? '参与' : '不参与'}`).join('<br/>')}` },
    legend: { bottom: 0, data: actors },
    xAxis: { type: 'category', name: '轮次', data: trajectory.rounds.map((_, index) => index) },
    yAxis: { type: 'value', min: 0, max: 1, interval: 1, axisLabel: { formatter: (value: number) => value ? '参与' : '不参与' } },
    series: actors.map((actor, index) => ({ name: actor, type: 'line', step: 'end', showSymbol: true, symbolSize: 7, data: trajectory.rounds.map((round) => Number(round[index])) })),
  }

  return <><section className="scene-panel game-equilibrium-panel">
    <div className="scene-panel-title"><div><Network size={18} /><h3>博弈均衡推演</h3></div><Button type="primary" loading={running} onClick={() => void run()}>执行博弈推演</Button></div>
    {runError && <div className="game-payoff-validation" role="alert">后端推演失败，请确认 Go 服务已启动后重试。</div>}
    {backend.error && <div className="game-payoff-validation" role="alert">博弈输入保存到后端失败。</div>}
    <div className="game-payoff-caption">分别录入政策前、政策后主体收益 · 简化离散策略 / 顺序最佳响应 · 相对效用分</div>
    <Segmented className="game-period-switch" value={phase} options={[{ label: '政策前', value: 'before' }, { label: '政策后', value: 'after' }]} onChange={(value) => setPhase(value as 'before' | 'after')} />
    <div className="game-payoff-scroll"><div className="game-payoff-table">
      <div className="game-payoff-head"><span>场景主体</span>{fields.map((field) => <span key={field.key}>{field.label}</span>)}</div>
      {actors.map((actor) => <div className="game-payoff-row" key={actor}><strong>{actor}</strong>{fields.map((field) =>
        <InputNumber key={field.key} aria-label={`${phase === 'before' ? '政策前' : '政策后'}${actor}${field.label}`} min={-100} max={100} step={1} disabled={running} value={(phase === 'before' ? baseline : draft)[actor][field.key]} addonAfter="分" onChange={(value) => update(actor, field.key, value)} />
      )}</div>)}
    </div></div>
    {showMissing && missing.length > 0 && <div className="game-payoff-validation" role="alert">请补齐：{missing.join('、')}</div>}
    {result && <div className="game-equilibrium-result" role="status">
      <div className="game-result-heading"><strong>政策后纯策略纳什均衡</strong><span>{result.after.length} 组</span>{result.after.length > 1 && <Select aria-label="选择政策后均衡结果" value={selectedAfter} options={result.after.map((_, index) => ({ value: index, label: `均衡 ${index + 1}` }))} onChange={(index) => { setSelectedAfter(index); publishComparison(beforeEquilibrium, result.after[index], actors.map((name) => baseline[name] as ActorPayoff), actors.map((name) => draft[name] as ActorPayoff), result.trajectory) }} />}</div>
      {equilibrium ? <div className="game-equilibrium-actors">{actors.map((actor, index) => <div key={actor}><strong>{actor}</strong><span>{equilibrium.strategies[index] ? '参与' : '不参与'}</span><b>{Number(equilibrium.payoffs[index].toFixed(2))} 分</b></div>)}</div> : <p>未找到纯策略纳什均衡</p>}
      <div className="game-result-heading"><strong>最佳响应迭代</strong><span>{trajectory?.status} · {trajectory ? trajectory.rounds.length - 1 : 0} 轮</span></div>
      {chartOption && <div className="game-equilibrium-chart"><ReactECharts option={chartOption} style={{ height: '100%', width: '100%' }} /></div>}
    </div>}
  </section>
  <section className="scene-panel conflict-resolution-panel">
    <div className="scene-panel-title"><div><ScanSearch size={18} /><h3>关键冲突点消解分析</h3></div>{result && <span>政策前后对比</span>}</div>
    {!result ? <div className="conflict-empty">完成政策前后收益录入并执行博弈推演后，显示冲突热点。</div> : !beforeEquilibrium || !equilibrium ?
      <div className="conflict-empty">{!beforeEquilibrium ? '政策前' : '政策后'}未找到纯策略均衡，无法比较冲突变化。</div> : <>
      <div className="conflict-summary">{hotspots.length === 0 ? '两种状态均未出现主体参与收益缺口。' :
        `原有 ${originalCount} 处参与收益冲突，${resolvedCount} 处消解，${improvedCount} 处缓解${newCount ? `，新增 ${newCount} 处` : ''}。`}</div>
      {(result.before.length > 1 || result.after.length > 1) && <div className="conflict-equilibrium-select">
        <label>政策前均衡 <Select value={selectedBefore} aria-label="选择政策前均衡结果" options={result.before.map((_, index) => ({ value: index, label: `均衡 ${index + 1}` }))} onChange={(index) => { setSelectedBefore(index); publishComparison(result.before[index], equilibrium, actors.map((name) => baseline[name] as ActorPayoff), actors.map((name) => draft[name] as ActorPayoff), result.trajectory) }} /></label>
        <span>政策后均衡与上方推演结果保持一致</span>
      </div>}
      <div className="conflict-chart"><ReactECharts option={bubbleOption} style={{ width: '100%', height: '100%' }} /></div>
      <div className="conflict-list">
        {hotspots.map((item) => {
          const status = item.before === 0 ? '新增冲突' : item.after === 0 ? '已消解' : item.after < item.before ? '有所缓解' : item.after > item.before ? '冲突加剧' : '未改善'
          return <div key={item.actor}><strong>{item.actor}参与收益分歧</strong><span>{Number(item.before.toFixed(2))} → {Number(item.after.toFixed(2))} 分</span><Tag color={status === '已消解' || status === '有所缓解' ? 'success' : status === '未改善' ? 'default' : 'error'}>{status}</Tag></div>
        })}
      </div>
      <div className="conflict-footnote">冲突强度为不参与收益与当前均衡下参与收益的正向差值，单位为相对效用分。</div>
    </>}
  </section></>
}
