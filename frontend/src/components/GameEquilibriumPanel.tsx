import { Button, InputNumber, Select } from 'antd'
import ReactECharts from 'echarts-for-react'
import { Network } from 'lucide-react'
import { useState } from 'react'
import { solvePureEquilibria, traceBestResponses, type ActorPayoff, type Equilibrium, type Trajectory } from '../gameEquilibrium'

type DraftPayoff = Record<keyof ActorPayoff, number | null>
type Draft = Record<string, DraftPayoff>
type Result = { signature: string; equilibria: Equilibrium[]; trajectory: Trajectory }
const storageKey = 'yuanwanghechu-game-payoffs-v1'
const fields = [
  { key: 'outside', label: '不参与收益' },
  { key: 'inside', label: '参与收益' },
  { key: 'synergy', label: '每位协同主体增益' },
] as const

function storedDraft(sceneId: string, actors: string[]): Draft {
  const draft: Draft = Object.fromEntries(actors.map((actor) => [actor, { outside: null, inside: null, synergy: null }]))
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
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

function saveDraft(sceneId: string, draft: Draft) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: draft }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function GameEquilibriumPanel({ sceneId, actors }: { sceneId: string; actors: string[] }) {
  const [draft, setDraft] = useState(() => storedDraft(sceneId, actors))
  const [lastRun, setLastRun] = useState<Result | null>(null)
  const [selected, setSelected] = useState(0)
  const signature = JSON.stringify(actors.map((actor) => draft[actor]))
  const result = lastRun?.signature === signature ? lastRun : null
  const missing = actors.flatMap((actor) => fields.filter((field) => draft[actor][field.key] === null).map((field) => `${actor}·${field.label}`))
  const [showMissing, setShowMissing] = useState(false)
  const update = (actor: string, field: keyof ActorPayoff, value: number | null) => {
    const next = { ...draft, [actor]: { ...draft[actor], [field]: value } }
    setDraft(next)
    saveDraft(sceneId, next)
  }
  const run = () => {
    if (missing.length) { setShowMissing(true); return }
    setShowMissing(false)
    setSelected(0)
    const payoffs = actors.map((actor) => draft[actor] as ActorPayoff)
    setLastRun({ signature, equilibria: solvePureEquilibria(payoffs), trajectory: traceBestResponses(payoffs) })
  }
  const equilibrium = result?.equilibria[selected]
  const trajectory = result?.trajectory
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

  return <section className="scene-panel game-equilibrium-panel">
    <div className="scene-panel-title"><div><Network size={18} /><h3>博弈均衡推演</h3></div><Button type="primary" onClick={run}>执行博弈推演</Button></div>
    <div className="game-payoff-caption">手工收益输入 · 简化离散策略 / 顺序最佳响应 · 相对效用分</div>
    <div className="game-payoff-scroll"><div className="game-payoff-table">
      <div className="game-payoff-head"><span>场景主体</span>{fields.map((field) => <span key={field.key}>{field.label}</span>)}</div>
      {actors.map((actor) => <div className="game-payoff-row" key={actor}><strong>{actor}</strong>{fields.map((field) =>
        <InputNumber key={field.key} aria-label={`${actor}${field.label}`} min={-100} max={100} step={1} value={draft[actor][field.key]} addonAfter="分" onChange={(value) => update(actor, field.key, value)} />
      )}</div>)}
    </div></div>
    {showMissing && missing.length > 0 && <div className="game-payoff-validation" role="alert">请补齐：{missing.join('、')}</div>}
    {result && <div className="game-equilibrium-result" role="status">
      <div className="game-result-heading"><strong>纯策略纳什均衡</strong><span>{result.equilibria.length} 组</span>{result.equilibria.length > 1 && <Select aria-label="选择均衡结果" value={selected} options={result.equilibria.map((_, index) => ({ value: index, label: `均衡 ${index + 1}` }))} onChange={setSelected} />}</div>
      {equilibrium ? <div className="game-equilibrium-actors">{actors.map((actor, index) => <div key={actor}><strong>{actor}</strong><span>{equilibrium.strategies[index] ? '参与' : '不参与'}</span><b>{Number(equilibrium.payoffs[index].toFixed(2))} 分</b></div>)}</div> : <p>未找到纯策略纳什均衡</p>}
      <div className="game-result-heading"><strong>最佳响应迭代</strong><span>{trajectory?.status} · {trajectory ? trajectory.rounds.length - 1 : 0} 轮</span></div>
      {chartOption && <div className="game-equilibrium-chart"><ReactECharts option={chartOption} style={{ height: '100%', width: '100%' }} /></div>}
    </div>}
  </section>
}
