import type { ActorPayoff, Equilibrium, Trajectory } from './gameEquilibrium'
import type { PolicySnapshot, PolicyValues } from './policyParameters'
import type { CustomScene } from './prototypeScenes'
import type { MarketRun, MarketRunInfo, Scheme } from './marketRuns'

export type GameResponse = { before: Equilibrium[]; after: Equilibrium[]; trajectory: Trajectory }
export type TraceResponse = {
  game: { actors: string[]; before: ActorPayoff[]; after: ActorPayoff[] }
  result: GameResponse
  policy: { values: PolicyValues; template: string }
}
export type Task = { id: string; sceneId: string; name: string; status: string; phase: string; progress: number; updated: string; configuration: unknown }
export type UploadedFile = { id: string; name: string; size: number }

async function request<T>(path: string, init?: RequestInit, showReason = false): Promise<T> {
  const response = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!response.ok) {
    const detail = showReason ? await response.json().catch(() => null) : null
    throw new Error(typeof detail?.error === 'string' ? detail.error : `API ${response.status}`)
  }
  return response.json() as Promise<T>
}

const scenePath = (id: string) => `/api/scenes/${encodeURIComponent(id)}`

export const api = {
  marketRuns: (sceneId: string) => request<MarketRunInfo[]>(scenePath(sceneId) + '/policy-runs'),
  marketRun: (sceneId: string, id: string) => request<MarketRun>(scenePath(sceneId) + '/policy-runs/' + encodeURIComponent(id)),
  evaluateScheme: (sceneId: string, scheme: Scheme) => request<MarketRun>(scenePath(sceneId) + '/policy-runs', { method: 'POST', body: JSON.stringify(scheme) }, true),
  policy: (id: string) => request<{ values: PolicyValues; template: string }>(`${scenePath(id)}/policy`),
  savePolicy: (id: string, values: PolicyValues, template: string) => request(`${scenePath(id)}/policy`, {
    method: 'PUT', body: JSON.stringify({ values, template }),
  }),
  runGame: (id: string, actors: string[], before: ActorPayoff[], after: ActorPayoff[], policy: PolicySnapshot) =>
    request<GameResponse>(`${scenePath(id)}/game`, { method: 'POST', body: JSON.stringify({ actors, before, after, policy }) }),
  trace: (id: string) => request<TraceResponse>(`${scenePath(id)}/trace`),
  scenes: () => request<CustomScene[]>('/api/scenes'),
  createScene: (scene: CustomScene) => request<CustomScene>('/api/scenes', { method: 'POST', body: JSON.stringify(scene) }),
  status: (id: string) => request<{ manual: string }>(`${scenePath(id)}/status`),
  saveStatus: (id: string, manual: string) => request(`${scenePath(id)}/status`, { method: 'PUT', body: JSON.stringify({ manual }) }),
  document: <T>(id: string, kind: string) => request<T>(`${scenePath(id)}/documents/${kind}`),
  saveDocument: <T>(id: string, kind: string, value: T, signal?: AbortSignal) => request<T>(`${scenePath(id)}/documents/${kind}`, { method: 'PUT', body: JSON.stringify(value), signal }),
  setupDraft: <T>() => request<T>('/api/setup-draft'),
  saveSetupDraft: <T>(value: T) => request<T>('/api/setup-draft', { method: 'PUT', body: JSON.stringify(value) }),
  tasks: (sceneId?: string) => request<Task[]>(`/api/tasks${sceneId ? `?sceneId=${encodeURIComponent(sceneId)}` : ''}`),
  createTask: (sceneId: string, name: string, configuration: unknown) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify({ sceneId, name, configuration }) }),
  models: () => request<{ name: string; status: string }[]>('/api/models'),
  reports: () => request<unknown[]>('/api/reports'),
  algorithm: <T = unknown>(kind: string, input: unknown, signal?: AbortSignal) => request<T>(`/api/algorithms/${kind}`, { method: 'POST', body: JSON.stringify(input), signal }, kind === 'topic2-game'),
  upload: async (file: File): Promise<UploadedFile> => {
    const body = new FormData()
    body.append('file', file)
    const response = await fetch('/api/uploads', { method: 'POST', body })
    if (!response.ok) throw new Error(`Upload ${response.status}`)
    return response.json() as Promise<UploadedFile>
  },
}
