import { Navigate, Route, Routes, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { Spin } from 'antd'
import { useEffect, useState } from 'react'
import { AccountContext } from './access'
import { api, ApiError, sessionExpiredEvent, type Account, type AdminSetupStatus } from './api'
import { AppShell } from './components/AppShell'
import { AccountPage } from './pages/AccountPage'
import { AdminSetupPage } from './pages/AdminSetupPage'
import { EvaluationResultsPage } from './pages/EvaluationResultsPage'
import { LoginPage } from './pages/LoginPage'
import { TemporaryPasswordPage } from './pages/TemporaryPasswordPage'
import { ModelControlPage } from './pages/ModelControlPage'
import { SimulationSetupPage } from './pages/SimulationSetupPage'
import { ReportCenterPage } from './pages/ReportCenterPage'
import { RegisterPage } from './pages/RegisterPage'
import { RunMonitorPage } from './pages/RunMonitorPage'
import { UserManagementPage } from './pages/UserManagementPage'
import { SceneWorkspacePage } from './pages/SceneWorkspacePage'

function App() {
  const [account, setAccount] = useState<Account | null | undefined>()
  const [sessionError, setSessionError] = useState('')
  const [initialSetup, setInitialSetup] = useState<AdminSetupStatus | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const requestedPath = location.state?.from
  const requestedReturnPath = typeof requestedPath === 'string' && requestedPath.startsWith('/') &&
    !requestedPath.startsWith('//') && !requestedPath.includes('\\') ? requestedPath : undefined
  const returnPath = requestedReturnPath ?? '/'
  const currentPath = location.pathname + location.search + location.hash
  const isPasswordSetup = useMatch('/change-password') !== null
  const isAdminSetup = useMatch('/setup') !== null

  useEffect(() => {
    const controller = new AbortController()
    const expire = () => { setSessionError('会话已失效，请重新登录'); setAccount(null) }
    window.addEventListener(sessionExpiredEvent, expire)
    void api.session(controller.signal).then((user) => {
      if (!controller.signal.aborted) setAccount(user)
    }).catch(async (error) => {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        const setup = await api.setupStatus(controller.signal).catch(() => null)
        if (controller.signal.aborted) return
        setInitialSetup(setup)
      } else {
        setSessionError('无法连接账号服务，请稍后重试')
      }
      setAccount(null)
    })
    return () => { controller.abort(); window.removeEventListener(sessionExpiredEvent, expire) }
  }, [])

  function onLogin(user: Account) {
    setSessionError('')
    setInitialSetup(null)
    setAccount(user)
  }

  async function logout() {
    await api.logout()
    setSessionError('')
    setAccount(null)
    navigate('/login', { replace: true })
  }

  if (account === undefined) return <main className="session-loading"><Spin size="large" aria-label="正在检查登录状态" /></main>
  if (!account) {
    if (initialSetup?.required) {
      if (isAdminSetup) return <AdminSetupPage available={initialSetup.available} onCreated={onLogin} onAlreadyCreated={() => setInitialSetup(null)} />
      const from = ['/login', '/register'].includes(location.pathname) ? returnPath : currentPath
      return <Navigate to="/setup" state={{ from }} replace />
    }
    if (location.pathname === '/register') return <RegisterPage />
    const from = isPasswordSetup ? requestedReturnPath ?? '/account' : isAdminSetup ? returnPath : currentPath
    return location.pathname === '/login'
      ? <LoginPage onLogin={onLogin} sessionError={sessionError} />
      : <Navigate to="/login" state={{ from }} replace />
  }
  if (account.mustChangePassword) {
    if (isPasswordSetup) {
      return <TemporaryPasswordPage onChanged={setAccount} onLogout={logout} />
    }
    return <Navigate to="/change-password" replace state={{ from: location.pathname === '/login' ? returnPath : currentPath }} />
  }

  return <AccountContext.Provider value={account}>
    <Routes>
      <Route path="login" element={<Navigate to={returnPath} replace />} />
      <Route path="setup" element={<Navigate to={returnPath} replace />} />
      <Route path="register" element={<Navigate to="/" replace />} />
      <Route path="change-password" element={<Navigate to={requestedReturnPath ?? '/account'} replace />} />
      <Route element={<AppShell account={account} onLogout={logout} />}>
        <Route index element={<Navigate to="/scenes/offshore/data" replace />} />
        <Route path="account" element={<AccountPage account={account} onAccountUpdated={setAccount} />} />
        <Route path="scenes/vpp/data-configuration" element={<Navigate to="/scenes/vpp/policy#scene-config" replace />} />
        <Route path="scenes/:sceneId/:section" element={<SceneWorkspacePage />} />
        <Route path="new" element={<SimulationSetupPage />} />
        <Route path="running" element={<RunMonitorPage />} />
        <Route path="evaluation" element={<EvaluationResultsPage />} />
        <Route path="reports" element={<ReportCenterPage />} />
        <Route path="users" element={account.role === 'admin' ? <UserManagementPage onAccountUpdated={setAccount} /> : <Navigate to="/" replace />} />
        <Route path="policy" element={<Navigate to="/new" replace />} />
        <Route path="models" element={<ModelControlPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  </AccountContext.Provider>
}

export default App
