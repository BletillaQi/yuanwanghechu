import type { Dispatch, SetStateAction } from 'react'
import type { SceneStatus, SceneStatusOverrides } from './sceneStatus'
import type { Task } from './api'

export interface CustomScene {
  id: string
  shortName: string
  name: string
  location: string
  description: string
  fileName: string
  columns: string[]
  rowCount: number
  rows: string[][]
  preview: string[][]
}

export interface PrototypeContext {
  customScenes: CustomScene[]
  setCustomScenes: Dispatch<SetStateAction<CustomScene[]>>
  activeSceneId: string
  setActiveSceneId: Dispatch<SetStateAction<string>>
  openCreateScene: () => void
  sceneStatusOverrides: SceneStatusOverrides
  isSceneStatusBusy: (sceneId: string) => boolean
  backendTasks: Task[]
  setSceneStatusOverride: (sceneId: string, status: SceneStatus | null) => void
}

export function inspectCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  const content = text.replace(/^\uFEFF/, '')
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index]
    if (char === '"') {
      if (quoted && content[index + 1] === '"') { value += '"'; index += 1 }
      else if (quoted || value === '') quoted = !quoted
      else throw new Error('CSV 引号格式不正确')
    } else if (char === ',' && !quoted) {
      row.push(value); value = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && content[index + 1] === '\n') index += 1
      row.push(value); value = ''
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
    } else {
      value += char
    }
  }
  if (quoted) throw new Error('CSV 引号未闭合')
  row.push(value)
  if (row.some((cell) => cell.trim())) rows.push(row)
  if (rows.length < 2) throw new Error('CSV 至少需要表头和一行数据')
  const columns = rows[0].map((cell) => cell.trim())
  if (columns.length < 2 || columns.some((cell) => !cell)) throw new Error('CSV 表头至少需要两个非空字段')
  if (new Set(columns).size !== columns.length) throw new Error('CSV 表头字段不能重复')
  if (rows.slice(1).some((cells) => cells.length !== columns.length)) throw new Error('CSV 存在列数不一致的行')
  return { columns, rowCount: rows.length - 1, rows: rows.slice(1), preview: rows.slice(1, 6) }
}
