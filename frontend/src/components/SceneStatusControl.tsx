import { Button, Dropdown } from 'antd'
import { ChevronDown } from 'lucide-react'
import { automaticSceneStatus, sceneStatuses, type SceneStatus, type SceneStatusOverrides } from '../sceneStatus'

interface SceneStatusControlProps {
  sceneId: string
  sceneName: string
  overrides: SceneStatusOverrides
  onChange: (sceneId: string, status: SceneStatus | null) => void
}

export function SceneStatusControl({ sceneId, sceneName, overrides, onChange }: SceneStatusControlProps) {
  const automatic = automaticSceneStatus(sceneId)
  const manual = overrides[sceneId]
  const status = manual ?? automatic

  return <Dropdown trigger={['click']} menu={{
    selectable: true,
    selectedKeys: [manual ?? 'auto'],
    items: [
      { key: 'auto', label: `自动（${automatic}）` },
      ...sceneStatuses.map((value) => ({ key: value, label: value })),
    ],
    onClick: ({ key }) => onChange(sceneId, key === 'auto' ? null : key as SceneStatus),
  }}>
    <Button type="text" size="small" className={'scene-status-control ' + (manual ? 'manual' : 'automatic')} data-status={status}
      aria-label={`${sceneName}状态：${status}，${manual ? '手动设置' : '自动更新'}，点击修改`}
      title={manual ? `手动设置；任务推导状态：${automatic}` : '根据场景任务样例推导；接入任务服务后可自动更新'}>
      <span className="scene-status-dot" aria-hidden="true" />{status}{manual && <span className="scene-status-source">手动</span>}<ChevronDown size={12} aria-hidden="true" />
    </Button>
  </Dropdown>
}
