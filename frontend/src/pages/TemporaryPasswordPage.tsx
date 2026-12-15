import { Alert } from 'antd'
import { Waves } from 'lucide-react'
import type { Account } from '../api'
import { ChangePasswordForm } from '../components/ChangePasswordForm'

export function TemporaryPasswordPage({ onChanged, onLogout }: {
  onChanged: (account: Account) => void
  onLogout: () => Promise<void>
}) {
  return (
    <>
      <header className="topbar scene-topbar">
        <div className="topbar-brand"><span className="brand-mark"><Waves size={21} aria-hidden="true" /></span><strong>源网荷储协同仿真</strong></div>
      </header>
      <main className="content-area temporary-password-page">
        <div className="utility-heading"><h1>更换临时密码</h1></div>
        <section className="panel" aria-label="设置新密码">
          <Alert className="temporary-password-notice" type="info" showIcon title="请更换临时密码后再进入平台。" />
          <ChangePasswordForm onChanged={onChanged} onLogout={onLogout} />
        </section>
      </main>
    </>
  )
}
