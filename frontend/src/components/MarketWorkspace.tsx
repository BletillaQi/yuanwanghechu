import { Empty, Select, Space } from 'antd'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { describeRun, type MarketRun, type MarketRunInfo } from '../marketRuns'
import { MarketComparison, MarketTrace, NoMarketRun, SchemeAssessment } from './MarketResults'
import { evaluationDimensions, scenarios } from '../data'
import { MarketPolicySection } from './MarketPolicySection'

export function MarketWorkspace({sceneId, section, embedded = false}: {sceneId: string; section: string; embedded?: boolean}) {
  const [records,setRecords] = useState<MarketRunInfo[]>([])
  const [selected,setSelected] = useState('')
  const [current,setCurrent] = useState<MarketRun | null>(null)
  const [compare,setCompare] = useState('')
  const [error,setError] = useState('')
  useEffect(()=>{
    let live=true
    api.marketRuns(sceneId).then(rows=>{ if(live) { setRecords(prev=>[...prev,...rows.filter(r=>!prev.some(p=>p.id===r.id))]); setSelected(id=>id || rows[0]?.id || '') } })
      .catch(()=>{if(live)setError('无法读取场景推演记录')})
    return ()=>{live=false}
  },[sceneId])
  const loadedId=current?.id
  useEffect(()=>{
    if(!selected || selected===loadedId) return
    let live=true
    api.marketRun(sceneId, selected).then(r=>{if(live){setCurrent(r);setError('')}}).catch(()=>{if(live)setError('无法读取所选推演')})
    return ()=>{live=false}
  },[sceneId,selected,loadedId])
  const run=current?.id===selected ? current : null
  const peers=records.filter(r=>r.id!==selected && r.sceneHash===run?.sceneHash && r.modelVersion===run?.modelVersion && r.ruleVersion===run?.ruleVersion && r.after.evaluationYears===run?.after.evaluationYears)
  const other=peers.find(r=>r.id===compare)
  function complete(r:MarketRun) {
    setCurrent(r)
    setSelected(r.id)
    setRecords(prev => [r, ...prev.filter(p => p.id !== r.id)])
    setCompare('')
    setError('')
    document.getElementById('policy-response')?.scrollIntoView({block: 'start'})
  }
  const picker=records.length>0 && <label>推演记录 <Select aria-label="推演记录" style={{minWidth:255}} value={selected || undefined}
    onChange={id=>{setSelected(id);setCompare('')}} options={records.map(r=>({value:r.id,label:describeRun(r)}))}/></label>
  const warning=error && <p role="alert">{error}</p>
  if(section==='evaluation') return <div className="scene-section">{!embedded && <div className="scene-section-heading"><h2>效能评估与对比</h2></div>}
    {!embedded && <>
      <nav className="scene-flow-nav evaluation-flow-nav" aria-label="效能评估与对比分区">
        <a href="#evaluation-assessment"><small>01</small><strong>单方案效能评估</strong></a>
        <a href="#evaluation-comparison"><small>02</small><strong>政策前后与方案对比</strong></a>
      </nav>
      <section id="evaluation-assessment" className="evaluation-flow-group">
        <div className="scene-flow-heading"><span>01</span><h3>单方案效能评估</h3></div>
        {run && <SchemeAssessment key={run.id} run={run}/>}
        <div className="scene-two-column">
          <section className="scene-panel score-panel"><div className="scene-panel-title"><h3>综合效能评分</h3></div><div className="score-placeholder">--<small>/ 100</small></div>
            <div className="comparison-board-metrics"><h5>八维效能指标</h5>{evaluationDimensions.map(label => <div key={label}><span>{label}</span><strong>--</strong></div>)}</div></section>
          <section className="scene-panel diagnosis-panel"><div className="scene-panel-title"><h3>诊断结论</h3></div>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="综合效能评价服务待接入"/><p>已完成推演的运行指标显示在下方方案对比中。</p></section>
        </div>
      </section>
    </>}
    <section className="scene-panel" id="evaluation-comparison"><div className="scene-panel-title"><div><h3>{embedded ? (scenarios.find(s => s.id === sceneId)?.name ?? sceneId) + ' · 方案对比' : '政策前后与方案对比'}</h3></div></div>
      <Space wrap>{picker}{run && <label>比较对象 <Select aria-label="比较对象" value={other?.id ?? ''} style={{minWidth:190}} onChange={setCompare}
        options={[{value:'',label:'同场景基准'},...peers.map(r=>({value:r.id,label:describeRun(r)}))]} /></label>}</Space>
      {warning}{run ? <>{embedded && <SchemeAssessment key={run.id} run={run} />}<MarketComparison run={run} other={other} /></> : <NoMarketRun sceneId={sceneId} />}</section></div>
  if(section==='trace') return <div className="scene-section"><div className="scene-section-heading"><h2>过程追溯</h2></div>
    <section className="scene-panel"><div className="scene-panel-title"><div><h3>推演记录与结算追溯</h3></div>{picker}</div>
      {warning}{run ? <MarketTrace run={run}/> : <NoMarketRun sceneId={sceneId}/>}</section></div>
  return <MarketPolicySection sceneId={sceneId} result={run} records={records} picker={picker} onComplete={complete} historyError={error}/>
}
