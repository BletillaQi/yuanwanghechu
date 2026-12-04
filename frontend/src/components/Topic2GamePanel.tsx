import { Button, InputNumber, Select, Space, Table } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useState } from 'react'
import { api } from '../api'

type Policy = { id: string; minStorageReputation: number; retailPriceYuanPerKwh?: number; storagePurchasePriceYuanPerKwh?: number }
type Metric = 'contractKwh' | 'deliveredKwh' | 'shortfallKwh' | 'gridKwh'
type Result = {
  modelVersion: string; sceneHash: string; scene: { id: string; seed: number }; policy: Policy
  summary: Record<Metric | 'storageProfitYuan' | 'userUtilityYuan' | 'operatorProfitYuan' | 'socialWelfareYuan', number>
  intervals: ({ hour: number } & Record<Metric, number>)[]
}
const metrics: Record<Metric, string> = { contractKwh: '储能承诺电量', deliveredKwh: '实际放电量', shortfallKwh: '履约缺口', gridKwh: '网购电量' }
const fmt = (n: number) => n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
const initialPolicies: Policy[] = [{ id: 'A', minStorageReputation: 0.35 }, { id: 'B', minStorageReputation: 0.90 }]

export function Topic2GamePanel() {
  const [policies, setPolicies] = useState<Policy[]>(initialPolicies)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [runs, setRuns] = useState<Result[]>([])
  const [metric, setMetric] = useState<Metric>('deliveredKwh')
  const change = (id: string, patch: Partial<Policy>) => setPolicies(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p))

  async function compare() {
    setBusy(true)
    setError('')
    setRuns([])
    try {
      if (file && file.size > 256 * 1024) throw new Error('场景 JSON 超过 256 KiB')
      const scene: unknown = file ? JSON.parse(await file.text()) : { id: 'vpp', seed: 910000 }
      const output: Result[] = []
      for (const policy of policies) {
        output.push(await api.algorithm<Result>('topic2-game', { scene, policy }))
      }
      setRuns(output)
    } catch (err) {
      setError(err instanceof Error ? err.message : '推演失败')
    } finally { setBusy(false) }
  }
  return <section className="scene-panel">
    <div className="scene-panel-title"><div><h3>课题二 · 日内交易与储能履约博弈</h3></div></div>
    <Space orientation="vertical" style={{ width: '100%' }}>
      <label>场景 JSON（留空使用论文验证日） <input type="file" accept=".json" disabled={busy}
        onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      {policies.map(p => <Space key={p.id} wrap>
        <strong>方案 {p.id}</strong>
        <label>储能准入信誉 <InputNumber aria-label={p.id + ' 储能准入信誉'} min={0} max={1} step={0.05}
          value={p.minStorageReputation} disabled={busy} onChange={v => { if (v !== null) change(p.id, { minStorageReputation: v }) }} /></label>
        <label>固定零售价 <InputNumber aria-label={p.id + ' 固定零售价'} min={0.35} max={1.2} step={0.05} placeholder="模型报价"
          value={p.retailPriceYuanPerKwh ?? null} disabled={busy} onChange={v => change(p.id, { retailPriceYuanPerKwh: v ?? undefined })} /> 元/kWh</label>
        <label>固定储能收购价 <InputNumber aria-label={p.id + ' 固定储能收购价'} min={0.2} max={1} step={0.05} placeholder="模型报价"
          value={p.storagePurchasePriceYuanPerKwh ?? null} disabled={busy} onChange={v => change(p.id, { storagePurchasePriceYuanPerKwh: v ?? undefined })} /> 元/kWh</label>
      </Space>)}
      <Space>
        <Button disabled={busy} onClick={() => setPolicies(prev => prev.length === 2 ? [...prev, { id: 'C', minStorageReputation: 0.75 }] : prev.slice(0, 2))}>
          {policies.length === 2 ? '添加方案 C' : '移除方案 C'}
        </Button>
        <Button type="primary" loading={busy} onClick={() => void compare()}>运行政策对比</Button>
      </Space>
      {error && <span role="alert">{error}</span>}
      {runs.length > 0 && <>
        <strong>上次推演 · {runs[0].scene.id} · 场景种子 {runs[0].scene.seed} · 24 小时</strong>
        <Table<Result> rowKey={r => r.policy.id} size="small" pagination={false} scroll={{ x: 900 }} dataSource={runs} columns={[
          { title: '方案', render: (_, r) => r.policy.id }, { title: '准入信誉', render: (_, r) => fmt(r.policy.minStorageReputation) },
          ...Object.entries({ contractKwh: '承诺 kWh', deliveredKwh: '实交 kWh', shortfallKwh: '缺口 kWh',
            operatorProfitYuan: '运营商利润（元）', storageProfitYuan: '储能利润（元）', userUtilityYuan: '用户效用（元）',
            socialWelfareYuan: '社会福利（元）' }).map(([key, title]) => ({ title, dataIndex: ['summary', key], render: fmt })),
        ]} />
        <Select aria-label="逐时指标" value={metric} onChange={setMetric} options={Object.entries(metrics).map(([value, label]) => ({ value, label }))} />
        <ReactECharts notMerge style={{ height: 270 }} option={{
          legend: { bottom: 0 }, tooltip: { trigger: 'axis' }, grid: { left: 60, right: 30, top: 40, bottom: 58 },
          xAxis: { type: 'category', data: runs[0].intervals.map(p => p.hour + '时') },
          yAxis: { type: 'value', name: metrics[metric] + ' (kWh)' },
          series: runs.map(r => ({ name: '方案 ' + r.policy.id, type: 'line', data: r.intervals.map(p => p[metric]) })),
        }} />
      </>}
    </Space>
  </section>
}
