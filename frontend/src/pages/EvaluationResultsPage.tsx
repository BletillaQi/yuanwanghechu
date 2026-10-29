import { Button, Empty, InputNumber, Segmented, Select, Table } from 'antd'
import ReactECharts from 'echarts-for-react'
import { FileDown, Search } from 'lucide-react'
import { useState } from 'react'
import { evaluationDimensions, evaluationIndicators } from '../data'

const candidates = ['无政策基准', '政策组合 A', '政策组合 B']
const sensitivityFactors = ['碳价', '绿证价格', '风光成本']

export function EvaluationResultsPage() {
  const [selected, setSelected] = useState<string[]>(['无政策基准', '政策组合 A'])
  const [path, setPath] = useState('正向验证')
  const [factor, setFactor] = useState('碳价')
  const [target, setTarget] = useState<number | null>(95)
  const radarOption = {
    tooltip: {}, legend: { bottom: 0 },
    radar: { radius: '62%', indicator: evaluationDimensions.map((name) => ({ name, max: 100 })) },
    series: [{ type: 'radar', data: [] }],
  }

  return <div className="page-stack evaluation-results">
    <div className="access-heading"><div><span>协同治理评估</span><h2>政策效果与组合优选</h2></div><Button icon={<FileDown size={16} />} disabled>导出结果</Button></div>
    <section className="legacy-section"><div className="legacy-heading"><div><span>01 / 多维指标</span><h3>八项政策效果评估维度</h3></div></div>
      <div className="evaluation-indicator-grid">{evaluationDimensions.map((name) => <div key={name}><strong>{name}</strong><span>{evaluationIndicators[name]}</span><b>--</b></div>)}</div>
    </section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>02 / 方案比选</span><h3>无政策与政策组合对比</h3></div>
      <Select mode="multiple" aria-label="对比方案" value={selected} options={candidates.map((value) => ({ value }))} onChange={setSelected} style={{ minWidth: 260 }} /></div>
      <div className="scene-two-column"><div><ReactECharts option={radarOption} style={{ height: 340 }} /><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无模型评估数据" /></div>
        <div><Table size="small" pagination={false} rowKey="name" dataSource={[] as { name: string; score: number }[]} columns={[
          { title: '候选方案', dataIndex: 'name' }, { title: '综合评分 / TOPSIS 排序', dataIndex: 'score' },
        ]} /><p className="setup-note">综合评分、权重与排序仅在相同指标口径和完整模型输出后计算。</p></div></div>
    </section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>03 / 敏感性与路径</span><h3>调控路径验证</h3></div>
      <Segmented value={path} options={['正向验证', '反向推演']} onChange={(value) => setPath(String(value))} /></div>
      <div className="form-grid"><label><span>敏感性参数</span><Select value={factor} options={sensitivityFactors.map((value) => ({ value }))} onChange={setFactor} /></label>
        {path === '反向推演' && <label><span>目标消纳率（%）</span><InputNumber min={0} max={100} value={target} onChange={setTarget} /></label>}</div>
      <div className="before-after"><div><strong>初始状态</strong><span>--</span></div><div><strong>关键调控节点</strong><span>--</span></div><div><strong>目标状态</strong><span>--</span></div></div>
      <div className="action-row"><Button icon={<Search size={16} />} disabled>{path === '正向验证' ? '验证演化轨迹' : '搜索最优政策'}</Button></div>
    </section>
  </div>
}
