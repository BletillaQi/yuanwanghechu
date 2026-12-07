import { Button, InputNumber, Segmented, Select } from 'antd'
import { MarketWorkspace } from '../components/MarketWorkspace'
import { FileDown, Search } from 'lucide-react'
import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { PrototypeContext } from '../prototypeScenes'
import { evaluationDimensions, evaluationIndicators, scenarios } from '../data'

const sensitivityFactors = ['碳价', '绿证价格', '风光成本']

export function EvaluationResultsPage() {
  const { activeSceneId } = useOutletContext<PrototypeContext>()
  const [sceneId,setSceneId] = useState(() => scenarios.some(s=>s.id===activeSceneId) ? activeSceneId : scenarios[0].id)
  const [path, setPath] = useState('正向验证')
  const [factor, setFactor] = useState('碳价')
  const [target, setTarget] = useState<number | null>(95)

  return <div className="page-stack evaluation-results">
    <div className="access-heading"><div><h2>政策效果与组合优选</h2></div><Button icon={<FileDown size={16} />} disabled>导出结果</Button></div>
    <section className="legacy-section"><div className="legacy-heading"><div><h3>八项政策效果评估维度</h3></div></div>
      <div className="evaluation-indicator-grid">{evaluationDimensions.map((name) => <div key={name}><strong>{name}</strong><span>{evaluationIndicators[name]}</span><b>--</b></div>)}</div>
    </section>
    <label>对比场景 <Select aria-label="对比场景" value={sceneId} style={{minWidth:220}} onChange={setSceneId} options={scenarios.map(s=>({value:s.id,label:s.name}))}/></label>
    <MarketWorkspace key={sceneId} sceneId={sceneId} section="evaluation" embedded />
    <section className="legacy-section"><div className="legacy-heading"><div><h3>调控路径验证</h3></div>
      <Segmented value={path} options={['正向验证', '反向推演']} onChange={(value) => setPath(String(value))} /></div>
      <div className="form-grid"><label><span>敏感性参数</span><Select value={factor} options={sensitivityFactors.map((value) => ({ value }))} onChange={setFactor} /></label>
        {path === '反向推演' && <label><span>目标消纳率（%）</span><InputNumber min={0} max={100} value={target} onChange={setTarget} /></label>}</div>
      <div className="before-after"><div><strong>初始状态</strong><span>--</span></div><div><strong>关键调控节点</strong><span>--</span></div><div><strong>目标状态</strong><span>--</span></div></div>
      <div className="action-row"><Button icon={<Search size={16} />} disabled>{path === '正向验证' ? '验证演化轨迹' : '搜索最优政策'}</Button></div>
    </section>
  </div>
}
