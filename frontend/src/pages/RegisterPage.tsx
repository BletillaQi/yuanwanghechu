import { Alert, Button, Form, Input } from 'antd'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { displayNameRules, passwordRules, usernameRules } from '../access'
import { api, ApiError, type RegistrationInput } from '../api'

type RegistrationForm = RegistrationInput & { confirmPassword: string }

export function RegisterPage() {
  const { state } = useLocation()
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

  return <main className="login-screen">
    <div className="login-content">
      <div className="login-brand"><span className="brand-mark">源</span><div><strong>源网荷储</strong><span>协同仿真平台</span></div></div>
      <section className="login-panel" aria-labelledby="registration-title">
        <div className="login-heading">
          <h1 id="registration-title">账号注册</h1>
          {!submitted && <p>管理员审核通过后，即可登录平台。</p>}
        </div>
        {submitted ? <Alert type="success" showIcon title="注册申请已提交"
          description="管理员启用账号后，即可使用你设置的账号和密码登录。" /> :
          <Form<RegistrationForm> form={form} layout="vertical" requiredMark={false} disabled={saving}
            onFinish={(values) => void register(values)}>
            <Form.Item name="username" label="账号" rules={usernameRules}>
              <Input maxLength={32} autoComplete="username" autoCapitalize="none" />
            </Form.Item>
            <Form.Item name="displayName" label="姓名" rules={displayNameRules}>
              <Input maxLength={32} autoComplete="name" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={passwordRules}>
              <Input.Password autoComplete="new-password" placeholder="至少 15 个字符" />
            </Form.Item>
            <Form.Item name="confirmPassword" label="确认密码" dependencies={['password']} rules={[
              { required: true, message: '请再次输入密码' },
              ({ getFieldValue }) => ({ validator: (_, value) => !value || value === getFieldValue('password')
                ? Promise.resolve() : Promise.reject(new Error('两次密码输入不一致')) }),
            ]}>
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            {error && <Form.Item><Alert type="error" title={error} showIcon /></Form.Item>}
            <Button type="primary" htmlType="submit" size="large" loading={saving} block>提交注册申请</Button>
          </Form>}
      </section>
      <p className="login-footnote"><Link to="/login" state={state}>返回登录</Link></p>
    </div>
  </main>
}
