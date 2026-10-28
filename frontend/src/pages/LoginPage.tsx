import { Button, Form, Input } from 'antd'
import { ArrowRight, LockKeyhole, LogIn, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export function LoginPage({ onEnterDemo }: { onEnterDemo: () => void }) {
  const navigate = useNavigate()
  return (
    <main className="login-screen">
      <div className="login-content">
        <div className="login-brand"><span className="brand-mark">源</span><div><strong>源网荷储</strong><span>协同仿真平台</span></div></div>
        <section className="login-panel" aria-labelledby="login-title">
          <div className="login-heading"><span>系统访问</span><h1 id="login-title">账号登录</h1></div>
          <Form layout="vertical" requiredMark={false}>
            <Form.Item label="账号" name="username" rules={[{ required: true, message: '请输入账号' }]}>
              <Input prefix={<UserRound size={16} />} placeholder="输入账号" autoComplete="username" size="large" />
            </Form.Item>
            <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password prefix={<LockKeyhole size={16} />} placeholder="输入密码" autoComplete="current-password" size="large" />
            </Form.Item>
            <Button type="primary" htmlType="submit" icon={<LogIn size={17} />} size="large" block disabled>登录</Button>
          </Form>
          <div className="login-demo">
            <Button block icon={<ArrowRight size={16} />} iconPlacement="end" onClick={() => { onEnterDemo(); navigate('/') }}>访客进入</Button>
          </div>
        </section>
        <p className="login-footnote">账号由平台管理员创建；不开放自助注册。</p>
      </div>
    </main>
  )
}
