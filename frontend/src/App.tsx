import { Navigate, Route, Routes } from 'react-router-dom'
import { useState } from 'react'
import { AppShell } from './components/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { EvaluationPage } from './pages/EvaluationPage'
import { LoginPage } from './pages/LoginPage'
import { ModelControlPage } from './pages/ModelControlPage'
import { NewSimulationPage } from './pages/NewSimulationPage'
import { PolicyWorkbenchPage } from './pages/PolicyWorkbenchPage'
import { ReportsPage } from './pages/ReportsPage'
import { SimulationPage } from './pages/SimulationPage'
import { UserManagementPage } from './pages/UserManagementPage'
import { SceneWorkspacePage } from './pages/SceneWorkspacePage'

function App() {
  const [demoSession, setDemoSession] = useState(false)

  return (
    <Routes>
      <Route path="login" element={<LoginPage onEnterDemo={() => setDemoSession(true)} />} />
      <Route element={demoSession ? <AppShell onExitDemo={() => setDemoSession(false)} /> : <Navigate to="/login" replace />}>
        <Route index element={<Navigate to="/scenes/offshore/evaluation" replace />} />
        <Route path="scenes/:sceneId/:section" element={<SceneWorkspacePage />} />
        <Route path="overview" element={<DashboardPage />} />
        <Route path="new" element={<NewSimulationPage />} />
        <Route path="running" element={<SimulationPage />} />
        <Route path="evaluation" element={<EvaluationPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="users" element={<UserManagementPage />} />
        <Route path="policy" element={<PolicyWorkbenchPage />} />
        <Route path="models" element={<ModelControlPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default App
