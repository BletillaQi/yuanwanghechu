import { Button, Empty, Progress, Table } from 'antd'
import ReactECharts from 'echarts-for-react'
import { ArrowLeft, TerminalSquare } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

const stages = ['数据装载', '场景专业仿真', '多主体博弈', '八维效果评估', '报告生成']

export function RunMonitorPage() {
  const navigate = useNavigate()
  return <div className="page-stack">
    <section className="run-header panel"><div><div className="eyebrow">任务监控</div><h2>多情景政策仿真</h2><p>任务提交及并行调度尚未接入</p></div>
      <Button icon={<ArrowLeft size={16} />} onClick={() => navigate('/new')}>返回配置</Button></section>
    <section className="panel progress-panel"><div className="progress-main"><div><span>全链条进度</span><strong>--</strong></div><Progress percent={0} showInfo={false} /></div>
      <div className="run-stage-list">{stages.map((stage, index) => <div key={stage}><span>{String(index + 1).padStart(2, '0')}</span><strong>{stage}</strong><small>待运行</small></div>)}</div>
      <div className="run-stats"><div><span>任务数量</span><strong>--</strong></div><div><span>已完成</span><strong>--</strong></div><div><span>运行耗时</span><strong>--</strong></div><div><span>性能目标</span><strong>≤20 分钟</strong></div></div>
    </section>
    <section className="dashboard-grid run-grid"><article className="panel panel-wide"><div className="panel-heading"><div><span>动态博弈</span><h3>各主体策略与收益演化</h3></div></div>
      <ReactECharts option={{ xAxis: { type: 'category', data: [] }, yAxis: { type: 'value' }, series: [] }} style={{ height: 260 }} /><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无推演数据" /></article>
      <article className="panel"><div className="panel-heading"><div><span>均衡结果</span><h3>主体出力、收益与市场份额</h3></div></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无均衡结果" /></article></section>
    <section className="panel"><div className="panel-heading"><div><span>批量实验</span><h3>政策组合 × 运行情景</h3></div></div>
      <Table rowKey="id" dataSource={[] as { id: string; policy: string; condition: string; status: string }[]} pagination={false} columns={[
        { title: '任务 ID', dataIndex: 'id' }, { title: '政策组合', dataIndex: 'policy' }, { title: '运行情景', dataIndex: 'condition' }, { title: '状态', dataIndex: 'status' },
      ]} /></section>
    <section className="panel"><div className="panel-heading"><div><span>过程记录</span><h3>任务日志</h3></div><TerminalSquare size={16} /></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无任务日志" /></section>
  </div>
}
