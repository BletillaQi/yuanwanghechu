import { Button, Dropdown, Form, Input, Modal, message } from 'antd'
import { ChevronDown, FileSpreadsheet, FileText, LayoutDashboard, LogOut, Plus, Settings2, UserRound, UsersRound, Waves } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { SceneStatusControl } from './SceneStatusControl'
import { scenarios } from '../data'
import { inspectCsv, type CustomScene, type PrototypeContext } from '../prototypeScenes'
import { readSceneStatusOverrides, saveSceneStatusOverrides, type SceneStatus } from '../sceneStatus'
import { api } from '../api'
import type { Account, Task } from '../api'
import { roleLabels } from '../access'

interface SceneForm { name: string; location: string; description: string }
type CsvPreview = ReturnType<typeof inspectCsv> & { fileName: string }

const utilityTitles: Record<string, string> = {
  '/new': '新建仿真任务', '/running': '运行监控',
  '/evaluation': '方案评估', '/reports': '报告中心', '/users': '用户管理',
  '/models': '模型总控', '/account': '我的账号',
}

export function AppShell({ account, onLogout }: { account: Account; onLogout: () => Promise<void> }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [customScenes, setCustomScenes] = useState<CustomScene[]>([])
  const [activeSceneId, setActiveSceneId] = useState(scenarios[0].id)
  const [sceneStatusOverrides, setSceneStatusOverrides] = useState(readSceneStatusOverrides)
  const [loadingStatuses, setLoadingStatuses] = useState(true)
  const [savingStatusIds, setSavingStatusIds] = useState<string[]>([])
  const [backendTasks, setBackendTasks] = useState<Task[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [csv, setCsv] = useState<CsvPreview | null>(null)
  const [sceneForm] = Form.useForm<SceneForm>()
  const [messageApi, contextHolder] = message.useMessage()
  const [loggingOut, setLoggingOut] = useState(false)
  const canEdit = account.role !== 'viewer'
  const isAccountPage = useMatch('/account') !== null
  const routeSceneId = location.pathname.match(/^\/scenes\/([^/]+)\//)?.[1]
  const sceneId = routeSceneId ?? activeSceneId
  const activeScene = [...scenarios, ...customScenes].find((item) => item.id === sceneId)
  useEffect(() => saveSceneStatusOverrides(sceneStatusOverrides), [sceneStatusOverrides])
  useEffect(() => {
    let active = true
    void api.scenes().then(async (items) => {
      if (active) setCustomScenes(items)
      const entries = await Promise.all([...scenarios, ...items].map(async (scene) => {
        const value = await api.status(scene.id)
        return [scene.id, value.manual] as const
      }))
      if (active) setSceneStatusOverrides(Object.fromEntries(entries.filter((entry) => entry[1])) as typeof sceneStatusOverrides)
    }).catch(() => { if (active) messageApi.error('无法从后端加载场景数据') })
      .finally(() => { if (active) setLoadingStatuses(false) })
    const refreshTasks = () => { void api.tasks().then((items) => { if (active) setBackendTasks(items) }).catch(() => {}) }
    refreshTasks()
    const timer = window.setInterval(refreshTasks, 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [messageApi])
  const isSceneStatusBusy = (id: string) => loadingStatuses || savingStatusIds.includes(id)
  const setSceneStatusOverride = async (id: string, status: SceneStatus | null) => {
    if (isSceneStatusBusy(id)) return
    setSavingStatusIds((ids) => [...ids, id])
    try {
      await api.saveStatus(id, status ?? '')
      setSceneStatusOverrides((current) => {
        const next = { ...current }
        if (status) next[id] = status
        else delete next[id]
        return next
      })
    } catch {
      messageApi.error('场景状态保存失败，请重试')
    } finally {
      setSavingStatusIds((ids) => ids.filter((savingId) => savingId !== id))
    }
  }
  const openCreateScene = () => { setCsv(null); sceneForm.resetFields(); setCreateOpen(true) }
  const readCsv = async (file?: File) => {
    setCsv(null)
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      messageApi.error('请选择不超过 5 MB 的 CSV 文件')
      return
    }
    try { setCsv({ ...inspectCsv(await file.text()), fileName: file.name }) }
    catch (error) { messageApi.error(error instanceof Error ? error.message : 'CSV 读取失败') }
  }
  const createScene = async (values: SceneForm) => {
    if (!csv) { messageApi.error('请先导入有效的 CSV 文件'); return }
    if ([...scenarios, ...customScenes].some((item) => item.name === values.name.trim())) {
      messageApi.error('场景名称已存在'); return
    }
    const id = 'custom-' + crypto.randomUUID()
    const next = { id, name: values.name.trim(), shortName: values.name.trim(), location: values.location.trim(), description: values.description.trim(), ...csv }
    try { await api.createScene(next) }
    catch { messageApi.error('场景保存到后端失败'); return }
    setCustomScenes((items) => [...items, next])
    setActiveSceneId(id)
    setCreateOpen(false)
    messageApi.success('场景已创建')
    navigate('/scenes/' + id + '/data')
  }
  const context: PrototypeContext = { customScenes, setCustomScenes, activeSceneId: sceneId, setActiveSceneId, openCreateScene, sceneStatusOverrides, isSceneStatusBusy, setSceneStatusOverride, backendTasks }
  const exit = async () => {
    setLoggingOut(true)
    try { await onLogout() }
    catch { messageApi.error('退出登录失败，请重试') }
    finally { setLoggingOut(false) }
  }
  return (
    <div className="app-shell scene-shell">
      {contextHolder}
      <aside className="sidebar scene-sidebar">
        <nav className="scene-navigation" aria-label="场景导航">
          <div className="scene-nav-label"><LayoutDashboard size={15} />场景导航</div>
          {[...scenarios, ...customScenes].map((scene) => {
            const Icon = 'icon' in scene ? scene.icon : FileSpreadsheet
            return <div key={scene.id} className={'scene-nav-item' + (routeSceneId === scene.id ? ' active' : '')}>
              <NavLink to={'/scenes/' + scene.id + '/data'} onClick={() => setActiveSceneId(scene.id)}><Icon size={18} /><span>{scene.shortName}</span></NavLink>
              <SceneStatusControl sceneId={scene.id} sceneName={scene.shortName} overrides={sceneStatusOverrides} tasks={backendTasks} readOnly={!canEdit} disabled={isSceneStatusBusy(scene.id)} onChange={setSceneStatusOverride} />
            </div>
          })}
          {canEdit && <Button className="create-scene-link" type="dashed" icon={<Plus size={16} />} onClick={openCreateScene}>自定义场景</Button>}
        </nav>
      </aside>
      <div className="main-shell">
        <header className="topbar scene-topbar">
          <NavLink to={'/scenes/' + sceneId + '/data'} className="topbar-brand"><span className="brand-mark"><Waves size={21} /></span><strong>源网荷储协同仿真</strong></NavLink>
          <div className="topbar-actions">
            <span className="topbar-user" title={roleLabels[account.role]}><span className="topbar-user-dot" />{account.displayName}</span>
            <Dropdown menu={{ items: [
              { key: 'account', icon: <UserRound size={15} aria-hidden="true" />, label: '我的账号', onClick: () => navigate('/account') },
              { type: 'divider' },
              canEdit ? { key: 'new', icon: <Plus size={15} aria-hidden="true" />, label: '新建仿真任务', onClick: () => navigate('/new', { state: { sceneId } }) } : null,
              { key: 'evaluation', icon: <LayoutDashboard size={15} aria-hidden="true" />, label: '方案评估', onClick: () => navigate('/evaluation') },
              { key: 'reports', icon: <FileText size={15} aria-hidden="true" />, label: '报告中心', onClick: () => navigate('/reports') },
              canEdit ? { type: 'divider' } : null,
              canEdit ? { key: 'models', icon: <Settings2 size={15} aria-hidden="true" />, label: '模型总控', onClick: () => navigate('/models') } : null,
              account.role === 'admin' ? { key: 'users', icon: <UsersRound size={15} aria-hidden="true" />, label: '用户管理', onClick: () => navigate('/users') } : null,
              { type: 'divider' },
              { key: 'exit', icon: <LogOut size={15} aria-hidden="true" />, label: '退出登录', disabled: loggingOut, onClick: () => void exit() },
            ] }} placement="bottomRight">
              <Button className="account-button" icon={<UserRound size={18} />} aria-label="账户和工具菜单"><ChevronDown size={15} /></Button>
            </Dropdown>
          </div>
        </header>
        <main className="content-area scene-content">
          {!routeSceneId && <div className="utility-heading"><div>{!isAccountPage && <span>当前场景 · {activeScene?.shortName ?? '场景'}</span>}<h1>{utilityTitles[isAccountPage ? '/account' : location.pathname] ?? '场景工作台'}</h1></div><Button onClick={() => navigate('/scenes/' + sceneId + '/data')}>返回场景</Button></div>}
          <Outlet context={context} />
        </main>
      </div>
      <Modal title="创建自定义场景" open={createOpen} onCancel={() => setCreateOpen(false)} onOk={() => sceneForm.submit()} okText="创建场景" destroyOnHidden>
        <Form form={sceneForm} layout="vertical" onFinish={createScene} requiredMark={false}>
          <Form.Item name="name" label="场景名称" rules={[{ required: true, whitespace: true, message: '请输入场景名称' }]}><Input maxLength={40} /></Form.Item>
          <Form.Item name="location" label="区域" rules={[{ required: true, whitespace: true, message: '请输入区域' }]}><Input maxLength={40} /></Form.Item>
          <Form.Item name="description" label="场景描述" rules={[{ required: true, whitespace: true, message: '请输入描述' }]}><Input maxLength={100} /></Form.Item>
          <label className="csv-input">CSV 数据文件<input type="file" accept=".csv,text/csv" onChange={(event) => void readCsv(event.target.files?.[0])} /></label>
          {csv && <div className="csv-preview"><strong>{csv.fileName} · {csv.rowCount} 行</strong><span>字段：{csv.columns.join('、')}</span><span>预览：{csv.preview[0]?.join(' / ')}</span></div>}
        </Form>
      </Modal>
    </div>
  )
}
