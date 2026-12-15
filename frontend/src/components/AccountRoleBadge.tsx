import { roleLabels } from '../access'
import type { AccountRole } from '../api'

export function AccountRoleBadge({ role }: { role: AccountRole }) {
  return <span className="account-role-badge" data-role={role}>{roleLabels[role]}</span>
}
