import { Button, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from 'antd'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'

type Role = '管理员' | '研究人员' | '只读用户'
type Account = { key: number; username: string; displayName: string; role: Role; active: boolean }
type AccountForm = Pick<Account, 'username' | 'displayName' | 'role'>

const roleOptions: Role[] = ['管理员', '研究人员', '只读用户']
export function UserManagementPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [editing, setEditing] = useState<Account | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [form] = Form.useForm<AccountForm>()
  const [messageApi, contextHolder] = message.useMessage()

  const openCreate = () => { setEditing(null); form.resetFields(); setModalOpen(true) }
  const openEdit = (account: Account) => { setEditing(account); form.setFieldsValue(account); setModalOpen(true) }
  const saveAccount = (values: AccountForm) => {
    const username = values.username.trim()
    if (accounts.some((account) => account.username === username && account.key !== editing?.key)) {
      form.setFields([{ name: 'username', errors: ['账号已存在'] }])
      return
    }
    if (editing) {
      setAccounts((current) => current.map((account) => account.key === editing.key ? { ...account, ...values, username, displayName: values.displayName.trim() } : account))
    } else {
      setAccounts((current) => [...current, { ...values, key: Date.now(), username, displayName: values.displayName.trim(), active: true }])
    }
    setModalOpen(false)
    messageApi.success(editing ? '用户已更新' : '用户已添加')
  }
  const visibleAccounts = accounts.filter((account) => [account.username, account.displayName, account.role].some((value) => value.toLowerCase().includes(query.toLowerCase())))

  return (
    <div className="page-stack access-page">
      {contextHolder}
      <div className="access-heading"><div><span>系统管理 / 账号与角色</span><h2>用户管理</h2></div><Button type="primary" icon={<Plus size={16} />} onClick={openCreate}>新增用户</Button></div>
      <section className="access-section" aria-label="用户列表">
        <div className="access-toolbar"><div><h3>用户列表</h3><span>共 {accounts.length} 个用户</span></div><Input prefix={<Search size={16} />} placeholder="搜索账号、姓名或角色" allowClear value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <Table<Account> rowKey="key" dataSource={visibleAccounts} pagination={false} scroll={{ x: 730 }} columns={[
          { title: '账号', dataIndex: 'username', key: 'username', render: (value: string) => <strong>{value}</strong> },
          { title: '姓名', dataIndex: 'displayName', key: 'displayName' },
          { title: '角色', dataIndex: 'role', key: 'role', render: (role: Role) => <Tag color={role === '管理员' ? 'cyan' : role === '研究人员' ? 'blue' : 'default'}>{role}</Tag> },
          { title: '状态', key: 'active', render: (_, account) => <Switch size="small" checked={account.active} checkedChildren="启用" unCheckedChildren="停用" onChange={(active) => setAccounts((current) => current.map((item) => item.key === account.key ? { ...item, active } : item))} /> },
          { title: '操作', key: 'actions', render: (_, account) => <Space size="small"><Button type="text" size="small" aria-label={'编辑' + account.username} icon={<Pencil size={15} />} onClick={() => openEdit(account)} /><Popconfirm title="删除用户？" onConfirm={() => setAccounts((current) => current.filter((item) => item.key !== account.key))}><Button type="text" size="small" danger aria-label={'删除' + account.username} icon={<Trash2 size={15} />} /></Popconfirm></Space> },
        ]} />
      </section>
      <section className="access-section role-section" aria-label="角色与权限"><div className="access-toolbar"><div><h3>角色与权限</h3></div></div><div className="role-rows"><div><strong>管理员</strong><span>用户管理、任务配置与结果查看</span></div><div><strong>研究人员</strong><span>任务配置、运行监控与结果查看</span></div><div><strong>只读用户</strong><span>场景总览、评估与报告查看</span></div></div></section>
      <Modal title={editing ? '编辑用户' : '新增用户'} open={modalOpen} onCancel={() => setModalOpen(false)} onOk={() => form.submit()} okText="保存" cancelText="取消" destroyOnHidden>
        <Form form={form} layout="vertical" onFinish={saveAccount} requiredMark={false}>
          <Form.Item label="账号" name="username" rules={[{ required: true, message: '请输入账号' }, { pattern: /^[a-zA-Z0-9._-]+$/, message: '仅支持字母、数字、点、下划线和连字符' }]}><Input maxLength={32} placeholder="例如 researcher01" autoComplete="off" /></Form.Item>
          <Form.Item label="姓名" name="displayName" rules={[{ required: true, whitespace: true, message: '请输入姓名' }]}><Input maxLength={32} placeholder="输入显示名称" /></Form.Item>
          <Form.Item label="角色" name="role" rules={[{ required: true, message: '请选择角色' }]}><Select options={roleOptions.map((role) => ({ value: role, label: role }))} placeholder="选择角色" /></Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
