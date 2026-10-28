import { Button, Progress, Slider, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { Check, CirclePause, CirclePlay, Download, RotateCcw, Square, TerminalSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

interface EventRow { key: string; time: string; actor: string; event: string; result: string }
const events: EventRow[] = [
  { key: '1', time: '10:24:18', actor: '储能运营商', event: '调整峰时段放电报价', result: '收益 +2.3%' },
  { key: '2', time: '10:24:16', actor: '电网企业', event: '更新节点边际电价', result: '约束满足' },
  { key: '3', time: '10:24:12', actor: '负荷聚合商', event: '提交需求响应容量', result: '削峰 42 MW' },
  { key: '4', time: '10:24:08', actor: '发电企业', event: '修正日前出力计划', result: '弃风 -1.8%' },
]

export function SimulationPage() {
  const chartRef = useRef<ReactECharts>(null)
  const [running, setRunning] = useState(true)
  const [progress, setProgress] = useState(68)
  const [replayStep, setReplayStep] = useState(17)
  const [replaying, setReplaying] = useState(false)
  useEffect(() => {
    if (!running || progress >= 100) return
    const timer = window.setInterval(() => setProgress((value) => Math.min(value + 1, 100)), 1800)
    return () => window.clearInterval(timer)
  }, [running, progress])
  useEffect(() => {
    if (!replaying) return
    const timer = window.setInterval(() => setReplayStep((step) => (step + 1) % 18), 650)
    return () => window.clearInterval(timer)
  }, [replaying])

  const chartOption = useMemo(() => ({
    color: ['#818cf8', '#6366f1', '#d68b22', '#c94848'], tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0 }, grid: { left: 48, right: 20, top: 44, bottom: 30 },
    xAxis: { type: 'category', name: '迭代轮次', data: Array.from({ length: 18 }, (_, index) => String((index + 1) * 4)) },
    yAxis: { type: 'value', name: '归一化收益', min: 0.3, max: 1, splitLine: { lineStyle: { color: '#edf0f4' } } },
    series: [
      { name: '发电企业', type: 'line', smooth: true, symbol: 'none', data: [0.42,0.48,0.55,0.61,0.67,0.71,0.74,0.77,0.79,0.81,0.82,0.83,0.835,0.841,0.844,0.846,0.847,0.848].slice(0, replayStep + 1) },
      { name: '电网企业', type: 'line', smooth: true, symbol: 'none', data: [0.64,0.61,0.65,0.68,0.7,0.72,0.74,0.76,0.77,0.78,0.79,0.8,0.802,0.805,0.808,0.81,0.811,0.812].slice(0, replayStep + 1) },
      { name: '储能运营商', type: 'line', smooth: true, symbol: 'none', data: [0.36,0.42,0.5,0.59,0.66,0.72,0.76,0.79,0.81,0.825,0.838,0.845,0.852,0.856,0.858,0.86,0.861,0.862].slice(0, replayStep + 1) },
      { name: '负荷聚合商', type: 'line', smooth: true, symbol: 'none', data: [0.51,0.55,0.6,0.63,0.66,0.69,0.71,0.73,0.745,0.756,0.766,0.773,0.778,0.781,0.783,0.784,0.785,0.786].slice(0, replayStep + 1) },
    ],
  }), [replayStep])

  const downloadChart = (format: 'csv' | 'png') => {
    let href: string
    if (format === 'png') {
      href = chartRef.current?.getEchartsInstance().getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#fff' }) ?? ''
    } else {
      const rows = [
        ['迭代轮次', ...chartOption.series.map((item) => item.name)],
        ...chartOption.xAxis.data.slice(0, replayStep + 1).map((round, index) => [round, ...chartOption.series.map((item) => String(item.data[index] ?? ''))]),
      ]
      href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((row) => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    }
    if (!href) return
    const link = document.createElement('a')
    link.href = href
    link.download = 'simulation.' + format
    link.click()
    if (format === 'csv') window.setTimeout(() => URL.revokeObjectURL(href), 1000)
  }

  const columns: ColumnsType<EventRow> = [
    { title: '时间', dataIndex: 'time', width: 110 }, { title: '主体', dataIndex: 'actor', width: 130 },
    { title: '事件', dataIndex: 'event' }, { title: '结果', dataIndex: 'result', render: (value) => <Tag color="cyan">{value}</Tag> },
  ]
  const stages = [{ name: '数据装载', done: true }, { name: '主体初始化', done: true }, { name: '策略迭代', done: false }, { name: '结果评估', done: false }]

  return (
    <div className="page-stack">
      <section className="run-header panel">
        <div><div className="eyebrow"><span className={running ? 'live-dot' : 'paused-dot'} /> {running ? '任务运行中' : '任务已暂停'} · SIM-20261027-001</div><h2>海上风电多主体协同策略仿真</h2><p>长乐海上风电 · 演化博弈 · 6 类参与主体</p></div>
        <div className="action-row">
          <Button icon={<RotateCcw size={16} />} disabled>重新运行</Button>
          <Button icon={running ? <CirclePause size={17} /> : <CirclePlay size={17} />} onClick={() => setRunning((value) => !value)}>{running ? '暂停' : '继续'}</Button>
          <Tooltip title="终止当前任务"><Button danger icon={<Square size={15} />} disabled>终止</Button></Tooltip>
        </div>
      </section>

      <section className="panel progress-panel">
        <div className="progress-main"><div><span>总体进度</span><strong>{progress}%</strong></div><Progress percent={progress} showInfo={false} strokeColor="#6366f1" /></div>
        <div className="stage-track">{stages.map((stage, index) => <div key={stage.name} className={stage.done || (index === 2 && progress < 100) ? 'active' : ''}><i>{stage.done ? <Check size={14} /> : index + 1}</i><span>{stage.name}</span></div>)}</div>
        <div className="run-stats"><div><span>当前轮次</span><strong>{progress} / 100</strong></div><div><span>收敛误差</span><strong>0.0037</strong></div><div><span>已运行</span><strong>02:31</strong></div><div><span>预计剩余</span><strong>01:09</strong></div></div>
      </section>

      <section className="dashboard-grid run-grid">
        <article className="panel panel-wide"><div className="panel-heading"><div><span>博弈过程</span><h3>各主体策略收益收敛</h3></div><div className="action-row"><Button size="small" icon={<Download size={14} />} onClick={() => downloadChart('csv')}>CSV</Button><Button size="small" icon={<Download size={14} />} onClick={() => downloadChart('png')}>PNG</Button></div></div><ReactECharts ref={chartRef} option={chartOption} style={{ height: 345 }} /></article>
        <article className="panel"><div className="panel-heading"><div><span>主体状态</span><h3>本轮策略摘要</h3></div></div><div className="strategy-list">
          {[['发电企业','报价 0.428 元/kWh','收益 2,680 万元',84],['电网企业','消纳 94.2%','收益 1,920 万元',81],['储能运营商','价差 0.31 元/kWh','收益 846 万元',86],['负荷聚合商','响应 126 MW','成本 -7.1%',78]].map(([name, strategy, result, score]) => <div key={String(name)}><div><strong>{name}</strong><Tag>{strategy}</Tag></div><span>{result}</span><Progress percent={Number(score)} showInfo={false} size="small" strokeColor="#6366f1" /></div>)}
        </div></article>
      </section>

      <section className="legacy-section"><div className="legacy-heading"><div><span>过程追溯</span><h3>主体行为演化回放</h3></div><Button icon={replaying ? <CirclePause size={16} /> : <CirclePlay size={16} />} onClick={() => setReplaying((value) => !value)}>{replaying ? '暂停回放' : '播放回放'}</Button></div><div className="replay-track"><Slider min={0} max={17} value={replayStep} onChange={setReplayStep} tooltip={{ formatter: (value) => '节点 ' + (Number(value) + 1) }} /><span>{replayStep + 1} / 18</span></div></section>

      <section className="panel"><div className="panel-heading"><div><span>运行日志</span><h3>最近策略事件</h3></div><Button type="text" icon={<TerminalSquare size={16} />}>查看完整日志</Button></div><Table columns={columns} dataSource={events} pagination={false} scroll={{ x: 660 }} /></section>
    </div>
  )
}
