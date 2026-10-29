import { Button, InputNumber, Select, Slider } from 'antd'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'

type NumericField = { key: string; label: string; unit: string; min: number; max: number; step: number }
type ChoiceField = { key: string; label: string; options: string[] }
type PolicyField = NumericField | ChoiceField
type PolicyCategory = { key: string; label: string; fields: PolicyField[] }
type PolicyValues = Record<string, number | string>

const categories: PolicyCategory[] = [
  { key: 'planning', label: '规划', fields: [
    { key: 'capacityTarget', label: '新增新能源装机目标', unit: 'MW', min: 0, max: 5000, step: 10 },
    { key: 'storageRatio', label: '储能配置比例', unit: '%', min: 0, max: 100, step: 1 },
    { key: 'planningHorizon', label: '规划周期', options: ['近期', '中期', '远期'] },
  ] },
  { key: 'pricing', label: '价格', fields: [
    { key: 'peakValleySpread', label: '峰谷价差', unit: '元/kWh', min: 0, max: 5, step: 0.1 },
    { key: 'spotPriceCap', label: '现货价格上限', unit: '元/kWh', min: 0, max: 5, step: 0.1 },
    { key: 'pricingMechanism', label: '电价机制', options: ['分时电价', '现货联动'] },
  ] },
  { key: 'market', label: '市场', fields: [
    { key: 'greenQuota', label: '绿电交易配额', unit: '%', min: 0, max: 100, step: 1 },
    { key: 'carbonPrice', label: '碳交易价格', unit: '元/t', min: 0, max: 300, step: 1 },
    { key: 'tradingMode', label: '交易方式', options: ['双边交易', '集中竞价'] },
  ] },
  { key: 'regulation', label: '监管', fields: [
    { key: 'consumptionTarget', label: '新能源消纳目标', unit: '%', min: 0, max: 100, step: 1 },
    { key: 'subsidyRatio', label: '投资补贴比例', unit: '%', min: 0, max: 100, step: 1 },
    { key: 'assessmentMode', label: '考核方式', options: ['消纳目标考核', '配额履约考核'] },
  ] },
  { key: 'safety', label: '安全', fields: [
    { key: 'reserveMargin', label: '备用容量比例', unit: '%', min: 0, max: 50, step: 1 },
    { key: 'supplyDuration', label: '负荷保障时长', unit: 'h', min: 0, max: 72, step: 1 },
    { key: 'securityCheck', label: '安全校核', options: ['常态校核', 'N-1 校核'] },
  ] },
]

const storageKey = 'yuanwanghechu-policy-parameters-v1'

function defaults(): PolicyValues {
  return Object.fromEntries(categories.flatMap((category) => category.fields.map((field) =>
    [field.key, 'options' in field ? field.options[0] : 0])))
}

function storedValues(sceneId: string): PolicyValues {
  const values = defaults()
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    for (const field of categories.flatMap((category) => category.fields)) {
      const value = (scene as Record<string, unknown>)[field.key]
      if ('options' in field ? field.options.includes(value as string) :
        typeof value === 'number' && Number.isFinite(value) && value >= field.min && value <= field.max) {
        values[field.key] = value as number | string
      }
    }
  } catch { return values }
  return values
}

function saveValues(sceneId: string, values: PolicyValues) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: values }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}

export function PolicyParameterPanel({ sceneId }: { sceneId: string }) {
  const [values, setValues] = useState(() => storedValues(sceneId))
  const update = (key: string, value: number | string) => {
    const next = { ...values, [key]: value }
    setValues(next)
    saveValues(sceneId, next)
  }
  const resetCategory = (category: PolicyCategory) => {
    const next = { ...values, ...Object.fromEntries(category.fields.map((field) =>
      [field.key, 'options' in field ? field.options[0] : 0])) }
    setValues(next)
    saveValues(sceneId, next)
  }
  const resetAll = () => {
    const next = defaults()
    setValues(next)
    saveValues(sceneId, next)
  }

  return <section className="scene-panel policy-parameter-panel">
    <div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>五类政策工具参数配置</h3></div><Button icon={<RotateCcw size={15} />} onClick={resetAll}>重置全部</Button></div>
    <div className="policy-category-list">
      {categories.map((category) => <div key={category.key} className="policy-category-row">
        <div className="policy-category-heading"><h4>{category.label}</h4><Button type="text" size="small" icon={<RotateCcw size={14} />} onClick={() => resetCategory(category)} aria-label={`重置${category.label}参数`} title={`重置${category.label}参数`} /></div>
        <div className="policy-parameter-fields">
          {category.fields.map((field) => <label key={field.key} className="policy-parameter-field">
            <span>{field.label}</span>
            {'options' in field ? <Select value={values[field.key] as string} options={field.options.map((option) => ({ value: option }))} onChange={(value) => update(field.key, value)} /> :
              <div className="policy-numeric-control"><Slider min={field.min} max={field.max} step={field.step} value={values[field.key] as number} onChange={(value) => update(field.key, value)} />
                <InputNumber min={field.min} max={field.max} step={field.step} value={values[field.key] as number} addonAfter={field.unit} onChange={(value) => update(field.key, value ?? field.min)} /></div>}
          </label>)}
        </div>
      </div>)}
    </div>
  </section>
}
