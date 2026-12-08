import { Button, Collapse, Empty, InputNumber, Segmented, Select, Tag } from 'antd'
import { GitBranch, Search } from 'lucide-react'
import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { MarketWorkspace } from '../components/MarketWorkspace'
import { scenarios } from '../data'
import type { PrototypeContext } from '../prototypeScenes'

const policyEffectDimensions = {
  安全性: 'N-1 通过率 / 黑启动成功率 / 灾害复电时间',
  经济性: '供电成本 / 投资回收期 / 响应成本',
  低碳性: '碳排放总量 / 碳强度 / 绿电占比 / 消纳率',
  公平性: '收益分配差异 / 电价影响',
  可执行性: '实施复杂度 / 监管成本',
  时效性: '响应速率 / 调控延迟',
  可靠性: '供电可靠率 / 备用裕度',
  市场效率: '电价合理性 / 市场竞争度',
}

const sensitivityFactors = ['碳价', '绿证价格', '风光成本']

export function EvaluationResultsPage() {
  const { activeSceneId } = useOutletContext<PrototypeContext>()
  const [sceneId, setSceneId] = useState(() => scenarios.some(scene => scene.id === activeSceneId) ? activeSceneId : scenarios[0].id)
  const [path, setPath] = useState('正向验证')
  const [factor, setFactor] = useState('碳价')
  const [target, setTarget] = useState<number | null>(95)

  return <div className="page-stack evaluation-results">
    <div className="scene-section-heading efficacy-toolbar">
      <h2>政策效果与组合优选</h2>
      <label className="efficacy-scene-picker">对比场景 <Select aria-label="对比场景" value={sceneId} style={{ minWidth: 220 }}
        onChange={setSceneId} options={scenarios.map(scene => ({ value: scene.id, label: scene.name }))} /></label>
    </div>
    <MarketWorkspace key={sceneId} sceneId={sceneId} section="evaluation" embedded />
    <section className="scene-panel" aria-label="多维政策效果与方案排序">
      <div className="scene-panel-title"><h3>多维政策效果与方案排序</h3><Tag>模型待接入</Tag></div>
      <Collapse ghost items={[{
        key: 'dimensions', label: '查看八项政策效果指标口径',
        children: <div className="evaluation-indicator-grid">{Object.entries(policyEffectDimensions).map(([name, indicators]) =>
          <div key={name}><strong>{name}</strong><span>{indicators}</span></div>)}</div>,
      }]} />
    </section>
    <section className="scene-panel" aria-label="调控路径验证">
      <div className="scene-panel-title efficacy-panel-title">
        <div><GitBranch size={17} /><h3>敏感性分析与调控路径</h3></div>
        <Segmented value={path} options={['正向验证', '反向推演']} onChange={setPath} />
      </div>
      <div className="form-grid efficacy-path-controls">
        <label><span>敏感性参数</span><Select value={factor} options={sensitivityFactors.map(value => ({ value }))} onChange={setFactor} /></label>
        {path === '反向推演' && <label><span>目标消纳率（%）</span><InputNumber min={0} max={100} value={target} onChange={setTarget} /></label>}
      </div>
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="敏感性分析与路径计算服务待接入" />
      <div className="action-row"><Button icon={<Search size={16} />} disabled>{path === '正向验证' ? '验证演化轨迹' : '搜索最优政策'}</Button></div>
    </section>
  </div>
}
