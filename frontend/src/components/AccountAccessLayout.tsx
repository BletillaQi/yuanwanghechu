import { Button } from 'antd'
import { useId, type ReactNode } from 'react'
import { useHref, useLinkClickHandler, useLocation } from 'react-router-dom'

type AccessAction = { to: string; label: string; icon: ReactNode }

function AccountAccessLink({ to, label, icon }: AccessAction) {
  const { state } = useLocation()
  const href = useHref(to)
  const onClick = useLinkClickHandler(to, { state })

  return <Button href={href} onClick={onClick} icon={icon} size="large" block>{label}</Button>
}

export function AccountAccessLayout({ title, description, secondaryAction, extraAction, children }: {
  title: string
  description?: string
  secondaryAction?: AccessAction
  extraAction?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()

  return (
    <main className="login-screen">
      <div className="login-content">
        <div className="login-brand"><span className="brand-mark">源</span><div><strong>源网荷储</strong><span>协同仿真平台</span></div></div>
        <section className="login-panel" aria-labelledby={titleId}>
          <div className="login-heading">
            <span>系统访问</span>
            <h1 id={titleId}>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {children}
          {(secondaryAction || extraAction) && <div className="login-actions">
            {secondaryAction && <AccountAccessLink {...secondaryAction} />}
            {extraAction}
          </div>}
        </section>
      </div>
    </main>
  )
}
