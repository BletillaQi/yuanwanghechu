import { Button, Dropdown } from 'antd'
import { ChevronDown } from 'lucide-react'
import { automaticSceneStatus, sceneStatuses, type SceneStatus, type SceneStatusOverrides } from '../sceneStatus'
import type { Task } from '../api'

interface SceneStatusControlProps {
  sceneId: string
  sceneName: string
  overrides: SceneStatusOverrides
  disabled: boolean
  readOnly?: boolean
  tasks?: Task[]
  onChange: (sceneId: string, status: SceneStatus | null) => void
}

export function SceneStatusControl({ sceneId, sceneName, overrides, tasks, disabled, readOnly, onChange }: SceneStatusControlProps) {
  const automatic = automaticSceneStatus(sceneId, tasks)
  const manual = overrides[sceneId]
  const status = manual ?? automatic
  if (readOnly) {
    return <span className={'scene-status-control ' + (manual ? 'manual' : 'automatic')} data-status={status} aria-label={sceneName + '状态：' + status}>
      <span className="scene-status-dot" aria-hidden="true" />{status}
    </span>
  }

  return <Dropdown disabled={disabled} trigger={['click']} menu={{
    selectable: true,
    selectedKeys: [manual ?? 'auto'],
    items: [
      { key: 'auto', label: `自动（${automatic}）` },
      ...sceneStatuses.map((value) => ({ key: value, label: value })),
    ],
    onClick: ({ key }) => onChange(sceneId, key === 'auto' ? null : key as SceneStatus),
  }}>
    <Button type="text" size="small" disabled={disabled} className={'scene-status-control ' + (manual ? 'manual' : 'automatic')} data-status={status}
      aria-label={`${sceneName}状态：${status}，${manual ? '手动设置' : '自动更新'}，点击修改`}
      title={manual ? `手动设置；任务推导状态：${automatic}` : '根据后端任务状态自动更新'}>
      <span className="scene-status-dot" aria-hidden="true" />{status}{manual && <span className="scene-status-source">手动</span>}<ChevronDown size={12} aria-hidden="true" />
    </Button>
  </Dropdown>
}
