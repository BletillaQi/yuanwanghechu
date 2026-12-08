import { Table, Tag } from 'antd'
import { Link } from 'react-router-dom'
import ReactECharts from 'echarts-for-react'
import { actorReturns, describeRun, displayNumber as fmt, type StrategicRun, type StrategicRunInfo } from '../marketRuns'
import { strategicModels } from '../policyModels'

const metrics = [
  ['主体净收益合计','totalPayoffYuan','元'],
  ['外部账户净支出','externalTransferYuan','元'],
  ['扣除外部净转移后的收益合计','welfareYuan','元'],
  ['最大单边改进收益','maxRegretYuan','元'],
  ['纯策略均衡数量','equilibriumCount','个'],
] as const

export function StrategicComparison({run,other}:{run:StrategicRunInfo;other?:StrategicRunInfo}) {
  const baseline=other?.after ?? run.before
  const rows = metrics.map(([label,key,unit]) => ({label:label+'（'+unit+'）',before:baseline[key],after:run.after[key],delta:run.after[key]-baseline[key]}))
  return <><p>收益按{run.after.evaluationYears ? run.after.evaluationYears+' 年评价期' : '导入数据的统一结算周期'}计算。外部账户净支出为负表示净收入。</p><Table size="small" pagination={false} rowKey="label" scroll={{ x: 480 }} dataSource={rows} columns={[
    {title:'指标',dataIndex:'label'}, {title:other?.scheme.name ?? '同场景基准',dataIndex:'before',render:fmt},
    {title:run.scheme.name,dataIndex:'after',render:fmt}, {title:'变化量',dataIndex:'delta',render:fmt},
  ]}/></>
}

export function StrategicResponse({run}:{run:StrategicRun}) {
  const rows=actorReturns(run).map((r,i)=>({...r,beforeStrategy:run.before.strategies[i],afterStrategy:run.after.strategies[i]}))
  return <><p>结算周期：{run.detail.after.scene.period}。{run.detail.after.evaluationYears ? '基准和政策方案均按 '+run.detail.after.evaluationYears+' 年核算。' : '显示政策驱动的主体策略响应。'}</p>
    <Table size="small" pagination={false} rowKey="name" dataSource={rows} columns={[
      {title:'主体',dataIndex:'name'},{title:'基准策略',dataIndex:'beforeStrategy'},{title:'方案策略',dataIndex:'afterStrategy'},
      {title:'收益变化（元）',dataIndex:'delta',render:fmt},
    ]}/>
    {run.detail.after.selected.operation && <ReactECharts notMerge style={{height:260}} option={{
      tooltip:{trigger:'axis'},legend:{bottom:0},grid:{left:65,right:20,top:25,bottom:55},
      xAxis:{type:'category',data:run.detail.after.selected.operation.loadMw.map((_,i)=>'时段 '+(i+1))},
      yAxis:{type:'value',name:'MW'},series:[
        {name:'基准负荷',type:'line',data:run.detail.before.selected.operation?.loadMw},
        {name:'政策后负荷',type:'line',data:run.detail.after.selected.operation.loadMw},
        {name:'政策后外购',type:'line',data:run.detail.after.selected.operation.importMw},
      ],
    }}/>}
  </>
}

function Trajectory({run}:{run:StrategicRun}) {
  const data=run.detail.after
  const names=data.scene.actors
  const status={stable:'稳定',cycle:'出现循环',limit:'达到轮次上限'}[data.trajectory.status] ?? data.trajectory.status
  return <><h4>逐主体最优响应过程</h4><p>{data.trajectory.startReason ?? '从基准策略开始，按主体顺序响应'}；状态：{status}。此路径的终点可能不同于下方选取的均衡。</p>
    <Table size="small" rowKey="step" pagination={{pageSize:8,showSizeChanger:false}} dataSource={data.trajectory.choices.map((choices,step)=>({
      step,strategies:choices.map((choice,i)=>names[i].name+'：'+names[i].strategies[choice]).join('；'),
    }))} columns={[{title:'步次',dataIndex:'step'},{title:'策略组合',dataIndex:'strategies'}]}/></>
}

export function StrategicGameResults({run}:{run:StrategicRun}) {
  const rows=actorReturns(run)
  const losses=rows.filter(r=>r.delta < -1e-6)
  const data=run.detail.after
  return <>
    <section className="scene-panel game-equilibrium-panel">
      <div className="scene-panel-title"><h3>主体收益与博弈均衡</h3><Link to={'/scenes/'+run.sceneId+'/evaluation#evaluation-comparison'}>进入方案比选</Link></div>
      <p>{run.scheme.name} · {run.sceneName} · {data.scene.period}</p>
      <Tag color={run.after.equilibriumCount ? 'success' : 'warning'}>{run.after.equilibriumCount ? '已找到 '+run.after.equilibriumCount+' 个纯策略均衡' : '未找到纯策略均衡，当前展示最小遗憾候选'}</Tag>
      <p>最大单边改进收益 {fmt(run.after.maxRegretYuan)} 元。{data.selectionRule}</p>
      <StrategicResponse run={run}/>
      <details><summary>查看全部纯策略均衡</summary><Table size="small" rowKey="index" pagination={false}
        dataSource={data.equilibria.map((r,index)=>({index,strategies:r.choices.map((c,i)=>data.scene.actors[i].strategies[c]).join(' / '),payoffs:r.payoffsYuan.map(fmt).join(' / ')}))}
        columns={[{title:'策略组合（按主体顺序）',dataIndex:'strategies'},{title:'主体收益（元）',dataIndex:'payoffs'}]}/></details>
      <Trajectory run={run}/>
    </section>
    <section className="scene-panel conflict-resolution-panel">
      <div className="scene-panel-title"><h3>关键冲突点消解分析</h3></div>
      <p>{losses.length} 个主体相对基准收益下降。外部账户净支出 {fmt(run.after.externalTransferYuan)} 元。</p>
      <ReactECharts notMerge style={{height:280}} option={{tooltip:{trigger:'axis'},grid:{left:70,right:20,top:35,bottom:65},
        xAxis:{type:'category',data:rows.map(r=>r.name),axisLabel:{interval:0,rotate:15}},yAxis:{type:'value',name:'收益变化（元）'},
        series:[{type:'bar',data:rows.map(r=>({value:r.delta,itemStyle:{color:r.delta < -1e-6 ? '#c26a44' : '#178777'}}))}],
      }}/>
      {losses.map(r=><p key={r.name}>{r.name}：减少 {fmt(-r.delta)} 元 <Tag color="warning">需协调</Tag></p>)}
      <Link to={'/scenes/'+run.sceneId+'/trace'}>查看策略收益与政策结算</Link>
    </section>
  </>
}

export function StrategicTrace({run}:{run:StrategicRun}) {
  const data=run.detail.after
  const spec=strategicModels[run.sceneId]
  const label=(i:number|null)=>i===null ? '外部账户' : data.scene.actors[i].name
  return <><p>{describeRun(run)} · {run.scheme.source} · {run.sceneName}</p>
    <p>数据来源：{data.scene.provenance}。结算周期：{data.scene.period}。</p>
    <p>模型版本 {run.modelVersion} / {run.ruleVersion}。场景指纹 <code>{run.sceneHash}</code></p>
    <p>{data.selectionRule}</p>
    {data.inputMapping && <section><h4>本次政策参数应用</h4><p>统一评价期：{data.evaluationYears} 年</p>
      {Object.entries(data.inputMapping).map(([key,value])=><p key={key}>{value}</p>)}
      <details><summary>查看实际应用的政策与不可行策略</summary><pre className="market-snapshot">{JSON.stringify({policy:data.appliedPolicy,excluded:data.excluded},null,2)}</pre></details>
    </section>}
    <h4>所选策略的收益构成</h4>
    <Table size="small" rowKey="name" pagination={false} dataSource={data.scene.actors.map((a,i)=>({
      name:a.name,base:data.selected.basePayoffsYuan[i],received:data.selected.receivedYuan[i],paid:data.selected.paidYuan[i],total:data.selected.payoffsYuan[i],
    }))} columns={[{title:'主体',dataIndex:'name'},{title:data.inputMapping ? '运营价值减成本（元）' : '基准净收益（元）',dataIndex:'base',render:fmt},{title:'政策收入（元）',dataIndex:'received',render:fmt},
      {title:'政策支出（元）',dataIndex:'paid',render:fmt},{title:'最终净收益（元）',dataIndex:'total',render:fmt}]}/>
    <h4>政策结算明细</h4>
    <Table size="small" rowKey="index" pagination={false} dataSource={data.selected.settlements.map((s,index)=>({
      ...s,index,label:spec?.fields.find(f=>f.key===s.parameter)?.label ?? s.parameter,
      payerName:label(s.payer),recipientName:label(s.recipient),
    }))} columns={[{title:'政策参数',dataIndex:'label'},{title:'付款方',dataIndex:'payerName'},{title:'收款方',dataIndex:'recipientName'},{title:'结算基数',dataIndex:'quantity',render:fmt},{title:'金额（元）',dataIndex:'amountYuan',render:fmt}]}/>
    <Trajectory run={run}/>
    <details><summary>查看完整政策参数快照</summary><pre className="market-snapshot">{JSON.stringify(run.scheme,null,2)}</pre></details>
    <details><summary>查看当时的场景输入</summary><pre className="market-snapshot">{JSON.stringify(data.scene,null,2)}</pre></details>
    <details><summary>查看所有策略组合与单边改进收益</summary><pre className="market-snapshot">{JSON.stringify(data.candidates,null,2)}</pre></details>
  </>
}
