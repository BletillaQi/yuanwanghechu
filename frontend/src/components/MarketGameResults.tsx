import { Button, Empty, Slider, Table, Tag } from 'antd'
import ReactECharts from 'echarts-for-react'
import { Network, Pause, Play, ScanSearch } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isStrategic, actorReturns, displayNumber as fmt, type MarketRun, type VppRun } from '../marketRuns'
import { ActorReturns } from './MarketResults'
import { StrategicGameResults } from './StrategicResults'

function MarketPlayback({ run }: { run: VppRun }) {
  const [hour, setHour] = useState(0)
  const [playing, setPlaying] = useState(false)
  const rows = run.detail.after.intervals
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setHour(value => Math.min(value + 1, rows.length - 1))
      if (hour + 1 >= rows.length - 1) setPlaying(false)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [playing, hour, rows.length])
  const row = rows[hour]
  return <div className="actor-replay" aria-label="主体行为演化回放">
    <div className="actor-replay-toolbar"><strong>主体行为演化回放</strong>
      <Button icon={playing ? <Pause size={15}/> : <Play size={15}/>} onClick={() => {
        if (hour === rows.length - 1) setHour(0)
        setPlaying(value => !value)
      }}>{playing ? '暂停' : '播放'}</Button><span role="status">{row.hour}:00 至 {row.hour + 1}:00</span></div>
    <Slider ariaLabelForHandle="逐时回放进度" min={0} max={rows.length - 1} value={hour} onChange={value => { setHour(value); setPlaying(false) }}/>
    <p>零售价 {fmt(row.retailPriceYuanPerKwh)} 元/kWh，储能收购价 {fmt(row.storagePurchasePriceYuanPerKwh)} 元/kWh。</p>
    <Table size="small" rowKey="actor" pagination={false} dataSource={[
      ...row.userRequestKwh.map((value,i) => ({actor:'用户 ' + (i+1), request:value, delivered:row.userDemandKwh[i]})),
      ...row.storage.map((s,i) => ({actor:'储能 ' + (i+1),request:s.contractKwh,delivered:s.deliveredKwh})),
    ]} columns={[{title:'主体',dataIndex:'actor'},{title:'申报 / 承诺 kWh',dataIndex:'request',render:fmt},{title:'用电 / 实交 kWh',dataIndex:'delivered',render:fmt}]}/>
  </div>
}

export function MarketGameResults({ sceneId, run }: { sceneId:string; run: MarketRun | null }) {
  if (run && isStrategic(run)) return <StrategicGameResults run={run}/>
  const rows = run ? actorReturns(run) : []
  const losses = rows.filter(row => row.delta < -1e-6)
  return <>
    <section className="scene-panel game-equilibrium-panel">
      <div className="scene-panel-title"><div><Network size={18}/><h3>主体收益与博弈均衡</h3></div><Link to={'/scenes/'+sceneId+'/evaluation#evaluation-comparison'}>进入方案比选</Link></div>
      {run ? <>
        <p>{run.scheme.name} · {run.sceneName} · 报价、申报与约束出清已完成，均衡检验待接入。</p>
        <ActorReturns run={run}/>
        <MarketPlayback key={run.id} run={run}/>
      </> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="请先在当前方案参数中运行主体推演"/>}
    </section>
    <section className="scene-panel conflict-resolution-panel">
      <div className="scene-panel-title"><div><ScanSearch size={18}/><h3>关键冲突点消解分析</h3></div></div>
      {run ? <>
        <p>{losses.length} 个主体相对基准收益下降。储能履约缺口由 {fmt(run.before.shortfallKwh)} kWh 变为 {fmt(run.after.shortfallKwh)} kWh。</p>
        <ReactECharts notMerge style={{height:280}} option={{
          tooltip:{trigger:'axis'}, grid:{left:65,right:20,top:30,bottom:65},
          xAxis:{type:'category',data:rows.map(row => row.name),axisLabel:{interval:0,rotate:25}},
          yAxis:{type:'value',name:'收益变化（元）'},
          series:[{type:'bar',data:rows.map(row => ({value:row.delta,itemStyle:{color:row.delta < -1e-6 ? '#c26a44' : '#178777'}}))}],
        }}/>
        <div className="conflict-list">{losses.map(row => <div key={row.name}><strong>{row.name}</strong><span>减少 {fmt(-row.delta)} 元</span><Tag color="warning">需协调</Tag></div>)}</div>
        <p>电网补偿支出 {fmt(run.after.gridCompensationYuan)} 元，用户获得 {fmt(run.after.resourceCompensationYuan)} 元。</p>
        <Link to={'/scenes/'+sceneId+'/trace'}>查看逐时履约与结算</Link>
      </> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="推演后显示收益分歧与履约缺口"/>}
    </section>
  </>
}
