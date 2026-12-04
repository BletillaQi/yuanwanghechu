import { Button, InputNumber, Select, Space, Table } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useRef, useState } from 'react'
import { api } from '../api'

type Unit = 'kw-event' | 'kwh'
type Interval = { phase: 'before' | 'event' | 'recovery'; baselineNetKw: number; actualNetKw: number; endEnergyKwh: number }
type Policy = {
  rate: number; share: number; qualifiedMeanKw: number; deliveredKwh: number; grossCompensationYuan: number
  loadNetYuan: number; storageNetYuan: number; aggregatorNetYuan: number; shortfallKw: number
  distributionConflict: boolean; intervals: Interval[]
}
type Result = { unit: Unit; stepMinutes: number; eventHours: number; targetMeanKw: number; policies: Policy[] }
const units = { 'kw-event': '元/kW·次', kwh: '元/kWh' }
const phases = { before: '事件前', event: '响应', recovery: '恢复' }
const sample = '/examples/vpp-response.csv'
const fmt = (x: number) => x.toLocaleString('zh-CN', { maximumFractionDigits: 2 })

export function VppEventPanel({ compensation }: { compensation: number }) {
  const [file, setFile] = useState<File | null>(null)
  const [unit, setUnit] = useState<Unit>('kw-event')
  const [baseRate, setBaseRate] = useState<number | null>(3)
  const [eventRate, setEventRate] = useState<number | null>(4.5)
  const [energyRate, setEnergyRate] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [run, setRun] = useState<{ name: string; result: Result } | null>(null)
  const cached = useRef<{ file: File | null; id: string } | null>(null)
  const first = unit === 'kwh' ? compensation : baseRate
  const second = unit === 'kwh' ? energyRate : eventRate
  async function solve() {
    if (first === null || busy) return
    setBusy(true)
    setError('')
    try {
      if (!cached.current || cached.current.file !== file) {
        let source = file
        if (!source) {
          const response = await fetch(sample)
          if (!response.ok) throw new Error('无法读取示例事件')
          source = new File([await response.blob()], 'vpp-response.csv', { type: 'text/csv' })
        }
        const uploaded = await api.upload(source)
        cached.current = { file, id: uploaded.id }
      }
      const rates = second === null || second === first ? [first] : [first, second]
      const result = await api.algorithm<Result>('load-response', { uploadId: cached.current.id, unit, rates })
      setRun({ name: file?.name ?? '内置示例', result })
    } catch (err) {
      setError(err instanceof Error ? err.message : '事件求解失败')
    } finally { setBusy(false) }
  }
  const result = run?.result
  const columns = [
    { title: result ? units[result.unit] : '单价', dataIndex: 'rate', render: fmt },
    { title: '资源分成', dataIndex: 'share', render: (s: number) => fmt(100 * s) + '%' },
    { title: '平均响应 kW', dataIndex: 'qualifiedMeanKw', render: fmt },
    { title: '交付 kWh', dataIndex: 'deliveredKwh', render: fmt },
    { title: '缺额 kW', dataIndex: 'shortfallKw', render: fmt },
    { title: '总补偿（元）', dataIndex: 'grossCompensationYuan', render: fmt },
    { title: '用户净收益（元）', dataIndex: 'loadNetYuan', render: fmt },
    { title: '储能净收益（元）', dataIndex: 'storageNetYuan', render: fmt },
    { title: '聚合商净收益（元）', dataIndex: 'aggregatorNetYuan', render: fmt },
    { title: '分成利益冲突', dataIndex: 'distributionConflict', render: (flag: boolean) => flag ? '有' : '未检出' },
  ]
  return <section className="scene-panel">
    <div className="scene-panel-title"><div><h3>课题二 · 虚拟电厂需求响应事件</h3></div><a href={sample} download>下载示例 CSV</a></div>
    <Space orientation="vertical" style={{ width: '100%' }}>
      <label>事件数据（留空使用示例） <input type="file" accept=".csv" disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      <Space wrap>
        <Select aria-label="事件结算口径" value={unit} disabled={busy} onChange={setUnit} options={[
          { value: 'kw-event', label: '按事件平均功率结算' }, { value: 'kwh', label: '按响应电量结算' },
        ]} />
        {unit === 'kwh' ? <span>当前政策 {fmt(compensation)} 元/kWh</span> :
          <label>基准单价 <InputNumber aria-label="基准单价" disabled={busy} min={0} max={1e6} value={baseRate} onChange={setBaseRate} /> {units[unit]}</label>}
        <label>对比单价 <InputNumber aria-label="对比单价" disabled={busy} min={0} max={1e6} value={second} onChange={unit === 'kwh' ? setEnergyRate : setEventRate} /> {units[unit]}</label>
        <Button type="primary" loading={busy} disabled={first === null} onClick={() => void solve()}>运行事件博弈</Button>
      </Space>
      {error && <span role="alert">{error}</span>}
      {run && result && <>
        <strong>上次计算 · {run.name} · 响应 {fmt(result.eventHours)} 小时 · 目标 {fmt(result.targetMeanKw)} kW</strong>
        <Table<Policy> size="small" pagination={false} rowKey="rate" scroll={{ x: 890 }} dataSource={result.policies} columns={columns} />
        <ReactECharts style={{ height: 270 }} notMerge option={{
          legend: { bottom: 0 }, tooltip: { trigger: 'axis' }, grid: { left: 60, right: 25, bottom: 65, top: 35 },
          xAxis: { type: 'category', data: result.policies[0].intervals.map((p, i) => phases[p.phase] + ' ' + fmt(i * result.stepMinutes) + '分') },
          yAxis: { type: 'value', name: '净负荷 kW' },
          series: [{ name: '基线', type: 'line', data: result.policies[0].intervals.map(p => p.baselineNetKw) },
            ...result.policies.map(p => ({ name: fmt(p.rate) + ' ' + units[result.unit], type: 'line', data: p.intervals.map(s => s.actualNetKw) }))],
        }} />
      </>}
    </Space>
  </section>
}
