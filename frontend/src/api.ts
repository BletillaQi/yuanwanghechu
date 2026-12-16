import type { EfficacyResult } from './efficacy'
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
export type AccountRole = 'admin' | 'researcher'
export type Account = {
  id: number
  username: string
  displayName: string
  role: AccountRole
  active: boolean
  mustChangePassword: boolean
  pendingApproval: boolean
}
type AccountResponse = Omit<Account, 'role'> & { role: AccountRole | 'viewer' }

function normalizeAccount(account: AccountResponse): Account {
  return { ...account, role: account.role === 'viewer' ? 'researcher' : account.role }
}

export type AccountInput = Pick<Account, 'username' | 'displayName' | 'role'> & { password?: string }
export type RegistrationInput = Pick<Account, 'username' | 'displayName'> & { password: string }
export type AdminSetupStatus = { required: boolean; available: boolean }
export const sessionExpiredEvent = 'platform-session-expired'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  path: string,
  init?: RequestInit,
  showReason: boolean | ((status: number) => string) = false,
): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, { ...init, headers })
  if (!response.ok) {
    if (response.status === 401 && !['/api/auth/login', '/api/auth/session', '/api/auth/register', '/api/auth/setup'].includes(path)) {
      window.dispatchEvent(new Event(sessionExpiredEvent))
    }
    const detail = showReason ? await response.json().catch(() => null) : null
    const fallback = typeof showReason === 'function' ? showReason(response.status) : `API ${response.status}`
    throw new ApiError(response.status, typeof detail?.error === 'string' ? detail.error : fallback)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

const scenePath = (id: string) => `/api/scenes/${encodeURIComponent(id)}`

function efficacyRequestError(status: number) {
  if (status === 404) return '当前后端未加载年度效能核算接口，请启动更新后的平台后端。'
  return `年度核算请求失败（HTTP ${status}），请检查平台后端和代理连接。`
}

export const api = {
  session: (signal?: AbortSignal) => request<AccountResponse>('/api/auth/session', { signal }, true).then(normalizeAccount),
  setupStatus: (signal?: AbortSignal) => request<AdminSetupStatus>('/api/auth/setup', { signal }, true),
  completeSetup: (input: RegistrationInput) => request<AccountResponse>('/api/auth/setup', {
    method: 'POST', body: JSON.stringify(input),
  }, true).then(normalizeAccount),
  login: (username: string, password: string) => request<AccountResponse>('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ username, password }),
  }, true).then(normalizeAccount),
  register: (input: RegistrationInput) => request<{ status: 'pending_approval' }>('/api/auth/register', {
    method: 'POST', body: JSON.stringify(input),
  }, true),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }, true),
  changePassword: (currentPassword: string, newPassword: string) => request<AccountResponse>('/api/auth/password', {
    method: 'POST', body: JSON.stringify({ currentPassword, newPassword }),
  }, true).then(normalizeAccount),
  users: (signal?: AbortSignal) => request<AccountResponse[]>('/api/users', { signal }, true).then(users => users.map(normalizeAccount)),
  updateUser: (id: number, input: Partial<AccountInput> & { active?: boolean }) =>
    request<AccountResponse>('/api/users/' + id, { method: 'PATCH', body: JSON.stringify(input) }, true).then(normalizeAccount),
  deleteUser: (id: number) => request<void>('/api/users/' + id, { method: 'DELETE' }, true),
  efficacy: (sceneId: string, signal?: AbortSignal) =>
    request<EfficacyResult | null>(scenePath(sceneId) + '/efficacy', { signal }, efficacyRequestError),
  evaluateEfficacyFile: (sceneId: string, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<EfficacyResult>(scenePath(sceneId) + '/efficacy/file', { method: 'POST', body }, efficacyRequestError)
  },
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
  reports: (signal?: AbortSignal) => request<MarketRunInfo[]>('/api/reports', { signal }, true),
  algorithm: <T = unknown>(kind: string, input: unknown, signal?: AbortSignal) => request<T>(`/api/algorithms/${kind}`, { method: 'POST', body: JSON.stringify(input), signal }, kind === 'topic2-game'),
  upload: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<UploadedFile>('/api/uploads', { method: 'POST', body })
  },
}
