import { Descriptions, Tag, message } from 'antd'
import { roleColors, roleLabels } from '../access'
import type { Account } from '../api'
import { ChangePasswordForm } from '../components/ChangePasswordForm'

export function AccountPage({ account, onAccountUpdated }: {
  account: Account
  onAccountUpdated: (account: Account) => void
}) {
  const [messageApi, contextHolder] = message.useMessage()

  function onPasswordChanged(updated: Account) {
    onAccountUpdated(updated)
    messageApi.success('密码已更新')
  }

  return (
    <div className="page-stack account-page">
      {contextHolder}
      <section className="panel account-profile" aria-labelledby="account-profile-title">
        <h2 id="account-profile-title" className="account-panel-title">账号信息</h2>
        <Descriptions column={1} size="small" colon={false} items={[
          { key: 'username', label: '账号', children: account.username },
          { key: 'displayName', label: '姓名', children: account.displayName },
          { key: 'role', label: '角色', children: <Tag color={roleColors[account.role]}>{roleLabels[account.role]}</Tag> },
        ]} />
      </section>
      <section className="panel" aria-labelledby="account-password-title">
        <h2 id="account-password-title" className="account-panel-title">修改密码</h2>
        <ChangePasswordForm onChanged={onPasswordChanged} />
      </section>
    </div>
  )
}
