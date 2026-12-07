import { Navigate, Route, Routes } from 'react-router-dom'
import { useState } from 'react'
import { AppShell } from './components/AppShell'
import { EvaluationResultsPage } from './pages/EvaluationResultsPage'
import { LoginPage } from './pages/LoginPage'
import { ModelControlPage } from './pages/ModelControlPage'
import { SimulationSetupPage } from './pages/SimulationSetupPage'
import { ReportCenterPage } from './pages/ReportCenterPage'
import { RunMonitorPage } from './pages/RunMonitorPage'
import { UserManagementPage } from './pages/UserManagementPage'
import { SceneWorkspacePage } from './pages/SceneWorkspacePage'

function App() {
  const [demoSession, setDemoSession] = useState(false)

  return (
    <Routes>
      <Route path="login" element={<LoginPage onEnterDemo={() => setDemoSession(true)} />} />
      <Route element={demoSession ? <AppShell onExitDemo={() => setDemoSession(false)} /> : <Navigate to="/login" replace />}>
        <Route index element={<Navigate to="/scenes/offshore/data" replace />} />
        <Route path="scenes/vpp/data-configuration" element={<Navigate to="/scenes/vpp/policy#scene-config" replace />} />
        <Route path="scenes/:sceneId/:section" element={<SceneWorkspacePage />} />
        <Route path="new" element={<SimulationSetupPage />} />
        <Route path="running" element={<RunMonitorPage />} />
        <Route path="evaluation" element={<EvaluationResultsPage />} />
        <Route path="reports" element={<ReportCenterPage />} />
        <Route path="users" element={<UserManagementPage />} />
        <Route path="policy" element={<Navigate to="/new" replace />} />
        <Route path="models" element={<ModelControlPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default App
