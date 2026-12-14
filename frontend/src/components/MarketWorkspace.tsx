import { EfficacyAssessment } from './EfficacyAssessment'
import { Select, Space } from 'antd'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { describeRun, isStrategic, type MarketRun, type MarketRunInfo } from '../marketRuns'
import { MarketComparison, MarketTrace, NoMarketRun, PolicyRunOutcomes } from './MarketResults'
import { scenarios } from '../data'
import { MarketPolicySection } from './MarketPolicySection'
import { useAccount } from '../access'

export function MarketWorkspace({sceneId, section, embedded = false}: {sceneId: string; section: string; embedded?: boolean}) {
  const readOnly = useAccount()?.role === 'viewer'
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
  const peers = run ? records.filter(record => record.id !== selected
    && record.sceneHash === run.sceneHash && record.modelVersion === run.modelVersion
    && record.ruleVersion === run.ruleVersion && record.after.evaluationYears === run.after.evaluationYears
    && isStrategic(record) === isStrategic(run)) : []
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
        <a href="#evaluation-assessment"><strong>协同发展效能评估</strong></a>
        <a href="#evaluation-comparison"><strong>政策前后与方案对比</strong></a>
      </nav>
    </>}
    <EfficacyAssessment key={sceneId} sceneId={sceneId} />
    <section className="evaluation-flow-content evaluation-flow-group" id="evaluation-comparison" aria-label="政策前后与方案对比">
      <div className="scene-panel">
        <div className="scene-panel-title"><h3>{embedded ? (scenarios.find(s => s.id === sceneId)?.name ?? sceneId) + ' · 政策前后与方案对比' : '政策前后与方案对比'}</h3></div>
        <Space wrap className="policy-run-selection">{picker}{run && <label>比较对象 <Select aria-label="比较对象" value={other?.id ?? ''} style={{minWidth:190}} onChange={setCompare}
          options={[{value:'',label:'同场景基准'},...peers.map(r=>({value:r.id,label:describeRun(r)}))]} /></label>}</Space>
        {warning}{run ? <MarketComparison run={run} other={other} /> : <NoMarketRun sceneId={sceneId} readOnly={readOnly} />}
      </div>
      {run && <PolicyRunOutcomes run={run} other={other} />}
    </section></div>
  if(section==='trace') return <div className="scene-section"><div className="scene-section-heading"><h2>过程追溯</h2></div>
    <section className="scene-panel"><div className="scene-panel-title"><div><h3>推演记录与结算追溯</h3></div>{picker}</div>
      {warning}{run ? <MarketTrace run={run}/> : <NoMarketRun sceneId={sceneId}/>}</section></div>
  return <MarketPolicySection sceneId={sceneId} result={run} records={records} picker={picker} onComplete={complete} historyError={error}/>
}
