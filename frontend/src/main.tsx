import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{ token: { colorPrimary: '#6366f1', colorInfo: '#818cf8', colorText: '#1e293b', colorBgLayout: '#f8fafc', colorSuccess: '#3d8b63', colorWarning: '#d68b22', colorError: '#c94848', borderRadius: 6, fontFamily: 'Inter, "Microsoft YaHei", "PingFang SC", sans-serif' } }}
    >
      <BrowserRouter><App /></BrowserRouter>
    </ConfigProvider>
  </StrictMode>,
)
