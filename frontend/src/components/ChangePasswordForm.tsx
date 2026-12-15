import { Alert, Button, Form, Input } from 'antd'
import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { passwordRules } from '../access'
import { api, ApiError, type Account } from '../api'

type PasswordForm = { currentPassword: string; newPassword: string; confirmPassword: string }
type PasswordAction = 'save' | 'logout'

export function ChangePasswordForm({ onChanged, onLogout }: {
  onChanged: (account: Account) => void
  onLogout?: () => Promise<void>
}) {
  const [form] = Form.useForm<PasswordForm>()
  const [busy, setBusy] = useState<PasswordAction | null>(null)
  const [error, setError] = useState('')

  async function submit({ currentPassword, newPassword }: PasswordForm) {
    setBusy('save')
    setError('')
    try {
      const account = await api.changePassword(currentPassword, newPassword)
      form.resetFields()
      onChanged(account)
    } catch (error) {
      setError(error instanceof ApiError ? error.message : '修改密码失败，请稍后重试')
    } finally { setBusy(null) }
  }

  async function logout() {
    if (!onLogout) return
    setBusy('logout')
    setError('')
    try { await onLogout() }
    catch { setError('退出登录失败，请重试') }
    finally { setBusy(null) }
  }

  return (
    <Form<PasswordForm> form={form} name="change-password" layout="vertical" requiredMark={false}
      disabled={busy !== null} onFinish={submit}>
      <Form.Item name="currentPassword" label="当前密码" rules={[{ required: true, message: '请输入当前密码' }]}>
        <Input.Password autoComplete="current-password" placeholder="输入当前密码" />
      </Form.Item>
      <Form.Item name="newPassword" label="新密码" rules={passwordRules}>
        <Input.Password autoComplete="new-password" placeholder="至少 15 个字符" />
      </Form.Item>
      <Form.Item name="confirmPassword" label="确认新密码" dependencies={['newPassword']} rules={[
        { required: true, message: '请再次输入新密码' },
        ({ getFieldValue }) => ({ validator: (_, value) => !value || value === getFieldValue('newPassword')
          ? Promise.resolve() : Promise.reject(new Error('两次密码输入不一致')) }),
      ]}>
        <Input.Password autoComplete="new-password" placeholder="再次输入新密码" />
      </Form.Item>
      {error && <Form.Item><Alert type="error" title={error} showIcon /></Form.Item>}
      <div className="action-row">
        <Button type="primary" htmlType="submit" loading={busy === 'save'}>保存新密码</Button>
        {onLogout && <Button icon={<LogOut size={16} aria-hidden="true" />} loading={busy === 'logout'} onClick={() => void logout()}>
          退出登录
        </Button>}
      </div>
    </Form>
  )
}
