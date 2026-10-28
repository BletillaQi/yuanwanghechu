import { Button, Dropdown } from 'antd'
import { ChevronDown, FileSpreadsheet, FileText, LayoutDashboard, Plus, Settings2, UserRound, Waves } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { scenarios } from '../data'
import type { CustomScene, PrototypeContext } from '../prototypeScenes'

const utilityTitles: Record<string, string> = {
  '/new': '新建仿真任务', '/overview': '场景数据总览', '/running': '运行监控',
  '/evaluation': '方案评估', '/reports': '报告中心', '/users': '用户管理',
  '/policy': '政策工作台', '/models': '模型总控',
}

export function AppShell({ onExitDemo }: { onExitDemo: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [customScenes, setCustomScenes] = useState<CustomScene[]>([])
  const [activeSceneId, setActiveSceneId] = useState(scenarios[0].id)
  const routeSceneId = location.pathname.match(/^\/scenes\/([^/]+)\//)?.[1]
  const sceneId = routeSceneId ?? activeSceneId
  const activeScene = [...scenarios, ...customScenes].find((item) => item.id === sceneId)
  const context: PrototypeContext = { customScenes, setCustomScenes, activeSceneId: sceneId, setActiveSceneId }
  return (
    <div className="app-shell scene-shell">
      <aside className="sidebar scene-sidebar">
        <nav className="scene-navigation" aria-label="场景导航">
          <div className="scene-nav-label"><LayoutDashboard size={15} />场景导航</div>
          {[...scenarios, ...customScenes].map((scene) => {
            const Icon = 'icon' in scene ? scene.icon : FileSpreadsheet
            return <NavLink key={scene.id} to={'/scenes/' + scene.id + '/evaluation'} onClick={() => setActiveSceneId(scene.id)} className={routeSceneId === scene.id ? 'active' : ''}><Icon size={18} /><span>{scene.shortName}</span></NavLink>
          })}
          <Button className="create-scene-link" type="dashed" icon={<Plus size={16} />} onClick={() => navigate('/overview', { state: { openCreate: true } })}>自定义场景</Button>
        </nav>
        <div className="scene-sidebar-foot"><Button icon={<LayoutDashboard size={16} />} onClick={() => navigate('/overview')}>场景数据总览</Button></div>
      </aside>
      <div className="main-shell">
        <header className="topbar scene-topbar">
          <NavLink to={'/scenes/' + sceneId + '/evaluation'} className="topbar-brand"><span className="brand-mark"><Waves size={21} /></span><span><strong>源网荷储协同仿真</strong><small>任务 4</small></span></NavLink>
          <div className="topbar-actions">
            <span className="topbar-user"><span className="topbar-user-dot" />访客</span>
            <Dropdown menu={{ items: [
              { key: 'new', icon: <Plus size={15} />, label: '新建仿真任务', onClick: () => navigate('/new', { state: { sceneId } }) },
              { key: 'reports', icon: <FileText size={15} />, label: '报告中心', onClick: () => navigate('/reports') },
              { key: 'models', icon: <Settings2 size={15} />, label: '模型总控', onClick: () => navigate('/models') },
              { key: 'users', label: '用户管理', onClick: () => navigate('/users') },
              { key: 'exit', label: '退出', onClick: () => { onExitDemo(); navigate('/login') } },
            ] }} placement="bottomRight">
              <Button className="account-button" icon={<UserRound size={18} />} aria-label="账户和工具菜单"><ChevronDown size={15} /></Button>
            </Dropdown>
          </div>
        </header>
        <main className="content-area scene-content">
          {!routeSceneId && <div className="utility-heading"><div><span>当前场景 · {activeScene?.shortName ?? '场景'}</span><h1>{utilityTitles[location.pathname] ?? '场景工作台'}</h1></div><Button onClick={() => navigate('/scenes/' + sceneId + '/evaluation')}>返回场景</Button></div>}
          <Outlet context={context} />
        </main>
      </div>
    </div>
  )
}
