import { Alert, Button, Form, Input } from 'antd'
import { LockKeyhole, LogIn, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, type Account } from '../api'

type Credentials = { username: string; password: string }
type LoginMethod = 'password' | 'development'

export function LoginPage({ onLogin, sessionError }: { onLogin: (account: Account) => void; sessionError: string }) {
  const { state } = useLocation()
  const [busy, setBusy] = useState<LoginMethod | null>(null)
  const [error, setError] = useState('')
  const [localDev, setLocalDev] = useState(false)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const controller = new AbortController()
    void fetch('/__local-dev/session', { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setLocalDev(response.status === 204) })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  async function signIn(method: LoginMethod, request: () => Promise<Account>) {
    setBusy(method)
    setError('')
    try { onLogin(await request()) }
    catch (error) { setError(error instanceof Error ? error.message : '无法连接账号服务') }
    finally { setBusy(null) }
  }

  async function localSignIn(): Promise<Account> {
    const response = await fetch('/__local-dev/session', { method: 'POST' })
    if (!response.ok) throw new Error('本地开发入口暂时不可用，请检查本地账号和后端')
    return response.json() as Promise<Account>
  }
  return (
    <main className="login-screen">
      <div className="login-content">
        <div className="login-brand"><span className="brand-mark">源</span><div><strong>源网荷储</strong><span>协同仿真平台</span></div></div>
        <section className="login-panel" aria-labelledby="login-title">
          <div className="login-heading"><span>系统访问</span><h1 id="login-title">账号登录</h1></div>
          <Form<Credentials> layout="vertical" requiredMark={false} disabled={busy !== null}
            onFinish={({ username, password }) => void signIn('password', () => api.login(username, password))}>
            <Form.Item label="账号" name="username" rules={[{ required: true, message: '请输入账号' }]}>
              <Input prefix={<UserRound size={16} />} placeholder="输入账号" autoComplete="username" size="large" />
            </Form.Item>
            <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password prefix={<LockKeyhole size={16} />} placeholder="输入密码" autoComplete="current-password" size="large" />
            </Form.Item>
            {(error || sessionError) && <Form.Item><Alert type="error" title={error || sessionError} showIcon /></Form.Item>}
            <Button type="primary" htmlType="submit" icon={<LogIn size={17} />} size="large" block loading={busy === 'password'}>登录</Button>
          </Form>
          {import.meta.env.DEV && localDev && <Button className="local-development-login" block size="large"
            disabled={busy === 'password'} loading={busy === 'development'}
            onClick={() => void signIn('development', localSignIn)}>本地开发进入</Button>}
        </section>
        <p className="login-footnote"><Link to="/register" state={state}>注册账号</Link></p>
      </div>
    </main>
  )
}
