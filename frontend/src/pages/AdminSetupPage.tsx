import { Alert, Button, Form, Input } from 'antd'
import { IdCard, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { displayNameRules, passwordRules, usernameRules } from '../access'
import { api, ApiError, type Account, type RegistrationInput } from '../api'
import { AccountAccessLayout } from '../components/AccountAccessLayout'

type SetupForm = RegistrationInput & { confirmPassword: string }

export function AdminSetupPage({ available, onCreated, onAlreadyCreated }: {
  available: boolean
  onCreated: (account: Account) => void
  onAlreadyCreated: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function create({ username, displayName, password }: SetupForm) {
    setSaving(true)
    setError('')
    try {
      onCreated(await api.completeSetup({ username, displayName, password }))
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) onAlreadyCreated()
      else setError(failure instanceof ApiError ? failure.message : '无法创建管理员，请稍后重试')
    } finally { setSaving(false) }
  }

  if (!available) {
    return <AccountAccessLayout title="等待首次设置"
      description="请由部署人员从服务器本机打开管理员设置入口。管理员创建完成后即可登录。">
      <Button size="large" block onClick={() => window.location.reload()}>重新检查</Button>
    </AccountAccessLayout>
  }

  return (
    <AccountAccessLayout title="创建首个管理员" description="设置平台管理员账号，完成后直接登录。">
      <Form<SetupForm> name="admin-setup" layout="vertical" size="large" requiredMark={false} disabled={saving}
        initialValues={{ username: 'admin', displayName: '平台管理员' }} onFinish={create}>
        <Form.Item name="username" label="账号" rules={usernameRules}>
          <Input prefix={<UserRound size={16} aria-hidden="true" />} placeholder="输入账号" maxLength={32}
            autoComplete="username" autoCapitalize="none" />
        </Form.Item>
        <Form.Item name="displayName" label="姓名" rules={displayNameRules}>
          <Input prefix={<IdCard size={16} aria-hidden="true" />} placeholder="输入显示名称" maxLength={32} autoComplete="name" />
        </Form.Item>
        <Form.Item name="password" label="密码" rules={passwordRules}>
          <Input.Password prefix={<LockKeyhole size={16} aria-hidden="true" />} placeholder="至少 15 个字符" autoComplete="new-password" />
        </Form.Item>
        <Form.Item name="confirmPassword" label="确认密码" dependencies={['password']} rules={[
          { required: true, message: '请再次输入密码' },
          ({ getFieldValue }) => ({ validator: (_, value) => !value || value === getFieldValue('password')
            ? Promise.resolve() : Promise.reject(new Error('两次密码输入不一致')) }),
        ]}>
          <Input.Password prefix={<LockKeyhole size={16} aria-hidden="true" />} placeholder="再次输入密码" autoComplete="new-password" />
        </Form.Item>
        {error && <Form.Item><Alert type="error" title={error} showIcon /></Form.Item>}
        <Button type="primary" htmlType="submit" icon={<ShieldCheck size={17} aria-hidden="true" />} loading={saving} block>
          创建并登录
        </Button>
      </Form>
    </AccountAccessLayout>
  )
}
