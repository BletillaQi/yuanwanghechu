import { Avatar, Button, Tag, Tooltip } from 'antd'
import { BarChart3, FileText, Gauge, Plus, Settings, SlidersHorizontal } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

const navigation = [
  { path: '/', label: '场景总览', icon: Gauge },
  { path: '/new', label: '仿真配置', icon: SlidersHorizontal },
  { path: '/running', label: '运行监控', icon: BarChart3 },
  { path: '/evaluation', label: '协同评估', icon: BarChart3 },
  { path: '/reports', label: '分析报告', icon: FileText },
]

const pageTitles: Record<string, string> = {
  '/': '场景总览', '/new': '新建仿真任务', '/running': '仿真运行监控',
  '/evaluation': '协同方案评估', '/reports': '报告中心',
}

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block"><div className="brand-mark">源</div><div><strong>源网荷储</strong><span>协同仿真平台</span></div></div>
        <nav className="side-nav" aria-label="主导航">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="service-state"><span className="status-dot" /><div><strong>本地仿真服务</strong><span>等待 Go 后端接入</span></div></div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div><span className="topbar-caption">任务 4 · 多主体协同决策</span><h1>{pageTitles[location.pathname] ?? '源网荷储协同仿真平台'}</h1></div>
          <div className="topbar-actions">
            <Tag color="cyan">前端原型</Tag>
            <Tooltip title="系统设置"><Button aria-label="系统设置" icon={<Settings size={17} />} /></Tooltip>
            <Button type="primary" icon={<Plus size={17} />} onClick={() => navigate('/new')}>新建仿真</Button>
            <div className="user-chip"><Avatar size={30}>管</Avatar><span>项目管理员</span></div>
          </div>
        </header>
        <main className="content-area"><Outlet /></main>
      </div>
    </div>
  )
}
