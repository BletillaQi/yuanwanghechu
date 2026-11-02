import { InputNumber, Tag } from 'antd'
import { UsersRound } from 'lucide-react'
import { useState } from 'react'

const groups = [
  { key: 'generation', label: '发电主体', interest: '提高投资回报', metric: '收益率', unit: '%', direction: 'higher' },
  { key: 'grid', label: '电网主体', interest: '保障运营收益', metric: '净利润', unit: '万元', direction: 'higher' },
  { key: 'user', label: '用户主体', interest: '降低用电成本', metric: '用电成本', unit: '元/kWh', direction: 'lower' },
  { key: 'storage', label: '储能主体', interest: '提高储能回报', metric: '收益率', unit: '%', direction: 'higher' },
] as const

type BenefitField = 'target' | 'baseline' | 'current'
type BenefitLevels = Record<BenefitField, number | null>
type BenefitValues = Record<string, BenefitLevels>
const storageKey = 'yuanwanghechu-stakeholder-benefits-v1'

function emptyValues(): BenefitValues {
  return Object.fromEntries(groups.map(({ key }) => [key, { target: null, baseline: null, current: null }]))
}

function storedValues(sceneId: string): BenefitValues {
  const values = emptyValues()
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    for (const group of groups) {
      const row = (scene as Record<string, unknown>)[group.key]
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      for (const field of ['target', 'baseline', 'current'] as const) {
        const value = (row as Record<string, unknown>)[field]
        if (typeof value === 'number' && Number.isFinite(value) && (group.key !== 'user' || value >= 0)) values[group.key][field] = value
      }
    }
  } catch { return values }
  return values
}

function saveValues(sceneId: string, values: BenefitValues) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: values }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function StakeholderBenefitsPanel({ sceneId }: { sceneId: string }) {
  const [values, setValues] = useState(() => storedValues(sceneId))
  const update = (group: string, field: BenefitField, value: number | null) => {
    const next = { ...values, [group]: { ...values[group], [field]: value } }
    setValues(next)
    saveValues(sceneId, next)
  }
  const complete = groups.filter(({ key }) => values[key].baseline !== null && values[key].current !== null).length

  return <section className="scene-panel stakeholder-benefits-panel">
    <div className="scene-panel-title"><div><UsersRound size={18} /><h3>主体利益诉求量化</h3></div><span>{complete} / {groups.length} 类已量化</span></div>
    <div className="stakeholder-benefits-scroll"><div className="stakeholder-benefits-table">
      <div className="stakeholder-benefits-head"><span>主体</span><span>利益诉求 / 指标</span><span>目标值</span><span>基线水平</span><span>当前水平</span><span>相对基线</span></div>
      {groups.map((group) => {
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
