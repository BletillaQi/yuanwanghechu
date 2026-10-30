import { Button, Empty, InputNumber, message, Select } from 'antd'
import { Plus, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { policyCategories, policyTemplates, type PolicyValues } from '../policyParameters'

const metrics = [
  { value: '综合效能', unit: '分', max: 100, direction: 'max' },
  { value: '区域碳排放量', unit: '吨', max: undefined, direction: 'min' },
  { value: '新能源消纳率', unit: '%', max: 100, direction: 'max' },
  { value: '供电可靠率', unit: '%', max: 100, direction: 'max' },
] as const

type Metric = typeof metrics[number]['value']
type Direction = 'max' | 'min'
type Operator = '≤' | '≥'
type Objective = { metric: Metric; direction: Direction }
type Constraint = { metric: Metric; operator: Operator; value: number | null }
type Draft = { objectives: Objective[]; constraints: Constraint[] }

const storageKey = 'yuanwanghechu-policy-optimization-v2'
const defaultDraft = (): Draft => ({
  objectives: [{ metric: '综合效能', direction: 'max' }],
  constraints: [{ metric: '区域碳排放量', operator: '≤', value: null }],
})
const metricInfo = (metric: Metric) => metrics.find((item) => item.value === metric)!
const isMetric = (value: unknown): value is Metric => metrics.some((item) => item.value === value)

function storedDraft(sceneId: string): Draft {
  const fallback = defaultDraft()
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const scene = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>)[sceneId] : null
    if (scene && typeof scene === 'object' && !Array.isArray(scene)) {
      const saved = scene as Record<string, unknown>
      const objectives = Array.isArray(saved.objectives) ? saved.objectives.filter((item): item is Objective =>
        item && isMetric(item.metric) && (item.direction === 'max' || item.direction === 'min')) : fallback.objectives
      const constraints = Array.isArray(saved.constraints) ? saved.constraints.filter((item): item is Constraint => {
        if (!item || !isMetric(item.metric) || (item.operator !== '≤' && item.operator !== '≥')) return false
        const max = metricInfo(item.metric).max
        return item.value === null || (typeof item.value === 'number' && Number.isFinite(item.value) && item.value >= 0 && (max === undefined || item.value <= max))
      }) : fallback.constraints
      return { objectives: objectives.length ? objectives : fallback.objectives, constraints }
    }

    const old: unknown = JSON.parse(localStorage.getItem('yuanwanghechu-policy-constraints-v1') ?? '{}')
    const legacy = old && typeof old === 'object' && !Array.isArray(old) ? (old as Record<string, unknown>)[sceneId] : null
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      const values = legacy as Record<string, unknown>
      if (typeof values.carbonEmissionCap === 'number' && Number.isFinite(values.carbonEmissionCap) && values.carbonEmissionCap >= 0) fallback.constraints[0].value = values.carbonEmissionCap
      if (typeof values.minimumConsumptionRate === 'number' && Number.isFinite(values.minimumConsumptionRate) && values.minimumConsumptionRate >= 0 && values.minimumConsumptionRate <= 100) {
        fallback.constraints.push({ metric: '新能源消纳率', operator: '≥', value: values.minimumConsumptionRate })
      }
    }
  } catch { return fallback }
  return fallback
}

function saveDraft(sceneId: string, draft: Draft) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: draft }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function PolicyOptimizationPanel({ sceneId, onApply }: { sceneId: string; onApply: (values: PolicyValues) => void }) {
  const [draft, setDraft] = useState(() => storedDraft(sceneId))
  const [generatedTemplate, setGeneratedTemplate] = useState<string | null>(null)
  const update = (next: Draft) => { setDraft(next); setGeneratedTemplate(null); saveDraft(sceneId, next) }
  const updateObjective = (index: number, patch: Partial<Objective>) => update({ ...draft, objectives: draft.objectives.map((item, at) => at === index ? { ...item, ...patch } : item) })
  const updateConstraint = (index: number, patch: Partial<Constraint>) => update({ ...draft, constraints: draft.constraints.map((item, at) => at === index ? { ...item, ...patch } : item) })
  const nextMetric = metrics.find((item) => !draft.objectives.some((objective) => objective.metric === item.value))
  const hasCarbonTarget = draft.objectives.some((item) => item.metric === '区域碳排放量' && item.direction === 'min') ||
    draft.constraints.some((item) => item.metric === '区域碳排放量' && item.value !== null)
  const hasConsumptionTarget = draft.objectives.some((item) => item.metric === '新能源消纳率' && item.direction === 'max') ||
    draft.constraints.some((item) => item.metric === '新能源消纳率' && item.value !== null)
  const suggestedTemplate = hasCarbonTarget ? '低碳优先' : hasConsumptionTarget ? '消纳优先' : '稳健协同'
  const generatedValues = generatedTemplate ? policyTemplates[generatedTemplate] : null
  const generate = () => {
    if (draft.constraints.some((item) => item.value === null)) {
      message.warning('请填写约束数值或删除空条件')
      return
    }
    setGeneratedTemplate(suggestedTemplate)
  }

  return <section className="scene-panel policy-optimization-panel">
    <div className="scene-panel-title"><div><Target size={18} /><h3>多目标政策优化推荐</h3></div></div>
    <div className="policy-optimization-heading"><strong>优化目标</strong><Button type="text" size="small" icon={<Plus size={15} />} disabled={!nextMetric} aria-label="添加优化目标" title="添加优化目标" onClick={() => {
      if (nextMetric) update({ ...draft, objectives: [...draft.objectives, { metric: nextMetric.value, direction: nextMetric.direction }] })
    }} /></div>
    <div className="policy-optimization-rows">
      {draft.objectives.map((objective, index) => <div className="policy-optimization-row objective" key={index}>
        <Select aria-label={`优化目标 ${index + 1} 指标`} value={objective.metric} options={metrics.map((item) => ({ value: item.value, disabled: draft.objectives.some((other, at) => at !== index && other.metric === item.value) }))} onChange={(metric: Metric) => updateObjective(index, { metric, direction: metricInfo(metric).direction })} />
        <Select aria-label={`优化目标 ${index + 1} 方向`} value={objective.direction} options={[{ value: 'max', label: '最大化' }, { value: 'min', label: '最小化' }]} onChange={(direction: Direction) => updateObjective(index, { direction })} />
        <Button type="text" icon={<Trash2 size={15} />} disabled={draft.objectives.length === 1} aria-label={`删除优化目标 ${index + 1}`} title="删除优化目标" onClick={() => update({ ...draft, objectives: draft.objectives.filter((_, at) => at !== index) })} />
      </div>)}
    </div>
    <div className="policy-optimization-heading"><strong>约束条件</strong><Button type="text" size="small" icon={<Plus size={15} />} aria-label="添加约束条件" title="添加约束条件" onClick={() => update({ ...draft, constraints: [...draft.constraints, { metric: '区域碳排放量', operator: '≤', value: null }] })} /></div>
    <div className="policy-optimization-rows">
      {draft.constraints.map((constraint, index) => <div className="policy-optimization-row constraint" key={index}>
        <Select aria-label={`约束条件 ${index + 1} 指标`} value={constraint.metric} options={metrics.map((item) => ({ value: item.value }))} onChange={(metric: Metric) => updateConstraint(index, { metric, operator: metricInfo(metric).direction === 'min' ? '≤' : '≥', value: null })} />
        <Select aria-label={`约束条件 ${index + 1} 关系`} value={constraint.operator} options={[{ value: '≤' }, { value: '≥' }]} onChange={(operator: Operator) => updateConstraint(index, { operator })} />
        <InputNumber aria-label={`约束条件 ${index + 1} 数值`} min={0} max={metricInfo(constraint.metric).max} value={constraint.value} addonAfter={metricInfo(constraint.metric).unit} onChange={(value) => updateConstraint(index, { value })} />
        <Button type="text" icon={<Trash2 size={15} />} aria-label={`删除约束条件 ${index + 1}`} title="删除约束条件" onClick={() => update({ ...draft, constraints: draft.constraints.filter((_, at) => at !== index) })} />
      </div>)}
    </div>
    <div className="policy-optimization-result">
      <div><strong>推荐政策参数组合</strong><div className="policy-recommendation-actions"><Button onClick={generate}>生成优化</Button>{generatedValues && <Button type="primary" onClick={() => onApply(generatedValues)}>应用参数</Button>}</div></div>
      {generatedValues ? <div className="policy-recommendation-list">
        {policyCategories.map((category) => <div className="policy-recommendation-category" key={category.key}>
          <strong>{category.label}</strong>
          {category.fields.map((field) => <div key={field.key}><span>{field.label}</span><b>{generatedValues[field.key]}{'unit' in field ? field.unit : ''}</b></div>)}
        </div>)}
      </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无推荐结果" />}
    </div>
  </section>
}
