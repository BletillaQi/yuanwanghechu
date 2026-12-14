import { createContext, useContext } from 'react'
import type { Account } from './api'

export const roleLabels = { admin: '管理员', researcher: '研究人员', viewer: '只读用户' }
export const passwordRules = [
  { required: true, message: '请输入密码' },
  { validator: (_: unknown, value?: string) => {
    if (!value || ([...value].length >= 15 && new TextEncoder().encode(value).length <= 256)) return Promise.resolve()
    return Promise.reject(new Error('密码须至少 15 个字符，且不超过 256 字节'))
  } },
]

export const AccountContext = createContext<Account | null>(null)
export const useAccount = () => useContext(AccountContext)
