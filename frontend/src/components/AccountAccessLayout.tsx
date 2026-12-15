import { Button } from 'antd'
import { useId, type ReactNode } from 'react'
import { useHref, useLinkClickHandler, useLocation } from 'react-router-dom'

export function AccountAccessLayout({ title, description, secondaryAction, extraAction, children }: {
  title: string
  description?: string
  secondaryAction: { to: string; label: string; icon: ReactNode }
  extraAction?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()
  const { state } = useLocation()
  const actionHref = useHref(secondaryAction.to)
  const onActionClick = useLinkClickHandler(secondaryAction.to, { state })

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
          <div className="login-actions">
            <Button href={actionHref} onClick={onActionClick} icon={secondaryAction.icon} size="large" block>
              {secondaryAction.label}
            </Button>
            {extraAction}
          </div>
        </section>
      </div>
    </main>
  )
}
