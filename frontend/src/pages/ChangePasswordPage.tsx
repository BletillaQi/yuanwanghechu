import { Alert, Button, Form, Input } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { passwordRules } from '../access'
import { api, type Account } from '../api'

type PasswordForm = { currentPassword: string; newPassword: string; confirm: string }

export function ChangePasswordPage({ account, onChanged, onLogout }: {
  account: Account
  onChanged: (account: Account) => void
  onLogout: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit({ currentPassword, newPassword }: PasswordForm) {
    setBusy(true)
    setError('')
    try { onChanged(await api.changePassword(currentPassword, newPassword)) }
    catch (error) { setError(error instanceof Error ? error.message : '修改密码失败') }
    finally { setBusy(false) }
  }

  async function logout() {
    setBusy(true)
    setError('')
    try { await onLogout() }
    catch (error) { setError(error instanceof Error ? error.message : '退出失败') }
    finally { setBusy(false) }
  }

  return <main className="login-screen"><div className="login-content"><section className="login-panel" aria-labelledby="password-title">
    <div className="login-heading"><span>{account.displayName}</span><h1 id="password-title">修改密码</h1>
      {account.mustChangePassword && <p>请先更换临时密码，再进入平台。</p>}
    </div>
    <Form<PasswordForm> layout="vertical" onFinish={(values) => void submit(values)} requiredMark={false} disabled={busy}>
      <Form.Item name="currentPassword" label="当前密码" rules={[{ required: true, message: '请输入当前密码' }]}>
        <Input.Password autoComplete="current-password" />
      </Form.Item>
      <Form.Item name="newPassword" label="新密码" rules={passwordRules}>
        <Input.Password autoComplete="new-password" placeholder="至少 15 个字符" />
      </Form.Item>
      <Form.Item name="confirm" label="确认新密码" dependencies={['newPassword']} rules={[
        { required: true, message: '请再次输入新密码' },
        ({ getFieldValue }) => ({ validator: (_, value) => !value || value === getFieldValue('newPassword')
          ? Promise.resolve() : Promise.reject(new Error('两次密码输入不一致')) }),
      ]}>
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      {error && <Form.Item><Alert type="error" title={error} showIcon /></Form.Item>}
      <Button type="primary" htmlType="submit" loading={busy} block>保存新密码</Button>
    </Form>
    <div className="password-actions">
      {account.mustChangePassword ? <Button type="link" disabled={busy} onClick={() => void logout()}>退出登录</Button> : <Link to="/">返回平台</Link>}
    </div>
  </section></div></main>
}
