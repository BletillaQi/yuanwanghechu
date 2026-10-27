import type { LucideIcon } from 'lucide-react'
import { BatteryCharging, Building2, CloudLightning, Factory, Network, Waves } from 'lucide-react'

export type ScenarioStatus = 'ready' | 'running' | 'completed'

export interface Scenario {
  id: string
  shortName: string
  name: string
  location: string
  description: string
  status: ScenarioStatus
  icon: LucideIcon
  accent: string
}

export const scenarios: Scenario[] = [
  { id: 'offshore', shortName: '长乐海上风电', name: '海上风电大规模接入', location: '福州长乐', description: '210 万千瓦海上风电汇集送出与消纳能力评估', status: 'running', icon: Waves, accent: '#2f6fdd' },
  { id: 'island', shortName: '海岛能源平衡', name: '海岛能源自平衡', location: '湄洲岛 / 台山岛', description: '风光储柴协同运行与孤岛生存能力验证', status: 'ready', icon: BatteryCharging, accent: '#16796f' },
  { id: 'distribution', shortName: '高渗透配电网', name: '新能源高渗透率配电网', location: '泰宁 / 江阴', description: '分布式电源承载力及多层级协调调控', status: 'completed', icon: Network, accent: '#6f5cc2' },
  { id: 'weather', shortName: '极端天气应对', name: '极端天气下区域电网应对', location: '沿海试点区域', description: '台风灾害影响推演与应急资源优化', status: 'ready', icon: CloudLightning, accent: '#c94848' },
  { id: 'vpp', shortName: '厦门虚拟电厂', name: '虚拟电厂协同调控', location: '厦门', description: '可调节资源聚合、预测和需求响应优化', status: 'completed', icon: Building2, accent: '#d68b22' },
  { id: 'carbon', shortName: '电碳市场协同', name: '电碳市场协同', location: '江阴 / 厦门 / 湄洲岛', description: '电碳因子追踪及碳价电价传导分析', status: 'ready', icon: Factory, accent: '#3d8b63' },
]

export const timeLabels = ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00']

export const evaluationDimensions = ['安全性', '经济性', '低碳性', '公平性', '可执行性', '时效性', '可靠性', '市场效率']

export const reportItems = [
  { id: 'RPT-001', name: '长乐海上风电政策组合比选报告', scene: '海上风电大规模接入', status: '已生成', updated: '2026-10-26 16:42' },
  { id: 'RPT-002', name: '湄洲岛能源自平衡政策建议报告', scene: '海岛能源自平衡', status: '待更新', updated: '2026-10-24 09:18' },
  { id: 'RPT-003', name: '泰宁高渗透配电网治理报告', scene: '新能源高渗透率配电网', status: '已生成', updated: '2026-10-23 14:05' },
  { id: 'RPT-004', name: '沿海区域极端天气应对报告', scene: '极端天气下区域电网应对', status: '待生成', updated: '--' },
  { id: 'RPT-005', name: '厦门虚拟电厂激励政策报告', scene: '虚拟电厂', status: '已生成', updated: '2026-10-21 11:36' },
  { id: 'RPT-006', name: '江阴电碳市场协同政策报告', scene: '电碳市场协同', status: '待生成', updated: '--' },
]
