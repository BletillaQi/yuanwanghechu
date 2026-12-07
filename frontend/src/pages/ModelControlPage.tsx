import { Button, Empty, Segmented } from 'antd'
import { ArrowRight, Workflow } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'

const modules = [
  { name: '政策设计', input: '政策参数、约束目标', output: '政策组合' },
  { name: '博弈推演', input: '政策组合、场景数据', output: '主体响应、履约与收益' },
  { name: '效能评估', input: '基准与待评的年度时序、台账和评分设置', output: '综合、四项一级及二三级指标得分' },
]

export function ModelControlPage() {
  const [mode, setMode] = useState('完整因果链')
  const [modelStatuses, setModelStatuses] = useState<{ name: string; status: string }[]>([])
  useEffect(() => { void api.models().then(setModelStatuses).catch(() => {}) }, [])
  const navigate = useNavigate()
  return <div className="page-stack model-page">
    <div className="access-heading"><div><span>系统管理</span><h2>模型集成状态总控台</h2></div></div>
    <section className="legacy-section"><div className="legacy-heading"><div><span>执行模式</span><h3>模型调用方式</h3></div><Segmented value={mode} options={['完整因果链', '单模型调试']} onChange={(value) => setMode(String(value))} /></div>{mode === '完整因果链' ? <div className="flow-steps">{modules.map((item, index) => <div key={item.name}><span>0{index + 1}</span><strong>{item.name}</strong><small>{item.input} → {item.output}</small>{index < modules.length - 1 && <ArrowRight size={17} />}</div>)}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无独立调试任务" />}</section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>组件状态</span><h3>模型加载状态</h3></div><Button disabled icon={<Workflow size={16} />}>执行{mode}</Button></div><div className="model-rows">{modules.map((item) => {
      const key = item.name === '政策设计' ? 'policy-optimization' : item.name === '博弈推演' ? 'topic2-game' : 'efficacy'
      const status = modelStatuses.find((entry) => entry.name === key)?.status
      return <div key={item.name}><strong>{item.name}</strong><span>输入：{item.input}</span><span>{status === 'ready' ? '模型接口已接入' : status === 'not_connected' ? '未接入' : '--'}</span></div>
    })}</div>{modelStatuses.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无模型状态数据" />}</section>
    <Button onClick={() => navigate('/new')}>返回仿真配置</Button>
  </div>
}
