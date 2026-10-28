import { Button, Checkbox, Empty, Modal, Segmented, Select, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { FileDown, RefreshCw, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { evaluationDimensions } from '../data'

interface SchemeRow { key: string; name: string; safety: number; economy: number; carbon: number; synergy: number; score: number }
const rows: SchemeRow[] = [
  { key: 'a', name: '方案 A · 碳价 + 储能补偿', safety: 91.2, economy: 88.6, carbon: 94.1, synergy: 92.4, score: 0.912 },
  { key: 'b', name: '方案 B · 绿证 + 需求响应', safety: 87.8, economy: 92.5, carbon: 89.4, synergy: 86.1, score: 0.886 },
  { key: 'c', name: '基准方案 · 固定上网电价', safety: 83.4, economy: 79.2, carbon: 75.6, synergy: 72.8, score: 0.764 },
]

export function EvaluationPage() {
  const [view, setView] = useState('新版八维')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportItems, setExportItems] = useState<string[]>(['CSV 数据表'])
  const radarRef = useRef<ReactECharts>(null)
  const deltaRef = useRef<ReactECharts>(null)
  const saveFile = (href: string, name: string) => { const link = document.createElement('a'); link.href = href; link.download = name; link.click() }
  const exportSelected = () => {
    if (exportItems.includes('CSV 数据表')) {
      const quote = (value: string | number) => '"' + String(value).replaceAll('"', '""') + '"'
      const data = [['方案', '安全性', '经济性', '低碳性', '协同性', 'TOPSIS得分'], ...rows.map((row) => [row.name, row.safety, row.economy, row.carbon, row.synergy, row.score])].map((line) => line.map(quote).join(',')).join('\r\n')
      const url = URL.createObjectURL(new Blob(['\uFEFF', data], { type: 'text/csv;charset=utf-8' }))
      saveFile(url, 'evaluation.csv')
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    if (exportItems.includes('雷达图 PNG')) saveFile(radarRef.current?.getEchartsInstance().getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#fff' }) ?? '', 'evaluation-radar.png')
    if (exportItems.includes('对比图 PNG')) saveFile(deltaRef.current?.getEchartsInstance().getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#fff' }) ?? '', 'evaluation-compare.png')
    setExportOpen(false)
  }
  const radarOption = {
    color: ['#6366f1', '#818cf8', '#9ca7b4'], tooltip: {}, legend: { bottom: 0 },
    radar: { radius: '66%', center: ['50%', '46%'], indicator: evaluationDimensions.map((name) => ({ name, max: 100 })), splitArea: { areaStyle: { color: ['#fff', '#f7f9fb'] } } },
    series: [{ type: 'radar', data: [
      { value: [91,89,94,86,90,88,92,91], name: '方案 A', areaStyle: { opacity: 0.12 } },
      { value: [88,93,89,90,85,92,86,88], name: '方案 B', areaStyle: { opacity: 0.08 } },
      { value: [83,79,76,74,82,77,85,73], name: '基准方案', areaStyle: { opacity: 0.05 } },
    ] }],
  }
  const deltaOption = {
    color: ['#6366f1', '#818cf8'], tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } }, legend: { top: 0, right: 0 },
    grid: { left: 90, right: 20, top: 42, bottom: 26 }, xAxis: { type: 'value', axisLabel: { formatter: '{value}%' }, splitLine: { lineStyle: { color: '#edf0f4' } } },
    yAxis: { type: 'category', data: ['系统收益', '消纳率', '碳排放改善', '峰谷差改善', '用户成本'] },
    series: [{ name: '方案 A', type: 'bar', data: [12.4, 8.6, 18.2, 15.1, 7.8] }, { name: '方案 B', type: 'bar', data: [10.8, 7.9, 13.6, 12.8, 11.4] }],
  }
  const columns: ColumnsType<SchemeRow> = [
    { title: '候选方案', dataIndex: 'name', render: (value, row) => <div><strong>{value}</strong>{row.key === 'a' && <Tag color="success">推荐</Tag>}</div> },
    { title: '安全性', dataIndex: 'safety' }, { title: '经济性', dataIndex: 'economy' }, { title: '低碳性', dataIndex: 'carbon' },
    { title: '协同性', dataIndex: 'synergy' }, { title: 'TOPSIS 得分', dataIndex: 'score', sorter: (a, b) => a.score - b.score, render: (value) => <strong className="score-value">{value.toFixed(3)}</strong> },
  ]

  if (view === '0626四维') return <div className="page-stack">
    <div className="access-heading"><div><span>效能评估</span><h2>四维效能与政策前后对比</h2></div><Segmented value={view} options={['新版八维', '0626四维']} onChange={(value) => setView(String(value))} /></div>
    <section className="legacy-section"><div className="legacy-heading"><div><span>模型输出</span><h3>四维综合效能</h3></div><Button disabled>执行效能评估</Button></div><div className="four-dim-grid">{['安全', '经济', '低碳', '开放互动'].map((name) => <div key={name}><span>{name}</span><strong>--</strong></div>)}</div><div className="dashboard-grid"><div className="panel"><h3>四维雷达</h3><ReactECharts option={{ radar: { indicator: ['安全', '经济', '低碳', '开放互动'].map((name) => ({ name, max: 100 })) }, series: [{ type: 'radar', data: [] }] }} style={{ height: 280 }} /></div><div className="panel"><h3>短板定位与诊断</h3><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无诊断结果" /></div></div></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>效果验证</span><h3>政策实施前后</h3></div></div><div className="before-after"><div><strong>政策前</strong><span>--</span></div><div><strong>变化量 Δ</strong><span>--</span></div><div><strong>政策后</strong><span>--</span></div></div></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>激励相容</span><h3>各主体收益变化</h3></div></div><div className="actor-rows">{['发电企业', '电网企业', '电力用户', '储能运营商'].map((name) => <div key={name}><strong>{name}</strong><span>实施前 -- / 实施后 -- / 变化 --</span></div>)}</div></section>
  </div>

  return <div className="page-stack">
    <div className="access-heading"><span>评价口径</span><Segmented value={view} options={['新版八维', '0626四维']} onChange={(value) => setView(String(value))} /></div>
    <section className="context-row evaluation-toolbar"><div><div className="eyebrow">任务 SIM-20261027-001</div><h2>协同策略综合评估</h2><p>采用熵权法与 TOPSIS 对安全、经济、低碳及公平性指标进行综合评价。</p></div><div className="action-row"><Select mode="multiple" maxTagCount="responsive" defaultValue={['a','b','c']} options={rows.map((row) => ({ value: row.key, label: row.name }))} /><Button icon={<RefreshCw size={16} />} disabled>重新计算</Button><Button type="primary" icon={<FileDown size={16} />} onClick={() => setExportOpen(true)}>导出数据</Button></div></section>
    <section className="evaluation-summary">
      <article className="recommendation"><Sparkles size={24} /><div><span>综合推荐</span><h3>方案 A · 碳价 + 储能容量补偿</h3><p>在系统收益提升与碳减排之间形成最佳平衡，综合贴近度为 0.912。</p></div><strong>1</strong></article>
      <article><span>系统收益提升</span><strong>12.4%</strong><small>较基准方案 +1,046 万元</small></article>
      <article><span>碳排放下降</span><strong>18.2%</strong><small>年化减少约 2.7 万吨</small></article>
      <article><span>协同指数</span><strong>92.4</strong><small>多主体收益分配更均衡</small></article>
    </section>
    <section className="dashboard-grid"><article className="panel"><div className="panel-heading"><div><span>综合表现</span><h3>多维评价雷达</h3></div></div><ReactECharts ref={radarRef} option={radarOption} style={{ height: 380 }} /></article><article className="panel"><div className="panel-heading"><div><span>基准对比</span><h3>关键指标改善幅度</h3></div></div><ReactECharts ref={deltaRef} option={deltaOption} style={{ height: 380 }} /></article></section>
    <section className="panel"><div className="panel-heading"><div><span>量化结果</span><h3>候选方案排序</h3></div></div><Table columns={columns} dataSource={rows} pagination={false} scroll={{ x: 760 }} /></section>
    <Modal title="导出数据与图表" open={exportOpen} onCancel={() => setExportOpen(false)} onOk={exportSelected} okText="导出" okButtonProps={{ disabled: exportItems.length === 0 }}><Checkbox.Group value={exportItems} onChange={(items) => setExportItems(items as string[])} options={['CSV 数据表', '雷达图 PNG', '对比图 PNG']} /></Modal>
  </div>
}
