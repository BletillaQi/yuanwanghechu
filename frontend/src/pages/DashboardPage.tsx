import { Button, Progress, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { ArrowRight, CirclePlay, MapPin, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MetricTile } from '../components/MetricTile'
import { scenarios, timeLabels } from '../data'

interface TaskRow { key: string; name: string; round: string; progress: number; status: '运行中' | '已完成' | '排队中'; updated: string }
const tasks: TaskRow[] = [
  { key: '1', name: '风储联合报价策略寻优', round: '第 68 / 100 轮', progress: 68, status: '运行中', updated: '刚刚' },
  { key: '2', name: '碳价敏感性对比', round: '第 100 / 100 轮', progress: 100, status: '已完成', updated: '14 分钟前' },
  { key: '3', name: '台风场景韧性推演', round: '等待资源', progress: 0, status: '排队中', updated: '22 分钟前' },
]

export function DashboardPage() {
  const [activeId, setActiveId] = useState(scenarios[0].id)
  const navigate = useNavigate()
  const active = scenarios.find((item) => item.id === activeId) ?? scenarios[0]
  const trendOption = useMemo(() => ({
    color: ['#2477d4', '#d68b22', '#16796f'], tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, textStyle: { color: '#667085' } }, grid: { left: 42, right: 18, top: 42, bottom: 28 },
    xAxis: { type: 'category', data: timeLabels, axisLine: { lineStyle: { color: '#d7dde5' } } },
    yAxis: { type: 'value', name: 'MW', splitLine: { lineStyle: { color: '#edf0f4' } } },
    series: [
      { name: '风电出力', type: 'line', smooth: true, symbol: 'none', data: [820, 790, 760, 720, 850, 1030, 1240, 1320, 1210, 1100, 960, 890] },
      { name: '系统负荷', type: 'line', smooth: true, symbol: 'none', data: [610, 570, 540, 590, 780, 920, 1000, 940, 980, 1120, 960, 760] },
      { name: '储能功率', type: 'bar', barMaxWidth: 14, data: [-80, -60, -20, 40, 120, 80, -100, -160, -80, 130, 90, 20] },
    ],
  }), [])
  const mixOption = {
    color: ['#16796f', '#2f6fdd', '#d68b22', '#8e9baa'], tooltip: { trigger: 'item' }, legend: { bottom: 0, icon: 'circle' },
    series: [{ type: 'pie', radius: ['48%', '72%'], center: ['50%', '43%'], label: { formatter: '{d}%', position: 'inside', color: '#fff', fontWeight: 700 }, data: [
      { value: 46, name: '海上风电' }, { value: 24, name: '电网购电' }, { value: 18, name: '储能释放' }, { value: 12, name: '其他资源' },
    ] }],
  }
  const columns: ColumnsType<TaskRow> = [
    { title: '任务名称', dataIndex: 'name', render: (value) => <strong>{value}</strong> },
    { title: '迭代阶段', dataIndex: 'round' },
    { title: '进度', dataIndex: 'progress', width: 180, render: (value) => <Progress percent={value} size="small" strokeColor="#16796f" /> },
    { title: '状态', dataIndex: 'status', render: (value) => <Tag color={value === '运行中' ? 'processing' : value === '已完成' ? 'success' : 'default'}>{value}</Tag> },
    { title: '更新时间', dataIndex: 'updated' },
  ]

  return (
    <div className="page-stack">
      <section className="scenario-strip" aria-label="仿真场景">
        {scenarios.map(({ id, shortName, icon: Icon, status }) => (
          <button key={id} className={activeId === id ? 'active' : ''} onClick={() => setActiveId(id)}>
            <Icon size={18} /><span>{shortName}</span><i className={'scene-status ' + status} />
          </button>
        ))}
      </section>
      <section className="context-row">
        <div><div className="eyebrow"><MapPin size={14} /> {active.location}</div><h2>{active.name}</h2><p>{active.description}</p></div>
        <div className="action-row"><Button icon={<RefreshCw size={16} />}>刷新数据</Button><Button type="primary" icon={<CirclePlay size={17} />} onClick={() => navigate('/running')}>进入运行监控</Button></div>
      </section>
      <section className="metric-grid">
        <MetricTile label="参与主体" value="12" suffix="类" hint="发电、电网、储能及负荷侧" tone="blue" />
        <MetricTile label="本轮综合收益" value="8,426" suffix="万元" trend="+6.8%" tone="green" />
        <MetricTile label="清洁能源消纳率" value="94.2" suffix="%" trend="+2.1%" tone="orange" />
        <MetricTile label="系统碳排放" value="312" suffix="tCO₂" trend="-8.4%" tone="red" />
      </section>
      <section className="dashboard-grid">
        <article className="panel panel-wide"><div className="panel-heading"><div><span>运行态势</span><h3>典型日功率平衡</h3></div><Tag>预测数据</Tag></div><ReactECharts option={trendOption} style={{ height: 310 }} /></article>
        <article className="panel"><div className="panel-heading"><div><span>资源结构</span><h3>供能来源构成</h3></div></div><ReactECharts option={mixOption} style={{ height: 310 }} /></article>
      </section>
      <section className="panel">
        <div className="panel-heading"><div><span>任务队列</span><h3>近期仿真任务</h3></div><Button type="text" icon={<ArrowRight size={16} />} iconPlacement="end" onClick={() => navigate('/running')}>查看全部</Button></div>
        <Table columns={columns} dataSource={tasks} pagination={false} scroll={{ x: 760 }} />
      </section>
    </div>
  )
}
