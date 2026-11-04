import type { CausalTraceSnapshot } from './components/CausalTracePanel'

const storageKey = 'yuanwanghechu-causal-trace-v1'

export function storedCausalTrace(sceneId: string): CausalTraceSnapshot | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null
    const snapshot = (saved as Record<string, unknown>)[sceneId] as CausalTraceSnapshot | undefined
    const game = snapshot?.game
    if (!game || !Array.isArray(game.actors) || !Array.isArray(game.beforeInputs) ||
      !Array.isArray(game.afterInputs) || !Array.isArray(game.trajectory?.rounds) ||
      typeof snapshot?.template !== 'string' || !snapshot.policy || typeof snapshot.policy !== 'object') return null
    return snapshot
  } catch { return null }
}

export function saveCausalTrace(sceneId: string, snapshot: CausalTraceSnapshot) {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: snapshot }))
  } catch { /* Keep the latest run in memory when browser storage is unavailable. */ }
}
