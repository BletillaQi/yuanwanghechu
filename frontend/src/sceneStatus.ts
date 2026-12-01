import { scenarioDashboardData } from './dashboardData'

export const sceneStatuses = ['待分析', '分析中', '已完成'] as const
export type SceneStatus = typeof sceneStatuses[number]
export type SceneStatusOverrides = Record<string, SceneStatus>

export function deriveSceneStatus(tasks: { status: string }[]): SceneStatus {
  if (tasks.length === 0 || tasks.every((task) => task.status === '排队中')) return '待分析'
  if (tasks.every((task) => task.status === '已完成')) return '已完成'
  return '分析中'
}

export function automaticSceneStatus(sceneId: string, tasks?: { sceneId: string; status: string }[]): SceneStatus {
  return deriveSceneStatus(tasks ? tasks.filter((task) => task.sceneId === sceneId) : scenarioDashboardData[sceneId]?.tasks ?? [])
}

export function readSceneStatusOverrides(): SceneStatusOverrides {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('yuanwanghechu-scene-status-v1') ?? '{}')
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, SceneStatus] =>
      sceneStatuses.includes(entry[1] as SceneStatus)))
  } catch {
    return {}
  }
}

export function saveSceneStatusOverrides(overrides: SceneStatusOverrides) {
  try { localStorage.setItem('yuanwanghechu-scene-status-v1', JSON.stringify(overrides)) }
  catch { /* Status changes still work for the current session. */ }
}
