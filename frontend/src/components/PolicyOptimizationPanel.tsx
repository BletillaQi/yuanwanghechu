import { Button, InputNumber, message, Select } from 'antd'
import { Plus, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { policyCategories, responseCompensation, type PolicyValues } from '../policyParameters'
import { useSceneDocument } from '../useSceneDocument'
import { type MarketContext, type MarketRunInfo } from '../marketRuns'
import { api } from '../api'

const metrics = [
  { value: '综合效能', unit: '分', max: 100, direction: 'max' },
  { value: '区域碳排放量', unit: '吨', max: undefined, direction: 'min' },
  { value: '新能源消纳率', unit: '%', max: 100, direction: 'max' },
  { value: '供电可靠率', unit: '%', max: 100, direction: 'max' },
  { value: '削峰功率', unit: 'kW', max: undefined, direction: 'max' },
  { value: '补偿支出', unit: '元', max: undefined, direction: 'min' },
] as const

type Metric = typeof metrics[number]['value']
type Direction = 'max' | 'min'
type Operator = '≤' | '≥'
type Objective = { metric: Metric; direction: Direction }
type Constraint = { metric: Metric; operator: Operator; value: number | null }
type Draft = { objectives: Objective[]; constraints: Constraint[] }

const storageKey = 'yuanwanghechu-policy-optimization-v2'
const defaultDraft = (sceneId: string): Draft => ({
  objectives: [{ metric: sceneId === 'vpp' ? '削峰功率' : '综合效能', direction: 'max' }],
  constraints: sceneId === 'vpp' ? [
    { metric: '削峰功率', operator: '≥', value: null },
    { metric: '补偿支出', operator: '≤', value: null },
  ] : [],
})
const metricInfo = (metric: Metric) => metrics.find((item) => item.value === metric)!
const isMetric = (value: unknown): value is Metric => metrics.some((item) => item.value === value)

function storedDraft(sceneId: string): Draft {
  const fallback = defaultDraft(sceneId)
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
      if (typeof values.carbonEmissionCap === 'number' && Number.isFinite(values.carbonEmissionCap) && values.carbonEmissionCap >= 0) {
        fallback.constraints.push({ metric: '区域碳排放量', operator: '≤', value: values.carbonEmissionCap })
      }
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

export function PolicyOptimizationPanel({ sceneId, onApply, evaluated = [], context }: { sceneId: string; onApply: (values: PolicyValues, tools?: string[]) => void; evaluated?: MarketRunInfo[]; context?: MarketContext }) {
  const [draft, setDraft] = useState(() => storedDraft(sceneId))
  const backend = useSceneDocument<Draft>(sceneId, 'optimization', setDraft)
  const [recommendation, setRecommendation] = useState<{ conditions: Draft; values: PolicyValues; tools?: string[] } | null>(null)
  const [generating, setGenerating] = useState(false)
  const generatedValues = recommendation?.conditions === draft ? recommendation.values : null
  const update = (next: Draft) => { setDraft(next); setRecommendation(null); saveDraft(sceneId, next); backend.save(next) }
  const updateObjective = (index: number, patch: Partial<Objective>) => update({ ...draft, objectives: draft.objectives.map((item, at) => at === index ? { ...item, ...patch } : item) })
  const updateConstraint = (index: number, patch: Partial<Constraint>) => update({ ...draft, constraints: draft.constraints.map((item, at) => at === index ? { ...item, ...patch } : item) })
  const nextMetric = metrics.find((item) => !draft.objectives.some((objective) => objective.metric === item.value))
  const generate = async () => {
    setGenerating(true)
    try {
      const constraints = draft.constraints.filter((item) => item.value !== null)
      const result = await api.algorithm('policy-optimization', { sceneId, objectives: draft.objectives, constraints, ...(context ? { scene: context.scene, evaluated: evaluated.map(({ id, scheme, sceneHash, modelVersion, ruleVersion, before, after }) => ({ id, scheme, sceneHash, modelVersion, ruleVersion, before, after })) } : {}) }) as { values?: PolicyValues; tools?: string[] }
      const values = result?.values
      const fields = [responseCompensation, ...policyCategories.flatMap((category) => category.fields)]
      const entries = Object.entries(values ?? {})
      if (!entries.length || !entries.every(([key, value]) => {
        const field = fields.find((item) => item.key === key)
        return field && ('options' in field ? field.options.includes(String(value)) :
          typeof value === 'number' && Number.isFinite(value) && value >= field.min && value <= field.max)
      })) { message.warning('推荐结果缺少有效参数'); return }
      if (result.tools?.length) { message.warning('请推荐五类政策参数，工具组合应由参数确定'); return }
      setRecommendation({ conditions: draft, values: Object.fromEntries(entries), tools: result.tools })
    } catch (error) {
      message.warning(error instanceof Error && error.message === 'API 501' ? '政策推荐服务尚未接入，可手动配置方案' : '推荐请求失败，请重试')
    } finally { setGenerating(false) }
  }

  return <section className="policy-optimization-panel">
    <div className="scene-panel-title"><div><Target size={18} /><h3>政策参数推荐</h3></div></div>
    {backend.error && <div role="alert">优化条件保存到后端失败。</div>}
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
    <div className="policy-optimization-heading"><strong>约束条件</strong><span>留空表示不限</span><Button type="text" size="small" icon={<Plus size={15} />} aria-label="添加约束条件" title="添加约束条件" onClick={() => update({ ...draft, constraints: [...draft.constraints, { metric: '区域碳排放量', operator: '≤', value: null }] })} /></div>
    <div className="policy-optimization-rows">
      {draft.constraints.map((constraint, index) => <div className="policy-optimization-row constraint" key={index}>
        <Select aria-label={`约束条件 ${index + 1} 指标`} value={constraint.metric} options={metrics.map((item) => ({ value: item.value }))} onChange={(metric: Metric) => updateConstraint(index, { metric, operator: metricInfo(metric).direction === 'min' ? '≤' : '≥', value: null })} />
        <Select aria-label={`约束条件 ${index + 1} 关系`} value={constraint.operator} options={[{ value: '≤' }, { value: '≥' }]} onChange={(operator: Operator) => updateConstraint(index, { operator })} />
        <InputNumber aria-label={`约束条件 ${index + 1} 数值`} min={0} max={metricInfo(constraint.metric).max} value={constraint.value} addonAfter={metricInfo(constraint.metric).unit} onChange={(value) => updateConstraint(index, { value })} />
        <Button type="text" icon={<Trash2 size={15} />} aria-label={`删除约束条件 ${index + 1}`} title="删除约束条件" onClick={() => update({ ...draft, constraints: draft.constraints.filter((_, at) => at !== index) })} />
      </div>)}
    </div>
    <div className="policy-optimization-result">
      <div>{generatedValues && <strong>推荐参数</strong>}<div className="policy-recommendation-actions"><Button loading={generating} onClick={() => void generate()}>生成推荐</Button>{generatedValues && <Button onClick={() => onApply(generatedValues, recommendation?.tools)}>采用推荐参数</Button>}</div></div>
      {generatedValues && <div className="policy-recommendation-list">
        {generatedValues.compensation !== undefined && <strong>需求响应补偿 {generatedValues.compensation} 元/kWh</strong>}
        {policyCategories.filter((category) => category.fields.some((field) => generatedValues[field.key] !== undefined)).map((category) => <div className="policy-recommendation-category" key={category.key}>
          <strong>{category.label}</strong>
          {category.fields.filter((field) => generatedValues[field.key] !== undefined).map((field) => <div key={field.key}><span>{field.label}</span><b>{generatedValues[field.key]}{'unit' in field ? field.unit : ''}</b></div>)}
        </div>)}
      </div>}
    </div>
  </section>
}
