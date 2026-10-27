import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { EvaluationPage } from './pages/EvaluationPage'
import { NewSimulationPage } from './pages/NewSimulationPage'
import { ReportsPage } from './pages/ReportsPage'
import { SimulationPage } from './pages/SimulationPage'

function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="new" element={<NewSimulationPage />} />
        <Route path="running" element={<SimulationPage />} />
        <Route path="evaluation" element={<EvaluationPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default App
