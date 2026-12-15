import { Alert, Button, Form, Input, Modal, Popconfirm, Popover, Select, Space, Switch, Table, Tag, message } from 'antd'
import { Check, Info, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { displayNameRules, passwordRules, roleLabels, useAccount, usernameRules } from '../access'
import { api, ApiError, type Account, type AccountInput, type AccountRole } from '../api'
import { AccountRoleBadge } from '../components/AccountRoleBadge'

const roleOptions = (Object.keys(roleLabels) as AccountRole[]).map((value) => ({ value, label: roleLabels[value] }))
const roleSelectedIcon = <Check size={14} aria-hidden="true" />
type RoleOption = (typeof roleOptions)[number]
const roleDescriptions = {
  admin: '管理用户、创建场景、运行推演和查看自己的报告',
  researcher: '创建场景、运行推演和查看自己的报告',
}
type UserFormValues = Omit<AccountInput, 'role'> & { role?: AccountRole }

function renderRoleLabel({ value, label }: { value: unknown; label?: ReactNode }) {
  return value === 'admin' || value === 'researcher' ? <AccountRoleBadge role={value} /> : label
}

function renderRoleOption({ data }: { data: RoleOption }) {
  return <AccountRoleBadge role={data.value} />
}

function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : '无法连接账号服务，请稍后重试'
}

export function UserManagementPage({ onAccountUpdated }: { onAccountUpdated: (account: Account) => void }) {
  const currentAccount = useAccount()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [editing, setEditing] = useState<Account | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [form] = Form.useForm<UserFormValues>()
  const selectedRole = Form.useWatch('role', form)
  const [messageApi, contextHolder] = message.useMessage()

  useEffect(() => {
    const controller = new AbortController()
    void api.users(controller.signal).then((users) => {
      if (!controller.signal.aborted) setAccounts(users)
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(errorMessage(error))
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [loadAttempt])

  function retry() {
    setLoading(true)
    setLoadError('')
    setLoadAttempt((attempt) => attempt + 1)
  }

  function openEditor(account: Account | null) {
    setEditing(account)
    form.resetFields()
    if (account) form.setFieldsValue({ username: account.username, displayName: account.displayName })
    setModalOpen(true)
  }

  function replaceAccount(account: Account) {
    setAccounts((items) => items.map((item) => item.id === account.id ? account : item))
    if (account.id === currentAccount?.id) onAccountUpdated(account)
  }

  async function saveAccount({ username, displayName, password, role }: UserFormValues) {
    setSaving(true)
    try {
      const input = { username: username.trim(), displayName: displayName.trim(), password }
      if (editing) replaceAccount(await api.updateUser(editing.id, input))
      else {
        if (!role) return
        const account = await api.createUser({ ...input, role })
        setAccounts((items) => [...items, account])
      }
      form.resetFields()
      setModalOpen(false)
      messageApi.success(editing ? '用户已更新' : '用户已添加')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) form.setFields([{ name: 'username', errors: [error.message] }])
      else messageApi.error(errorMessage(error))
    } finally { setSaving(false) }
  }

  async function changeRole(account: Account, role: AccountRole) {
    setSaving(true)
    try {
      replaceAccount(await api.updateUser(account.id, { role }))
      messageApi.success('角色已更新')
    } catch (error) { messageApi.error(errorMessage(error)) }
    finally { setSaving(false) }
  }

  async function setActive(account: Account, active: boolean) {
    setSaving(true)
    try {
      replaceAccount(await api.updateUser(account.id, { active }))
      messageApi.success(account.pendingApproval ? '注册申请已通过' : active ? '用户已启用' : '用户已停用')
    } catch (error) { messageApi.error(errorMessage(error)) }
    finally { setSaving(false) }
  }

  async function deleteAccount(id: number) {
    setSaving(true)
    try {
      await api.deleteUser(id)
      setAccounts((items) => items.filter((item) => item.id !== id))
      messageApi.success('用户已删除')
    } catch (error) { messageApi.error(errorMessage(error)) }
    finally { setSaving(false) }
  }

  const search = query.trim().toLowerCase()
  const pendingCount = accounts.filter(({ pendingApproval }) => pendingApproval).length
  const visibleAccounts = accounts.filter(({ username, displayName, role, pendingApproval }) =>
    [username, displayName, roleLabels[role], pendingApproval ? '待审核' : ''].some((value) => value.toLowerCase().includes(search)))
    .sort((a, b) => Number(b.pendingApproval) - Number(a.pendingApproval))
  const editingSelf = editing !== null && editing.id === currentAccount?.id

  return (
    <div className="page-stack access-page">
      {contextHolder}
      <div className="access-heading"><div><span>系统管理 / 账号与角色</span><h2>用户管理</h2></div>
        <Button type="primary" icon={<Plus size={16} />} disabled={loading || saving || !!loadError} onClick={() => openEditor(null)}>新增用户</Button>
      </div>
      <section className="access-section" aria-label="用户列表">
        <div className="access-toolbar"><div><h3>用户列表</h3><span>共 {accounts.length} 个用户{pendingCount > 0 && ` · 待审核 ${pendingCount} 个`}</span></div>
          <Input prefix={<Search size={16} />} placeholder="搜索账号、姓名、角色或待审核" allowClear value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        {loadError ? <Alert type="error" title={loadError} showIcon action={<Button onClick={retry}>重试</Button>} /> :
          <Table<Account> rowKey="id" dataSource={visibleAccounts} loading={loading} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 730 }} columns={[
            { title: '账号', dataIndex: 'username', key: 'username', render: (value: string) => <strong>{value}</strong> },
            { title: '姓名', dataIndex: 'displayName', key: 'displayName' },
            { title: <Space size={4}>角色
              <Popover trigger="click" placement="bottomLeft" title="角色权限说明" content={
                <dl className="role-help">
                  {roleOptions.map(({ value, label }) => <div key={value}><dt>{label}</dt><dd>{roleDescriptions[value]}</dd></div>)}
                </dl>
              }>
                <Button type="text" size="small" aria-label="角色权限说明" icon={<Info size={15} aria-hidden="true" />} />
              </Popover>
            </Space>, key: 'role', render: (_, account) => account.id === currentAccount?.id
              ? <span className="account-role-value"><AccountRoleBadge role={account.role} /></span>
              : <Select<AccountRole, RoleOption> className="account-role-select" size="small" variant="borderless" options={roleOptions}
                value={account.role} labelRender={renderRoleLabel} optionRender={renderRoleOption}
                menuItemSelectedIcon={roleSelectedIcon} aria-label={`${account.username} 的角色`} disabled={saving}
                onChange={(role) => void changeRole(account, role)} /> },
            { title: '状态', key: 'active', render: (_, account) => account.pendingApproval ? <Tag color="warning">待审核</Tag> : <Switch size="small" checked={account.active}
              aria-label={'启用账号 ' + account.username} disabled={saving || account.id === currentAccount?.id}
              checkedChildren="启用" unCheckedChildren="停用" onChange={(active) => void setActive(account, active)} /> },
            { title: '操作', key: 'actions', render: (_, account) => <Space size="small">
              {account.pendingApproval && <Popconfirm title="通过此注册申请？" description="用户将按当前角色获得登录权限。"
                onConfirm={() => setActive(account, true)} okText="通过" cancelText="取消">
                <Button type="text" size="small" disabled={saving} icon={<Check size={15} aria-hidden="true" />}>通过并启用</Button>
              </Popconfirm>}
              <Button type="text" size="small" disabled={saving} aria-label={'编辑' + account.username} icon={<Pencil size={15} />} onClick={() => openEditor(account)} />
              <Popconfirm title="确定删除此用户？" description="该账号的登录会话将失效。" okText="删除" cancelText="取消"
                disabled={account.id === currentAccount?.id || saving} onConfirm={() => deleteAccount(account.id)}>
                <Button type="text" size="small" danger disabled={account.id === currentAccount?.id || saving} aria-label={'删除' + account.username} icon={<Trash2 size={15} />} />
              </Popconfirm>
            </Space> },
          ]} />}
      </section>
      <Modal title={editing ? '编辑用户' : '新增用户'} open={modalOpen} onCancel={() => { if (!saving) { form.resetFields(); setModalOpen(false) } }}
        onOk={() => form.submit()} okText="保存" cancelText="取消" forceRender confirmLoading={saving}>
        <Form<UserFormValues> form={form} layout="vertical" initialValues={{ role: 'researcher' }}
          onFinish={(values) => void saveAccount(values)} requiredMark={false} disabled={saving}>
          <Form.Item label="账号" name="username" rules={usernameRules}>
            <Input maxLength={32} placeholder="例如 researcher01" autoComplete="off" />
          </Form.Item>
          <Form.Item label="姓名" name="displayName" rules={displayNameRules}>
            <Input maxLength={32} placeholder="输入显示名称" />
          </Form.Item>
          {!editing && <Form.Item label="角色" name="role" rules={[{ required: true, message: '请选择角色' }]}
            extra={selectedRole ? roleDescriptions[selectedRole] : undefined}>
            <Select<AccountRole, RoleOption> options={roleOptions} labelRender={renderRoleLabel} optionRender={renderRoleOption}
              menuItemSelectedIcon={roleSelectedIcon} />
          </Form.Item>}
          {!editingSelf && <Form.Item label={editing ? '重置临时密码' : '临时密码'} name="password" preserve={false}
            rules={editing ? passwordRules.slice(1) : passwordRules} extra={editing ? '留空可保留当前密码。重置后，用户须在下次登录时修改密码。' : '用户首次登录时须修改密码。'}>
            <Input.Password autoComplete="new-password" placeholder="至少 15 个字符" />
          </Form.Item>}
        </Form>
      </Modal>
    </div>
  )
}
