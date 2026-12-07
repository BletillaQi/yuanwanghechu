import { modelFields } from './policyModels'

export type NumericField = { key: string; label: string; unit: string; min: number; max: number; step: number }
export type ChoiceField = { key: string; label: string; options: string[] }
export type PolicyField = NumericField | ChoiceField
export type PolicyCategory = { key: string; label: string; fields: PolicyField[] }
export type PolicyValues = Record<string, number | string>
export type PolicySnapshot = { values: PolicyValues; template: string }
export const responseCompensation = { key: 'compensation', label: '需求响应补偿', unit: '元/kWh', min: 0, max: 5, step: 0.1 } as const

export const policyCategories: PolicyCategory[] = [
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

export const policyTemplates: Record<string, PolicyValues> = {
  稳健协同: {
    capacityTarget: 1200, storageRatio: 15, planningHorizon: '中期',
    peakValleySpread: 0.6, spotPriceCap: 1.5, pricingMechanism: '分时电价',
    greenQuota: 25, carbonPrice: 60, tradingMode: '双边交易',
    consumptionTarget: 90, subsidyRatio: 10, assessmentMode: '消纳目标考核',
    reserveMargin: 15, supplyDuration: 24, securityCheck: 'N-1 校核',
  },
  消纳优先: {
    capacityTarget: 1800, storageRatio: 25, planningHorizon: '中期',
    peakValleySpread: 0.8, spotPriceCap: 1.8, pricingMechanism: '现货联动',
    greenQuota: 40, carbonPrice: 70, tradingMode: '集中竞价',
    consumptionTarget: 95, subsidyRatio: 15, assessmentMode: '消纳目标考核',
    reserveMargin: 18, supplyDuration: 24, securityCheck: 'N-1 校核',
  },
  低碳优先: {
    capacityTarget: 2200, storageRatio: 20, planningHorizon: '远期',
    peakValleySpread: 0.7, spotPriceCap: 2, pricingMechanism: '现货联动',
    greenQuota: 50, carbonPrice: 90, tradingMode: '集中竞价',
    consumptionTarget: 95, subsidyRatio: 20, assessmentMode: '配额履约考核',
    reserveMargin: 15, supplyDuration: 24, securityCheck: 'N-1 校核',
  },
}

const storageKey = 'yuanwanghechu-policy-parameters-v1'
export const customPolicyTemplate = '自定义模板'
export const optimizedPolicyTemplate = '优化推荐'

export function policySource(template: string) {
  if (template === optimizedPolicyTemplate) return '目标优化推荐'
  if (template === customPolicyTemplate) return '手动配置'
  return `示例模板（${template}）`
}

export function policyDefaults(): PolicyValues {
  return { compensation: 0, ...Object.fromEntries(policyCategories.flatMap((category) => category.fields.map((field) =>
    [field.key, 'options' in field ? field.options[0] : 0]))), spotPriceCap: 5 }
}

export function storedPolicyValues(sceneId: string): PolicyValues {
  const values = policyDefaults()
  try {
    const legacy = JSON.parse(localStorage.getItem('yuanwanghechu-load-response-v1') ?? '{}')?.[sceneId]?.compensation
    if (typeof legacy === 'number' && legacy >= 0 && legacy <= responseCompensation.max) values.compensation = legacy
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    const draft = scene as Record<string, unknown>
    if (typeof draft.schemeName === 'string') values.schemeName = draft.schemeName
    for (const field of [responseCompensation, ...modelFields(sceneId), ...policyCategories.flatMap((category) => category.fields)]) {
      const value = (scene as Record<string, unknown>)[field.key]
      if ('options' in field ? field.options.includes(value as string) :
        typeof value === 'number' && Number.isFinite(value) && value >= field.min && value <= field.max) {
        values[field.key] = value as number | string
      }
    }
  } catch { return values }
  return values
}

export function storedPolicyTemplate(sceneId: string): string {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      const scene = (saved as Record<string, unknown>)[sceneId]
      if (scene && typeof scene === 'object' && !Array.isArray(scene)) {
        const source = (scene as Record<string, unknown>).__source
        if (source === customPolicyTemplate || source === optimizedPolicyTemplate ||
          (typeof source === 'string' && Object.prototype.hasOwnProperty.call(policyTemplates, source))) return source as string
      }
    }
  } catch { /* Fall back to the default template. */ }
  return customPolicyTemplate
}

export function savePolicyValues(sceneId: string, values: PolicyValues, source = customPolicyTemplate) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: { ...values, __source: source } }))
  } catch { /* Keep edits in memory when browser storage is unavailable. */ }
}
