import { Button, Empty, InputNumber, Tag } from 'antd'
import { UsersRound } from 'lucide-react'
import { useImperativeHandle, useState, type Ref } from 'react'
import { stakeholderGroups, stakeholderStorageKey, storedStakeholderBenefits, type BenefitValues } from '../stakeholderBenefits'
import { useSceneDocument } from '../useSceneDocument'

import { ActorReturns } from './MarketResults'
import { isStrategic, type MarketRun } from '../marketRuns'

type BenefitField = 'target' | 'baseline' | 'current'

function saveValues(sceneId: string, values: BenefitValues) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(stakeholderStorageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(stakeholderStorageKey, JSON.stringify({ ...saved, [sceneId]: values }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export type StakeholderBenefitsPanelHandle = { updateCurrent: (group: string, value: number | null) => void }

export function StakeholderBenefitsPanel({ sceneId, onChange, ref, market }: { market?: MarketRun | null; sceneId: string; onChange?: () => void; ref?: Ref<StakeholderBenefitsPanelHandle> }) {
  const [view, setView] = useState('settlement')
  const [values, setValues] = useState(() => storedStakeholderBenefits(sceneId))
  const backend = useSceneDocument<BenefitValues>(sceneId, 'stakeholders', (saved) => { setValues(saved); saveValues(sceneId, saved); onChange?.() })
  const update = (group: string, field: BenefitField, value: number | null) => {
    const next = { ...values, [group]: { ...values[group], [field]: value } }
    setValues(next)
    saveValues(sceneId, next)
    backend.save(next)
    onChange?.()
  }
  useImperativeHandle(ref, () => ({ updateCurrent: (group, value) => update(group, 'current', value) }))
  const complete = stakeholderGroups.filter(({ key }) => values[key].baseline !== null && values[key].current !== null).length

  if (market !== undefined && view === 'settlement') return <section className="scene-panel stakeholder-benefits-panel">
    <div className="scene-panel-title"><div><UsersRound size={18}/><h3>主体利益诉求量化</h3></div><Button onClick={() => setView('targets')}>经营目标与基线</Button></div>
    <p>{market && isStrategic(market) && market.after.evaluationYears ? market.after.evaluationYears+' 年评价期净收益' : market && !isStrategic(market) ? '日内净效用与利润' : '所配置评价期内的净收益'} · 元</p>
    {market ? <ActorReturns run={market}/> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="运行推演后自动填写主体收益"/>}
  </section>
  return <section className="scene-panel stakeholder-benefits-panel">
    <div className="scene-panel-title"><div><UsersRound size={18} /><h3>主体利益诉求量化</h3></div><span>{complete} / {stakeholderGroups.length} 类已量化</span></div>
    {market !== undefined && <Button onClick={() => setView('settlement')}>查看推演收益</Button>}
    {backend.error && <div role="alert">主体利益数据保存到后端失败。</div>}
    <div className="stakeholder-benefits-scroll"><div className="stakeholder-benefits-table">
      <div className="stakeholder-benefits-head"><span>主体</span><span>利益诉求 / 指标</span><span>目标值</span><span>基线水平</span><span>当前水平</span><span>相对基线</span></div>
      {stakeholderGroups.map((group) => {
        const row = values[group.key]
        const delta = row.baseline !== null && row.current !== null ? Number((row.current - row.baseline).toFixed(2)) : null
        const benefits = delta !== null && (group.direction === 'higher' ? delta > 0 : delta < 0)
        return <div className="stakeholder-benefits-row" key={group.key}>
          <strong>{group.label}</strong>
          <div className="stakeholder-interest"><span>{group.interest}</span><small>{group.metric}</small></div>
          {(['target', 'baseline', 'current'] as const).map((field) => <InputNumber key={field} aria-label={`${group.label}${field === 'target' ? '目标值' : field === 'baseline' ? '基线水平' : '当前水平'}`} min={group.key === 'user' ? 0 : undefined} value={row[field]} addonAfter={group.unit} onChange={(value) => update(group.key, field, value)} />)}
          <div className="stakeholder-benefit-change">{delta === null ? <span>--</span> : <><span>{delta > 0 ? '+' : ''}{delta} {group.unit}</span><Tag color={delta === 0 ? 'default' : benefits ? 'success' : 'error'}>{delta === 0 ? '持平' : benefits ? '受益' : '受损'}</Tag></>}</div>
        </div>
      })}
    </div></div>
  </section>
}
