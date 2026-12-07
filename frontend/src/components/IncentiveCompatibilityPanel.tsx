import { Button, Empty, InputNumber, Tag } from 'antd'
import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { storedPolicyValues } from '../policyParameters'
import { stakeholderGroups, storedStakeholderBenefits } from '../stakeholderBenefits'
import { useSceneDocument } from '../useSceneDocument'

import { actorReturns, type MarketRun } from '../marketRuns'

type ExpectedValues = Record<string, number | null>
type CheckResult = { signature: string; score: number; warnings: string[] }
const storageKey = 'yuanwanghechu-incentive-expected-v1'

function storedExpected(sceneId: string): ExpectedValues {
  const values: ExpectedValues = Object.fromEntries(stakeholderGroups.map(({ key }) => [key, null]))
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    for (const group of stakeholderGroups) {
      const value = (scene as Record<string, unknown>)[group.key]
      if (typeof value === 'number' && Number.isFinite(value) && (group.key !== 'user' || value >= 0)) values[group.key] = value
    }
  } catch { return values }
  return values
}

function saveExpected(sceneId: string, values: ExpectedValues) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: values }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function IncentiveCompatibilityPanel({ sceneId, revision, onCurrentChange, market }: { market?: MarketRun | null; sceneId: string; revision: number; onCurrentChange: (group: string, value: number | null) => void }) {
  const [view, setView] = useState('settlement')
  const [expected, setExpected] = useState(() => storedExpected(sceneId))
  const backend = useSceneDocument<ExpectedValues>(sceneId, 'incentive', (saved) => { setExpected(saved); saveExpected(sceneId, saved) })
  const [lastCheck, setLastCheck] = useState<CheckResult | null>(null)
  const [showMissing, setShowMissing] = useState(false)
  const current = storedStakeholderBenefits(sceneId)
  const missing = stakeholderGroups.flatMap(({ key, label }) => [
    ...(current[key].current === null ? [`${label}当前水平`] : []),
    ...(expected[key] === null ? [`${label}政策后预期水平`] : []),
  ])
  const signature = JSON.stringify({ revision, policy: storedPolicyValues(sceneId), current: stakeholderGroups.map(({ key }) => current[key].current), expected })
  const result = lastCheck?.signature === signature ? lastCheck : null

  const update = (key: string, value: number | null) => {
    const next = { ...expected, [key]: value }
    setExpected(next)
    saveExpected(sceneId, next)
    backend.save(next)
  }
  const check = () => {
    if (missing.length) {
      setShowMissing(true)
      return
    }
    setShowMissing(false)
    const warnings = stakeholderGroups.filter((group) => {
      const change = expected[group.key]! - current[group.key].current!
      return group.direction === 'higher' ? change < 0 : change > 0
    }).map(({ label }) => label)
    setLastCheck({ signature, score: Math.round((stakeholderGroups.length - warnings.length) / stakeholderGroups.length * 100), warnings })
  }

  if (market !== undefined && view === 'settlement') {
    const rows = market ? actorReturns(market) : []
    const losses = rows.filter(row => row.delta < -1e-6)
    return <section className="scene-panel incentive-check-panel">
      <div className="scene-panel-title"><div><ShieldCheck size={18}/><h3>激励相容性预校验</h3></div><Button onClick={() => setView('expected')}>手工预期校验</Button></div>
      {market ? <div className="incentive-check-result" role="status">
        <div><strong>{Math.round((rows.length - losses.length) / rows.length * 100)}%</strong><span>收益未恶化的主体占比</span></div>
        <div><strong>需要协调的主体</strong><span>{losses.map(row => row.name).join('、') || '本次未发现收益下降'}</span></div>
      </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="运行推演后自动比较政策前后收益"/>}
      <p>根据收益变化检查参与激励。个体理性与策略如实申报检验待接入。</p>
    </section>
  }
  return <section className="scene-panel incentive-check-panel">
    <div className="scene-panel-title"><div><ShieldCheck size={18} /><h3>激励相容性预校验</h3></div><Button type="primary" onClick={check}>预校验</Button></div>
    {market !== undefined && <Button onClick={() => setView('settlement')}>查看推演收益检查</Button>}
    {backend.error && <div role="alert">预期收益保存到后端失败。</div>}
    <div className="incentive-check-scroll"><div className="incentive-check-table">
      <div className="incentive-check-head"><span>主体</span><span>利益指标</span><span>当前水平</span><span>政策后预期水平</span><span>收益预判</span></div>
      {stakeholderGroups.map((group) => {
        const before = current[group.key].current
        const after = expected[group.key]
        const worse = result && before !== null && after !== null && (group.direction === 'higher' ? after < before : after > before)
        return <div className="incentive-check-row" key={group.key}>
          <strong>{group.label}</strong><span>{group.metric}</span>
          <InputNumber aria-label={`${group.label}预校验当前水平`} min={group.key === 'user' ? 0 : undefined} value={before} addonAfter={group.unit} onChange={(value) => onCurrentChange(group.key, value)} />
          <InputNumber aria-label={`${group.label}政策后预期水平`} min={group.key === 'user' ? 0 : undefined} value={after} addonAfter={group.unit} onChange={(value) => update(group.key, value)} />
          <span>{result ? <Tag color={worse ? 'error' : 'success'}>{worse ? '可能不配合' : '不恶化'}</Tag> : '--'}</span>
        </div>
      })}
    </div></div>
    {showMissing && missing.length > 0 && <div className="incentive-check-validation" role="alert">请补齐：{missing.join('、')}</div>}
    {result && <div className="incentive-check-result" role="status">
      <div><strong>{result.score}%</strong><span>收益未恶化的主体占比</span></div>
      <div><strong>可能不配合主体</strong><span>{result.warnings.length ? result.warnings.join('、') : '未发现收益恶化主体'}</span></div>
    </div>}
  </section>
}
