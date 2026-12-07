import catalog from '../../simulation/topic2_game/scene_catalog.json'
import baseTemplate from '../../simulation/topic2_game/asset_template.json'
import examples from '../../simulation/topic2_game/asset_examples.json'
import { marketFields, marketTools, windowFields, type MarketContext } from './marketRuns'

export type ModelField = { key: string; label: string; tool: string; unit: string; min: number; max: number; step: number; initial: number; scale: number; quantityUnit: string }
export type ModelSpec = { label: string; actors: [string, string[]][]; fields: ModelField[] }
export const strategicModels = catalog as unknown as Record<string, ModelSpec>
export const supportsPolicyModel = (sceneId: string) => sceneId === 'vpp' || Object.hasOwn(strategicModels, sceneId)
export const modelFields = (sceneId: string) => sceneId === 'vpp'
  ? [...marketFields, ...windowFields] : strategicModels[sceneId]?.fields ?? []
export const modelTools = (sceneId: string): string[] => sceneId === 'vpp'
  ? [...marketTools] : [...new Set(strategicModels[sceneId]?.fields.map(f => f.tool))]
export const initialContext = (sceneId: string): MarketContext => ({ name: '尚未配置场景基础数据', scene: { id: sceneId } })

export function sceneInputTemplate(sceneId: string) {
  return { ...structuredClone(baseTemplate), id: sceneId }
}

export const sceneExamples = examples as Record<string, {
  label: string; description: string; scene: Record<string, unknown>; policy: Record<string, number | string>
}>

function sameJsonContent(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (Array.isArray(left)) return Array.isArray(right) && left.length === right.length && left.every((value, i) => sameJsonContent(value, right[i]))
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(right)) return false
  const a = left as Record<string, unknown>
  const b = right as Record<string, unknown>
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameJsonContent(a[key], b[key]))
}

export function isSceneExample(sceneId: string, scene: Record<string, unknown>) {
  // Identify unchanged bundled content; this does not authenticate the origin of imported data.
  return !!sceneExamples[sceneId] && sameJsonContent(scene, sceneExamples[sceneId].scene)
}
