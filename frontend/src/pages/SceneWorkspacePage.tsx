import { Button, Checkbox, Empty, Progress, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { ArrowRight, ChartNoAxesCombined, ClipboardList, FileSpreadsheet, FileText, GitBranch, History, LayoutDashboard, MapPin, Play, Plus, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { ScenarioOverviewStrip } from '../components/ScenarioOverviewStrip'
import { PolicyParameterPanel, type PolicyParameterPanelHandle } from '../components/PolicyParameterPanel'
import { PolicyOptimizationPanel } from '../components/PolicyOptimizationPanel'
import { StakeholderBenefitsPanel, type StakeholderBenefitsPanelHandle } from '../components/StakeholderBenefitsPanel'
import { IncentiveCompatibilityPanel } from '../components/IncentiveCompatibilityPanel'
import { LoadResponsePanel } from '../components/LoadResponsePanel'
import { GameEquilibriumPanel, type ConflictComparison } from '../components/GameEquilibriumPanel'
import { CausalTracePanel, type CausalTraceSnapshot } from '../components/CausalTracePanel'
import { api, type Task } from '../api'
import { saveCausalTrace, storedCausalTrace } from '../causalTrace'
import { RunningDataOverview } from './RunningDataOverview'
import { evaluationDimensions, scenarios } from '../data'
import { scenarioDashboardData, type DashboardTask, type ScenarioDashboardData } from '../dashboardData'
import type { PrototypeContext } from '../prototypeScenes'
import { sceneProfiles } from '../sceneProfiles'
import { storedPolicyTemplate, storedPolicyValues } from '../policyParameters'

const sections = [
  { id: 'data', label: '运行数据总览', icon: LayoutDashboard },
  { id: 'policy', label: '政策与博弈', icon: SlidersHorizontal },
  { id: 'evaluation', label: '效能评估与对比', icon: ChartNoAxesCombined },
  { id: 'trace', label: '过程追溯', icon: History },
]

const columns: ColumnsType<DashboardTask> = [
  { title: '任务名称', dataIndex: 'name', render: (value: string) => <strong>{value}</strong> },
  { title: '仿真阶段', dataIndex: 'phase' },
  { title: '进度', dataIndex: 'progress', width: 160, render: (value: number) => <Progress percent={value} size="small" strokeColor="#6366f1" /> },
  { title: '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === '运行中' ? 'processing' : value === '已完成' ? 'success' : 'default'}>{value}</Tag> },
  { title: '更新时间', dataIndex: 'updated' },
]

function formatPayoff(value: number) { return String(Number(value.toFixed(2))) }
function formatPayoffDelta(value: number) {
  const rounded = Number(value.toFixed(2))
  return `${rounded > 0 ? '+' : ''}${rounded}`
}

export function SceneWorkspacePage() {
  const { sceneId, section } = useParams()
  const { hash } = useLocation()
  const { customScenes } = useOutletContext<PrototypeContext>()
  const navigate = useNavigate()
  const [selectedPolicies, setSelectedPolicies] = useState<Record<string, string[]>>({})
  const [precheckRevision, setPrecheckRevision] = useState(0)
  const [evaluationAttemptSceneId, setEvaluationAttemptSceneId] = useState<string | null>(null)
  const [conflictComparisons, setConflictComparisons] = useState<Record<string, ConflictComparison | null>>({})
  const [traceSnapshots, setTraceSnapshots] = useState<Record<string, CausalTraceSnapshot | null>>({})
  const [openTraceSceneId, setOpenTraceSceneId] = useState<string | null>(null)
  const [backendTasks, setBackendTasks] = useState<Task[]>([])
  const [runtimeDashboards, setRuntimeDashboards] = useState<Record<string, ScenarioDashboardData>>({})
  const policyPanelRef = useRef<PolicyParameterPanelHandle>(null)
  const stakeholderPanelRef = useRef<StakeholderBenefitsPanelHandle>(null)
  const scene = [...scenarios, ...customScenes].find((item) => item.id === sceneId)
  useEffect(() => {
    if (section === 'evaluation' && hash === '#evaluation-comparison') {
      document.getElementById('evaluation-comparison')?.scrollIntoView({ block: 'start' })
    }
  }, [section, hash])
  useEffect(() => {
    if (section !== 'trace' || !sceneId) return
    let active = true
    void api.tasks(sceneId).then((items) => { if (active) setBackendTasks(items) }).catch(() => {})
    void api.trace(sceneId).then((record) => {
      if (!active || !record.game || !record.result) return
      const snapshot: CausalTraceSnapshot = {
        game: {
          actors: record.game.actors, beforeInputs: record.game.before, afterInputs: record.game.after,
          before: record.result.before[0] ?? null, after: record.result.after[0] ?? null,
          trajectory: record.result.trajectory,
        },
        policy: record.policy.values ?? storedPolicyValues(sceneId),
        template: record.policy.template || storedPolicyTemplate(sceneId),
      }
      setTraceSnapshots((current) => ({ ...current, [sceneId]: snapshot }))
    }).catch(() => {})
    return () => { active = false }
  }, [section, sceneId])
  useEffect(() => {
    if (section !== 'policy' || !sceneId) return
    let active = true
    void api.document<string[]>(sceneId, 'policy-tools').then((items) => {
      if (active) setSelectedPolicies((current) => ({ ...current, [sceneId]: items }))
    }).catch(() => {})
    return () => { active = false }
  }, [section, sceneId])
  useEffect(() => {
    if (!sceneId) return
    let active = true
    void api.document<ScenarioDashboardData>(sceneId, 'runtime-data').then((data) => {
      if (active) setRuntimeDashboards((current) => ({ ...current, [sceneId]: data }))
    }).catch(() => {})
    return () => { active = false }
  }, [sceneId])
  if (!scene) return <Navigate to="/scenes/offshore/data" replace />
  if (section === 'comparison') return <Navigate to={`/scenes/${scene.id}/evaluation#evaluation-comparison`} replace />
  if (!sections.some((item) => item.id === section)) return <Navigate to="/scenes/offshore/data" replace />

  const dashboard = runtimeDashboards[scene.id] ?? scenarioDashboardData[scene.id]
  const traceTasks: DashboardTask[] = backendTasks.filter((task) => task.sceneId === scene.id).map((task) => ({
    key: task.id, name: task.name, phase: task.phase, progress: task.progress,
    status: task.status as DashboardTask['status'], updated: task.updated,
  }))
  const traceSnapshot = traceSnapshots[scene.id] ?? storedCausalTrace(scene.id)
  const profile = sceneProfiles[scene.id]
  const Icon = 'icon' in scene ? scene.icon : FileSpreadsheet
  const currentPolicies = selectedPolicies[scene.id] ?? []
  const conflictComparison = conflictComparisons[scene.id]
  const comparisonActors = profile?.actors ?? ['发电主体', '电网主体', '用户主体', '储能主体']
  const payoffRows = comparisonActors.map((actor) => conflictComparison?.find((item) => item.actor === actor))
  const worsenedPayoffs = conflictComparison?.filter(({ beforePayoff, afterPayoff }) => afterPayoff < beforePayoff - 1e-9).length
  const conflictHotspots = conflictComparison?.filter(({ before, after }) => before > 0 || after > 0)
  const beforeConflictCount = conflictComparison?.filter(({ before }) => before > 0).length
  const afterConflictCount = conflictComparison?.filter(({ after }) => after > 0).length
  const radarOption = {
    radar: { radius: '62%', center: ['50%', '51%'], indicator: evaluationDimensions.map((name) => ({ name, max: 100 })),
      splitNumber: 4, splitArea: { areaStyle: { color: ['#f8fafc', '#fff'] } }, axisLine: { lineStyle: { color: '#e0e7ff' } }, splitLine: { lineStyle: { color: '#e0e7ff' } } },
    series: [{ type: 'radar', data: [] }],
  }
  const payoffChartOption = {
    animationDuration: 250,
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value: number) => `${formatPayoff(value)} 分` },
    legend: { top: 0, right: 10 },
    grid: { left: 12, right: 16, top: 47, bottom: 12, containLabel: true },
    xAxis: { type: 'category', data: comparisonActors, axisLabel: { interval: 0, width: 110, overflow: 'truncate' } },
    yAxis: { type: 'value', name: '相对效用分' },
    series: [
      { name: '政策前', type: 'bar', barMaxWidth: 34, itemStyle: { color: '#6676d6' }, data: payoffRows.map((row) => row?.beforePayoff ?? null) },
      { name: '政策后', type: 'bar', barMaxWidth: 34, itemStyle: { color: '#178777' }, data: payoffRows.map((row) => row?.afterPayoff ?? null) },
    ],
  }

  return <div className="scene-workspace">
    <div className="scene-intro">
      <div className="scene-title"><span className="scene-title-icon"><Icon size={22} /></span><div><span className="scene-location"><MapPin size={13} />{scene.location}</span><h1>{scene.name}</h1><p>{scene.description}</p></div></div>
      <div className="scene-intro-actions"><Button icon={<Plus size={16} />} onClick={() => navigate('/new', { state: { sceneId: scene.id } })}>新建仿真</Button><Button icon={<ChartNoAxesCombined size={16} />} onClick={() => navigate('/evaluation')}>方案比选</Button><Button icon={<FileText size={16} />} onClick={() => navigate('/reports', { state: { sceneId: scene.id } })}>报告</Button></div>
    </div>

    <ScenarioOverviewStrip dashboard={dashboard} rowCount={'rowCount' in scene ? scene.rowCount : undefined} />

    <nav className="scene-tabs" aria-label="场景功能">
      {sections.map(({ id, label, icon: TabIcon }) => <NavLink key={id} to={'/scenes/' + scene.id + '/' + id} className={section === id ? 'active' : ''}><TabIcon size={17} /><span>{label}</span></NavLink>)}
    </nav>

    {section === 'data' && <RunningDataOverview sceneId={scene.id} dashboardOverride={runtimeDashboards[scene.id]} />}

    {section === 'evaluation' && <div className="scene-section">
      <div className="scene-section-heading"><div><span>协同治理评估</span><h2>效能评估与对比</h2></div><span className="scene-section-meta">八维指标体系</span></div>
      <nav className="scene-flow-nav evaluation-flow-nav" aria-label="效能评估与对比分区">
        <a href="#evaluation-assessment"><small>01</small><span><strong>单方案效能评估</strong><span>综合评分 · 诊断结论</span></span></a>
        <a href="#evaluation-comparison"><small>02</small><span><strong>政策前后与方案对比</strong><span>实施效果 · 主体收益</span></span></a>
      </nav>
      <section id="evaluation-assessment" className="evaluation-flow-group" aria-labelledby="evaluation-assessment-heading">
        <div className="evaluation-assessment-header">
          <div className="scene-flow-heading"><span>01</span><h3 id="evaluation-assessment-heading">单方案效能评估</h3></div>
          <Button type="primary" icon={<Play size={15} />} onClick={() => {
            void api.algorithm('efficacy', { sceneId: scene.id }).catch(() => setEvaluationAttemptSceneId(scene.id))
          }}>执行效能评估</Button>
        </div>
        <div className="evaluation-flow-content">
          {evaluationAttemptSceneId === scene.id && <span className="evaluation-run-status" role="status">无法执行评估</span>}
          <div className="scene-two-column">
            <section className="scene-panel score-panel"><div className="scene-panel-title"><div><ChartNoAxesCombined size={18} /><h3>综合效能评分</h3></div><span>百分制</span></div><div className="score-placeholder">--<small>/ 100</small></div><ReactECharts option={radarOption} style={{ height: 280, width: '100%' }} /></section>
            <section className="scene-panel diagnosis-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>诊断结论</h3></div><span>短板定位</span></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无效能评估结果" /><div className="scene-focus"><strong>本场景分析重点</strong>{(profile?.focus ?? ['场景数据校验', '仿真结果评估']).map((item) => <span key={item}><ArrowRight size={14} />{item}</span>)}</div></section>
          </div>
        </div>
      </section>
      <section id="evaluation-comparison" className="evaluation-flow-group" aria-labelledby="evaluation-comparison-heading">
        <div className="scene-flow-heading"><span>02</span><h3 id="evaluation-comparison-heading">政策前后与方案对比</h3></div>
        <div className="evaluation-flow-content">
          <section className="comparison-board" aria-label="政策实施前后对比看板">
            <div className="scene-panel-title"><div><ChartNoAxesCombined size={18} /><h3>政策实施前后对比看板</h3></div><span>同口径对照</span></div>
            <div className="comparison-board-columns">
              <section className="scene-panel comparison-board-column" aria-label="政策前状态">
                <h4>政策前 <small>初始状态</small></h4>
                <div className="comparison-board-score"><span>综合效能得分</span><strong>-- <small>/ 100</small></strong></div>
                <div className="comparison-board-metrics"><h5>八维效能指标</h5>{evaluationDimensions.map((item) => <div key={item}><span>{item}</span><strong>--</strong></div>)}</div>
                <div className="comparison-board-conflicts"><h5>原始冲突热点 <span>{beforeConflictCount === undefined ? '--' : `${beforeConflictCount} 处`}</span></h5>
                  {conflictHotspots?.filter(({ before }) => before > 0).map(({ actor, before }) => <div key={actor}><span>{actor}</span><strong>{Number(before.toFixed(2))} 分</strong></div>)}
                </div>
              </section>
              <section className="scene-panel comparison-board-column comparison-board-delta" aria-label="指标变化量">
                <h4>变化量 <small>Δ 政策后 − 政策前</small></h4>
                <div className="comparison-board-score"><span>综合效能 Δ</span><strong>--</strong></div>
                <div className="comparison-board-metrics"><h5>八维效能 Δ</h5>{evaluationDimensions.map((item) => <div key={item}><span>{item}</span><strong>--</strong></div>)}</div>
                <div className="comparison-board-conflicts"><h5>冲突热点变化 <span>{beforeConflictCount === undefined || afterConflictCount === undefined ? '--' : `${afterConflictCount - beforeConflictCount > 0 ? '+' : ''}${afterConflictCount - beforeConflictCount} 处`}</span></h5>
                  {conflictComparison && <div><span>已消解</span><strong>{conflictComparison.filter(({ before, after }) => before > 0 && after === 0).length} 处</strong></div>}
                </div>
              </section>
              <section className="scene-panel comparison-board-column" aria-label="政策后状态">
                <h4>政策后 <small>实施状态</small></h4>
                <div className="comparison-board-score"><span>综合效能得分</span><strong>-- <small>/ 100</small></strong></div>
                <div className="comparison-board-metrics"><h5>八维效能指标</h5>{evaluationDimensions.map((item) => <div key={item}><span>{item}</span><strong>--</strong></div>)}</div>
                <div className="comparison-board-conflicts"><h5>消解后冲突态势 <span>{afterConflictCount === undefined ? '--' : `${afterConflictCount} 处待处理`}</span></h5>
                  {conflictHotspots?.map(({ actor, before, after }) => <div key={actor}><span>{actor}</span><Tag color={after === 0 ? 'success' : before === 0 ? 'error' : 'warning'}>{after === 0 ? '已消解' : before === 0 ? '新增' : '仍存在'}</Tag></div>)}
                </div>
              </section>
            </div>
          </section>
          <section className="scene-panel payoff-comparison-panel" aria-label="各主体收益变化对比">
            <div className="scene-panel-title"><div><ChartNoAxesCombined size={18} /><h3>各主体收益变化对比</h3></div><span>均衡下相对效用分</span></div>
            <div className="payoff-comparison-chart" aria-label="各主体政策前后收益柱状图">
              {conflictComparison ? <ReactECharts option={payoffChartOption} notMerge style={{ height: 290, width: '100%' }} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无收益对比结果" />}
            </div>
            <div className="payoff-comparison-scroll"><table className="payoff-comparison-table">
              <thead><tr><th scope="col">参与主体</th><th scope="col">政策前收益</th><th scope="col">政策后收益</th><th scope="col">Δ 收益</th><th scope="col">变化状态</th></tr></thead>
              <tbody>{comparisonActors.map((actor, index) => {
                const row = payoffRows[index]
                const delta = row ? row.afterPayoff - row.beforePayoff : null
                return <tr key={actor}><th scope="row">{actor}</th><td>{row ? formatPayoff(row.beforePayoff) : '--'}</td><td>{row ? formatPayoff(row.afterPayoff) : '--'}</td>
                  <td className={delta === null ? '' : delta < -1e-9 ? 'payoff-negative' : delta > 1e-9 ? 'payoff-positive' : ''}>{delta === null ? '--' : formatPayoffDelta(delta)}</td>
                  <td>{delta === null ? '--' : <Tag color={delta < -1e-9 ? 'error' : delta > 1e-9 ? 'success' : 'default'}>{delta < -1e-9 ? '恶化' : delta > 1e-9 ? '改善' : '不变'}</Tag>}</td></tr>
              })}</tbody>
            </table></div>
            {worsenedPayoffs !== undefined && <div className="payoff-comparison-summary" role="status">{worsenedPayoffs === 0 ? '所有主体收益均未恶化' : `${worsenedPayoffs} 个主体收益下降，未达到全部主体不恶化目标`}</div>}
          </section>
        </div>
      </section>
    </div>}

    {section === 'policy' && <div className="scene-section">
      <div className="scene-section-heading"><div><span>政策模拟与主体行为</span><h2>政策与博弈</h2></div></div>
      <nav className="scene-flow-nav" aria-label="政策与博弈分区">
        <a href="#policy-plan"><small>01</small><span><strong>政策方案</strong><span>参数配置 · 优化推荐 · 工具组合</span></span></a>
        <a href="#policy-response"><small>02</small><span><strong>主体响应</strong><span>利益诉求 · 预校验 · 负荷响应</span></span></a>
        <a href="#policy-game"><small>03</small><span><strong>均衡与冲突</strong><span>均衡推演 · 冲突消解</span></span></a>
      </nav>
      <section id="policy-plan" className="policy-flow-group" aria-labelledby="policy-plan-heading">
        <div className="scene-flow-heading"><span>01</span><h3 id="policy-plan-heading">政策方案</h3></div>
        <div className="policy-flow-content">
          <PolicyParameterPanel key={scene.id} sceneId={scene.id} ref={policyPanelRef} onChange={() => setPrecheckRevision((revision) => revision + 1)} />
          <div className="policy-plan-secondary">
            <PolicyOptimizationPanel key={scene.id} sceneId={scene.id} onApply={(values) => policyPanelRef.current?.applyRecommendation(values)} />
            <section className="scene-panel"><div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>政策工具组合</h3></div><span>{currentPolicies.length} 项已选</span></div><Checkbox.Group className="scene-policy-list" value={currentPolicies} onChange={(values) => { const items = values as string[]; setSelectedPolicies((old) => ({ ...old, [scene.id]: items })); void api.saveDocument(scene.id, 'policy-tools', items) }}>{(profile?.policies ?? []).map((item) => <Checkbox key={item} value={item}>{item}</Checkbox>)}</Checkbox.Group>{!profile && <Empty description="暂无场景政策模板" />}</section>
          </div>
        </div>
      </section>
      <section id="policy-response" className="policy-flow-group" aria-labelledby="policy-response-heading">
        <div className="scene-flow-heading"><span>02</span><h3 id="policy-response-heading">主体响应</h3></div>
        <div className="policy-flow-content">
          <StakeholderBenefitsPanel key={scene.id} sceneId={scene.id} ref={stakeholderPanelRef} onChange={() => setPrecheckRevision((revision) => revision + 1)} />
          <IncentiveCompatibilityPanel key={scene.id} sceneId={scene.id} revision={precheckRevision} onCurrentChange={(group, value) => stakeholderPanelRef.current?.updateCurrent(group, value)} />
          <LoadResponsePanel key={scene.id} sceneId={scene.id} onPeakValleyChange={(value) => policyPanelRef.current?.updatePeakValleySpread(value)} />
        </div>
      </section>
      <section id="policy-game" className="policy-flow-group" aria-labelledby="policy-game-heading">
        <div className="scene-flow-heading"><span>03</span><h3 id="policy-game-heading">均衡与冲突</h3></div>
        <div className="policy-flow-content">
          <GameEquilibriumPanel key={scene.id} sceneId={scene.id} actors={comparisonActors}
            onComparisonChange={(value) => setConflictComparisons((current) => ({ ...current, [scene.id]: value }))}
            onTraceChange={(game) => {
              if (!game) return
              const snapshot = { game, policy: storedPolicyValues(scene.id), template: storedPolicyTemplate(scene.id) }
              saveCausalTrace(scene.id, snapshot)
              setTraceSnapshots((current) => ({ ...current, [scene.id]: snapshot }))
            }} />
        </div>
      </section>
    </div>}

    {section === 'trace' && <div className="scene-section">
      <div className="scene-section-heading"><div><span>仿真过程与任务</span><h2>过程追溯</h2></div>
        <Button icon={<GitBranch size={16} />} aria-expanded={openTraceSceneId === scene.id}
          onClick={() => setOpenTraceSceneId((current) => current === scene.id ? null : scene.id)}>
          {openTraceSceneId === scene.id ? '收起推演全链条' : '查看推演全链条'}
        </Button>
      </div>
      {openTraceSceneId === scene.id && <CausalTracePanel snapshot={traceSnapshot}
        policy={storedPolicyValues(scene.id)} template={storedPolicyTemplate(scene.id)} />}
      <section className="scene-panel"><div className="scene-panel-title"><div><History size={18} /><h3>近期仿真任务</h3></div><span>{traceTasks.length} 项</span></div><Table columns={columns} dataSource={traceTasks} pagination={false} scroll={{ x: 780 }} locale={{ emptyText: '暂无仿真任务' }} /></section>
      <section className="scene-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>运行过程记录</h3></div></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无可追溯的运行记录" /></section>
    </div>}
  </div>
}

