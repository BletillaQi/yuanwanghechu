export const stakeholderGroups = [
  { key: 'generation', label: '发电主体', interest: '提高投资回报', metric: '收益率', unit: '%', direction: 'higher' },
  { key: 'grid', label: '电网主体', interest: '保障运营收益', metric: '净利润', unit: '万元', direction: 'higher' },
  { key: 'user', label: '用户主体', interest: '降低用电成本', metric: '用电成本', unit: '元/kWh', direction: 'lower' },
  { key: 'storage', label: '储能主体', interest: '提高储能回报', metric: '收益率', unit: '%', direction: 'higher' },
] as const

type BenefitField = 'target' | 'baseline' | 'current'
type BenefitLevels = Record<BenefitField, number | null>
export type BenefitValues = Record<string, BenefitLevels>
export const stakeholderStorageKey = 'yuanwanghechu-stakeholder-benefits-v1'

function emptyValues(): BenefitValues {
  return Object.fromEntries(stakeholderGroups.map(({ key }) => [key, { target: null, baseline: null, current: null }]))
}

export function storedStakeholderBenefits(sceneId: string): BenefitValues {
  const values = emptyValues()
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(stakeholderStorageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    for (const group of stakeholderGroups) {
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
