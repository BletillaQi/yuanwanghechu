import { Alert, Button, Form, Input } from 'antd'
import { ArrowLeft, IdCard, LockKeyhole, UserRound, UserRoundPlus } from 'lucide-react'
import { useState } from 'react'
import { displayNameRules, passwordRules, usernameRules } from '../access'
import { api, ApiError, type RegistrationInput } from '../api'
import { AccountAccessLayout } from '../components/AccountAccessLayout'

type RegistrationForm = RegistrationInput & { confirmPassword: string }

export function RegisterPage() {
  const [form] = Form.useForm<RegistrationForm>()
  const [saving, setSaving] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  async function register({ username, displayName, password }: RegistrationForm) {
    setSaving(true)
    setError('')
    try {
      await api.register({ username, displayName, password })
      form.resetFields()
      setSubmitted(true)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        form.setFields([{ name: 'username', errors: [error.message] }])
      } else {
        setError(error instanceof ApiError ? error.message : '无法提交注册申请，请稍后重试')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <AccountAccessLayout title="账号注册" description={submitted ? undefined : '管理员审核通过后，即可登录平台。'}
      secondaryAction={{ to: '/login', label: '返回登录', icon: <ArrowLeft size={17} aria-hidden="true" /> }}>
      {submitted ? <Alert type="success" showIcon title="注册申请已提交"
        description="管理员审核通过后，即可使用你设置的账号和密码登录。" /> :
        <Form<RegistrationForm> form={form} layout="vertical" size="large" requiredMark={false} disabled={saving}
          onFinish={(values) => void register(values)}>
          <Form.Item name="username" label="账号" rules={usernameRules}>
            <Input prefix={<UserRound size={16} aria-hidden="true" />} placeholder="输入账号"
              maxLength={32} autoComplete="username" autoCapitalize="none" />
          </Form.Item>
          <Form.Item name="displayName" label="姓名" rules={displayNameRules}>
            <Input prefix={<IdCard size={16} aria-hidden="true" />} placeholder="输入姓名" maxLength={32} autoComplete="name" />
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
          <Button type="primary" htmlType="submit" icon={<UserRoundPlus size={17} aria-hidden="true" />} loading={saving} block>提交注册申请</Button>
        </Form>}
    </AccountAccessLayout>
  )
}
