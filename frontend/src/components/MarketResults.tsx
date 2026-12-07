import { Button, Empty, Select, Table } from 'antd'
import { Link } from 'react-router-dom'
import { api } from '../api'
import ReactECharts from 'echarts-for-react'
import { useState } from 'react'
import { isStrategic, actorReturns, describeRun, displayNumber as fmt, marketFields, marketTools, type MarketHour, type MarketRun, type MarketRunInfo, type MarketTotals } from '../marketRuns'

import { StrategicComparison, StrategicResponse, StrategicTrace } from './StrategicResults'

const indicators = [
  ['响应电量', 'qualifiedResponseKwh', 'kWh'], ['网购峰值', 'peakGridKw', 'kW'],
  ['储能承诺', 'contractKwh', 'kWh'], ['实际放电', 'deliveredKwh', 'kWh'], ['履约缺口', 'shortfallKwh', 'kWh'],
  ['电网补偿支出', 'gridCompensationYuan', '元'], ['用户收到的补偿', 'resourceCompensationYuan', '元'],
  ['聚合商利润', 'operatorProfitYuan', '元'], ['用户净效用', 'userUtilityYuan', '元'],
  ['储能利润', 'storageProfitYuan', '元'], ['社会福利', 'socialWelfareYuan', '元'],
] as const
export function MarketComparison({ run, other }: { run: MarketRunInfo; other?: MarketRunInfo }) {
  if (isStrategic(run)) return <StrategicComparison run={run} other={other && isStrategic(other) ? other : undefined}/>
  const left: MarketTotals = other && !isStrategic(other) ? other.after : run.before
  const rows = indicators.map(([label, key, unit]) => ({ label, unit, before: left[key], after: run.after[key], delta: run.after[key] - left[key] }))
  return <Table size="small" pagination={false} rowKey="label" scroll={{ x: 480 }} dataSource={rows} columns={[
    { title: '指标', render: (_, r) => r.label + '（' + r.unit + '）' },
    { title: other?.scheme.name ?? '基准', dataIndex: 'before', render: fmt },
    { title: run.scheme.name, dataIndex: 'after', render: fmt },
    { title: '变化量', dataIndex: 'delta', render: fmt },
  ]} />
}

export function SchemeAssessment({ run }: { run: MarketRun }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function evaluate() {
    setBusy(true)
    setStatus('')
    try {
      const result = await api.algorithm<{ score?: number }>('efficacy', {
        sceneId: run.sceneId, runId: run.id, sceneHash: run.sceneHash, scheme: run.scheme,
        before: run.before, after: run.after,
      })
      setStatus(typeof result?.score === 'number' && Number.isFinite(result.score)
        ? '综合效能评分 ' + fmt(result.score) : '效能评价服务未返回综合评分')
    } catch (error) {
      setStatus(error instanceof Error && error.message === 'API 501'
        ? '综合效能评价服务待接入。下表可比较已推演的运行指标。' : '效能评价请求失败，请重试。')
    } finally { setBusy(false) }
  }
  return <div className="market-assessment"><Button onClick={() => void evaluate()} loading={busy}>执行效能评估</Button>
    {status && <span role="status">{status}</span>}</div>
}

export function ActorReturns({ run }: { run: MarketRunInfo }) {
  const rows = actorReturns(run)
  return <Table size="small" pagination={false} rowKey="name" dataSource={rows} scroll={{x:440}} columns={[
    {title:'参与主体', dataIndex:'name'}, {title:'基准（元）', dataIndex:'before', render:fmt},
    {title:'方案（元）', dataIndex:'after', render:fmt}, {title:'收益变化（元）', dataIndex:'delta', render:fmt},
  ]} />
}

export function MarketResponse({ run }: { run: MarketRun }) {
  const [metric, setMetric] = useState<'demandKwh' | 'gridKwh' | 'deliveredKwh'>('demandKwh')
  if (isStrategic(run)) return <StrategicResponse run={run}/>
  return <><div className="scene-panel-title"><div><h3>负荷与储能响应</h3></div>
    <Select aria-label="逐时指标" value={metric} onChange={setMetric} options={[
      { value: 'demandKwh', label: '用户用电' }, { value: 'gridKwh', label: '电网购电' }, { value: 'deliveredKwh', label: '储能放电' },
    ]} /></div>
    <ReactECharts notMerge style={{height:265}} option={{ tooltip: {trigger:'axis'}, legend: {bottom:0},
      grid: {left:60,right:25,top:35,bottom:55}, xAxis: {type:'category',data:run.detail.after.intervals.map(h => h.hour + '时')},
      yAxis: {type:'value',name:'kWh'}, series: [
        {name:'同场景基准',type:'line',data:run.detail.before.intervals.map(h => h[metric])},
        {name:run.scheme.name,type:'line',data:run.detail.after.intervals.map(h => h[metric])},
      ] }} /></>
}

export function MarketTrace({ run }: { run: MarketRun }) {
  if (isStrategic(run)) return <StrategicTrace run={run}/>
  return <><p>{run.scheme.source} · {describeRun(run)} · {run.sceneName}</p>
    <dl className="market-trace-meta"><div><dt>政策工具</dt><dd>{run.scheme.tools.join('、') || '基准规则'}</dd></div>
      {marketFields.map((f,i) => run.scheme.tools.includes(marketTools[i]) && <div key={f.key}><dt>{f.label}</dt><dd>{fmt(Number(run.scheme.values[f.key]))} {f.unit}</dd></div>)}
      {run.detail.responseHours.length > 0 && <div><dt>响应时段</dt><dd>{run.detail.responseHours[0]}:00 至 {run.detail.responseHours.at(-1)! + 1}:00</dd></div>}
      <div><dt>推演版本</dt><dd>{run.detail.ruleVersion} / {run.modelVersion}</dd></div>
      <div><dt>场景指纹</dt><dd><code>{run.sceneHash}</code></dd></div>
    </dl>
    {run.scheme.workspacePolicy && <details><summary>查看完整政策参数快照</summary><pre className="market-snapshot">{JSON.stringify(run.scheme.workspacePolicy, null, 2)}</pre></details>}
    <details><summary>查看当时的场景输入</summary><pre className="market-snapshot">{JSON.stringify(run.detail.after.scene, null, 2)}</pre></details>
    <Table<MarketHour> size="small" rowKey="hour" pagination={{pageSize:8,showSizeChanger:false}} scroll={{x:610}} dataSource={run.detail.after.intervals}
      expandable={{ expandedRowRender: h => <div>
        <p>零售价 {fmt(h.retailPriceYuanPerKwh)} 元/kWh，储能放电收购价 {fmt(h.storagePurchasePriceYuanPerKwh)} 元/kWh。</p>
        <table className="market-hour-detail"><caption>用户申报与实交</caption><thead><tr><th>主体</th><th>申报 kWh</th><th>实际用电 kWh</th></tr></thead>
          <tbody>{h.userRequestKwh.map((v,i) => <tr key={i}><th>用户 {i+1}</th><td>{fmt(v)}</td><td>{fmt(h.userDemandKwh[i])}</td></tr>)}</tbody></table>
        <table className="market-hour-detail"><caption>储能履约</caption><thead><tr><th>主体</th><th>信誉</th><th>承诺 kWh</th><th>实交 kWh</th><th>期末荷电状态</th></tr></thead>
          <tbody>{h.storage.map((s,i) => <tr key={i}><th>储能 {i+1}</th><td>{fmt(s.reputation)}</td><td>{fmt(s.contractKwh)}</td><td>{fmt(s.deliveredKwh)}</td><td>{fmt(s.endSoc * 100)}%</td></tr>)}</tbody></table>
      </div> }} columns={[
      {title:'时段',dataIndex:'hour',render:(h:number)=>h+'时'}, {title:'用电 kWh',dataIndex:'demandKwh',render:fmt},
      {title:'放电 kWh',dataIndex:'deliveredKwh',render:fmt},{title:'响应 kWh',dataIndex:'qualifiedResponseKwh',render:fmt},
      {title:'缺口 kWh',dataIndex:'shortfallKwh',render:fmt},{title:'补偿支出（元）',dataIndex:'gridCompensationYuan',render:fmt},
    ]} /></>
}

export function NoMarketRun({sceneId}: {sceneId:string}) { return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<Link to={'/scenes/'+sceneId+'/policy#policy-plan'}>前往政策方案，运行主体推演</Link>} /> }
