import { Alert, Button, Form, Input } from 'antd'
import { LockKeyhole, LogIn, UserRound, UserRoundPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Account } from '../api'
import { AccountAccessLayout } from '../components/AccountAccessLayout'

type Credentials = { username: string; password: string }
type LoginMethod = 'password' | 'development'

export function LoginPage({ onLogin, sessionError }: { onLogin: (account: Account) => void; sessionError: string }) {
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
    <AccountAccessLayout title="账号登录"
      secondaryAction={{ to: '/register', label: '注册账号', icon: <UserRoundPlus size={17} aria-hidden="true" /> }}
      extraAction={import.meta.env.DEV && localDev && <Button block size="large"
        disabled={busy === 'password'} loading={busy === 'development'}
        onClick={() => void signIn('development', localSignIn)}>本地开发进入</Button>}>
      <Form<Credentials> layout="vertical" size="large" requiredMark={false} disabled={busy !== null}
        onFinish={({ username, password }) => void signIn('password', () => api.login(username, password))}>
        <Form.Item label="账号" name="username" rules={[{ required: true, message: '请输入账号' }]}>
          <Input prefix={<UserRound size={16} aria-hidden="true" />} placeholder="输入账号" autoComplete="username" />
        </Form.Item>
        <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
          <Input.Password prefix={<LockKeyhole size={16} aria-hidden="true" />} placeholder="输入密码" autoComplete="current-password" />
        </Form.Item>
        {(error || sessionError) && <Form.Item><Alert type="error" title={error || sessionError} showIcon /></Form.Item>}
        <Button type="primary" htmlType="submit" icon={<LogIn size={17} aria-hidden="true" />} block loading={busy === 'password'}>登录</Button>
      </Form>
    </AccountAccessLayout>
  )
}
