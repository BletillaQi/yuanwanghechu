import type { LucideIcon } from 'lucide-react'
import { BatteryCharging, Building2, CloudLightning, Factory, Network, Waves } from 'lucide-react'

export interface Scenario {
  id: string
  shortName: string
  name: string
  location: string
  description: string
  icon: LucideIcon
  accent: string
}

export const scenarios: Scenario[] = [
  { id: 'offshore', shortName: '长乐海上风电', name: '海上风电大规模接入', location: '福州长乐', description: '210 万千瓦海上风电汇集送出与消纳能力评估', icon: Waves, accent: '#2f6fdd' },
  { id: 'island', shortName: '海岛能源平衡', name: '海岛能源自平衡', location: '湄洲岛 / 台山岛', description: '风光储柴协同运行与孤岛生存能力验证', icon: BatteryCharging, accent: '#16796f' },
  { id: 'distribution', shortName: '高渗透配电网', name: '新能源高渗透率配电网', location: '泰宁 / 江阴', description: '分布式电源承载力及多层级协调调控', icon: Network, accent: '#6f5cc2' },
  { id: 'weather', shortName: '极端天气应对', name: '极端天气下区域电网应对', location: '沿海试点区域', description: '台风灾害影响推演与应急资源优化', icon: CloudLightning, accent: '#c94848' },
  { id: 'vpp', shortName: '厦门虚拟电厂', name: '虚拟电厂协同调控', location: '厦门', description: '可调节资源聚合、预测和需求响应优化', icon: Building2, accent: '#d68b22' },
  { id: 'carbon', shortName: '电碳市场协同', name: '电碳市场协同', location: '江阴 / 厦门 / 湄洲岛', description: '电碳因子追踪及碳价电价传导分析', icon: Factory, accent: '#3d8b63' },
]
