import { Button, Descriptions, Drawer, Empty, Progress, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { CirclePlay, FileSpreadsheet, MapPin, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { MetricTile } from '../components/MetricTile'
import { ScenarioOverviewStrip } from '../components/ScenarioOverviewStrip'
import { scenarios } from '../data'
import { scenarioDashboardData, type DashboardTask } from '../dashboardData'
import type { PrototypeContext } from '../prototypeScenes'

export function DashboardPage() {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { customScenes, activeSceneId, setActiveSceneId, openCreateScene } = useOutletContext<PrototypeContext>()
  const navigate = useNavigate()
  const active = [...scenarios, ...customScenes].find((item) => item.id === activeSceneId) ?? scenarios[0]
  const dashboard = scenarioDashboardData[active.id]
  const trendOption = useMemo(() => ({
    color: ['#6366f1', '#d68b22', '#6366f1'], tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, textStyle: { color: '#667085' } }, grid: { left: 42, right: 18, top: 42, bottom: 28 },
    xAxis: { type: 'category', data: dashboard?.trend.labels ?? [], axisLine: { lineStyle: { color: '#d7dde5' } } },
    yAxis: { type: 'value', name: dashboard?.trend.unit, splitLine: { lineStyle: { color: '#edf0f4' } } },
    series: dashboard?.trend.series.map((series) => ({
      ...series,
      smooth: series.type === 'line',
      symbol: series.type === 'line' ? 'none' : undefined,
      barMaxWidth: series.type === 'bar' ? 14 : undefined,
    })) ?? [],
  }), [dashboard])
  const mixOption = useMemo(() => ({
    color: ['#6366f1', '#818cf8', '#d68b22', '#8e9baa'], tooltip: { trigger: 'item' }, legend: { bottom: 0, icon: 'circle' },
    series: [{ type: 'pie', radius: ['48%', '72%'], center: ['50%', '43%'], label: { formatter: '{d}%', position: 'inside', color: '#fff', fontWeight: 700 }, data: dashboard?.composition.items ?? [] }],
  }), [dashboard])
  const columns: ColumnsType<DashboardTask> = [
    { title: '任务名称', dataIndex: 'name', render: (value) => <strong>{value}</strong> },
    { title: '仿真阶段', dataIndex: 'phase' },
    { title: '进度', dataIndex: 'progress', width: 180, render: (value) => <Progress percent={value} size="small" strokeColor="#6366f1" /> },
    { title: '状态', dataIndex: 'status', render: (value) => <Tag color={value === '运行中' ? 'processing' : value === '已完成' ? 'success' : 'default'}>{value}</Tag> },
    { title: '更新时间', dataIndex: 'updated' },
  ]

  return (
    <div className="page-stack">
      <section className="scenario-strip" aria-label="仿真场景">
        {scenarios.map(({ id, shortName, icon: Icon }) => (
          <button key={id} className={activeSceneId === id ? 'active' : ''} onClick={() => setActiveSceneId(id)}>
            <Icon size={18} /><span>{shortName}</span>
          </button>
        ))}
        {customScenes.map((item) => <button key={item.id} className={activeSceneId === item.id ? 'active' : ''} onClick={() => setActiveSceneId(item.id)}><FileSpreadsheet size={18} /><span>{item.shortName}</span></button>)}
      </section>
      <section className="context-row">
        <div><div className="eyebrow"><MapPin size={14} /> {active.location}</div><h2>{active.name}</h2><p>{active.description}</p></div>
        <div className="action-row"><Button onClick={() => setDetailsOpen(true)}>基础配置</Button><Button icon={<Plus size={16} />} onClick={openCreateScene}>自定义场景</Button><Button type="primary" icon={<CirclePlay size={17} />} onClick={() => navigate('/running')}>运行监控</Button></div>
      </section>
      <ScenarioOverviewStrip dashboard={dashboard} rowCount={'rowCount' in active ? active.rowCount : undefined} />
      {dashboard ? <>
      <section className="metric-grid">
        {dashboard.metrics.map((metric) => <MetricTile key={metric.label} {...metric} />)}
      </section>
      <section className="dashboard-grid">
        <article className="panel panel-wide"><div className="panel-heading"><div><span>{dashboard.trend.eyebrow}</span><h3>{dashboard.trend.title}</h3></div></div><ReactECharts option={trendOption} style={{ height: 310 }} /></article>
        <article className="panel"><div className="panel-heading"><div><span>{dashboard.composition.eyebrow}</span><h3>{dashboard.composition.title}</h3></div></div><ReactECharts option={mixOption} style={{ height: 310 }} /></article>
      </section>
      <section className="panel">
        <div className="panel-heading"><div><span>任务队列</span><h3>近期仿真任务</h3></div></div>
        <Table columns={columns} dataSource={dashboard.tasks} pagination={false} scroll={{ x: 760 }} />
      </section>
      </> : <section className="panel"><Empty description="暂无指标与仿真任务" /></section>}
      <Drawer title="场景基础配置" open={detailsOpen} onClose={() => setDetailsOpen(false)} width={440}>
        {'fileName' in active ? <><Descriptions column={1} size="small" className="scene-details" items={[{ key: 'file', label: 'CSV 文件', children: active.fileName }, { key: 'rows', label: '数据行数', children: active.rowCount }, { key: 'columns', label: '字段', children: active.columns.join('、') }]} /><h3>原始数据预览（前 20 行）</h3><Table size="small" pagination={false} rowKey="key" scroll={{ x: Math.max(360, active.columns.length * 140) }} columns={active.columns.map((label, index) => ({ title: label, dataIndex: String(index), width: 140 }))} dataSource={active.rows.slice(0, 20).map((cells, index) => ({ key: index, ...Object.fromEntries(cells.map((cell, column) => [String(column), cell])) }))} /></> : <div className="scene-data-list">{['电源装机及出力', '局部网架与节点', '负荷时序与特性', '储能容量与运行约束'].map((item) => <div key={item}><strong>{item}</strong><span>--</span></div>)}</div>}
      </Drawer>
    </div>
  )
}
