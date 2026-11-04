import { Button, Checkbox, Empty, Progress, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import ReactECharts from 'echarts-for-react'
import { ArrowRight, ChartNoAxesCombined, ClipboardList, FileSpreadsheet, FileText, History, LayoutDashboard, MapPin, Play, Plus, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { ScenarioOverviewStrip } from '../components/ScenarioOverviewStrip'
import { PolicyParameterPanel, type PolicyParameterPanelHandle } from '../components/PolicyParameterPanel'
import { PolicyOptimizationPanel } from '../components/PolicyOptimizationPanel'
import { StakeholderBenefitsPanel, type StakeholderBenefitsPanelHandle } from '../components/StakeholderBenefitsPanel'
import { IncentiveCompatibilityPanel } from '../components/IncentiveCompatibilityPanel'
import { LoadResponsePanel } from '../components/LoadResponsePanel'
import { GameEquilibriumPanel } from '../components/GameEquilibriumPanel'
import { RunningDataOverview } from './RunningDataOverview'
import { evaluationDimensions, scenarios } from '../data'
import { scenarioDashboardData, type DashboardTask } from '../dashboardData'
import type { PrototypeContext } from '../prototypeScenes'
import { sceneProfiles } from '../sceneProfiles'

const sections = [
  { id: 'data', label: '运行数据总览', icon: LayoutDashboard },
  { id: 'evaluation', label: '效能评估与对比', icon: ChartNoAxesCombined },
  { id: 'policy', label: '政策与博弈', icon: SlidersHorizontal },
  { id: 'trace', label: '过程追溯', icon: History },
]

const columns: ColumnsType<DashboardTask> = [
  { title: '任务名称', dataIndex: 'name', render: (value: string) => <strong>{value}</strong> },
  { title: '仿真阶段', dataIndex: 'phase' },
  { title: '进度', dataIndex: 'progress', width: 160, render: (value: number) => <Progress percent={value} size="small" strokeColor="#6366f1" /> },
  { title: '状态', dataIndex: 'status', render: (value: string) => <Tag color={value === '运行中' ? 'processing' : value === '已完成' ? 'success' : 'default'}>{value}</Tag> },
  { title: '更新时间', dataIndex: 'updated' },
]

export function SceneWorkspacePage() {
  const { sceneId, section } = useParams()
  const { hash } = useLocation()
  const { customScenes } = useOutletContext<PrototypeContext>()
  const navigate = useNavigate()
  const [selectedPolicies, setSelectedPolicies] = useState<Record<string, string[]>>({})
  const [precheckRevision, setPrecheckRevision] = useState(0)
  const [evaluationAttemptSceneId, setEvaluationAttemptSceneId] = useState<string | null>(null)
  const policyPanelRef = useRef<PolicyParameterPanelHandle>(null)
  const stakeholderPanelRef = useRef<StakeholderBenefitsPanelHandle>(null)
  const scene = [...scenarios, ...customScenes].find((item) => item.id === sceneId)
  useEffect(() => {
    if (section === 'evaluation' && hash === '#evaluation-comparison') {
      document.getElementById('evaluation-comparison')?.scrollIntoView({ block: 'start' })
    }
  }, [section, hash])
  if (!scene) return <Navigate to="/scenes/offshore/data" replace />
  if (section === 'comparison') return <Navigate to={`/scenes/${scene.id}/evaluation#evaluation-comparison`} replace />
  if (!sections.some((item) => item.id === section)) return <Navigate to="/scenes/offshore/data" replace />

  const dashboard = scenarioDashboardData[scene.id]
  const profile = sceneProfiles[scene.id]
  const Icon = 'icon' in scene ? scene.icon : FileSpreadsheet
  const currentPolicies = selectedPolicies[scene.id] ?? []
  const radarOption = {
    radar: { radius: '62%', center: ['50%', '51%'], indicator: evaluationDimensions.map((name) => ({ name, max: 100 })),
      splitNumber: 4, splitArea: { areaStyle: { color: ['#f8fafc', '#fff'] } }, axisLine: { lineStyle: { color: '#e0e7ff' } }, splitLine: { lineStyle: { color: '#e0e7ff' } } },
    series: [{ type: 'radar', data: [] }],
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

    {section === 'data' && <RunningDataOverview sceneId={scene.id} />}

    {section === 'evaluation' && <div className="scene-section">
      <div className="scene-section-heading"><div><span>协同治理评估</span><h2>效能评估与对比</h2></div><span className="scene-section-meta">八维指标体系</span></div>
      <nav className="scene-flow-nav evaluation-flow-nav" aria-label="效能评估与对比分区">
        <a href="#evaluation-assessment"><small>01</small><span><strong>单方案效能评估</strong><span>综合评分 · 诊断结论 · 评价维度</span></span></a>
        <a href="#evaluation-comparison"><small>02</small><span><strong>政策前后与方案对比</strong><span>政策实施前后 · 方案比选结论</span></span></a>
      </nav>
      <section id="evaluation-assessment" className="evaluation-flow-group" aria-labelledby="evaluation-assessment-heading">
        <div className="evaluation-assessment-header">
          <div className="scene-flow-heading"><span>01</span><h3 id="evaluation-assessment-heading">单方案效能评估</h3></div>
          <Button type="primary" icon={<Play size={15} />} onClick={() => setEvaluationAttemptSceneId(scene.id)}>执行效能评估</Button>
        </div>
        <div className="evaluation-flow-content">
          {evaluationAttemptSceneId === scene.id && <span className="evaluation-run-status" role="status">无法执行评估</span>}
          <div className="scene-two-column">
            <section className="scene-panel score-panel"><div className="scene-panel-title"><div><ChartNoAxesCombined size={18} /><h3>综合效能评分</h3></div><span>百分制</span></div><div className="score-placeholder">--<small>/ 100</small></div><ReactECharts option={radarOption} style={{ height: 280, width: '100%' }} /></section>
            <section className="scene-panel diagnosis-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>诊断结论</h3></div><span>短板定位</span></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无效能评估结果" /><div className="scene-focus"><strong>本场景分析重点</strong>{(profile?.focus ?? ['场景数据校验', '仿真结果评估']).map((item) => <span key={item}><ArrowRight size={14} />{item}</span>)}</div></section>
          </div>
          <section className="scene-indicators"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>评价维度</h3></div><span>八项政策效果分析维度</span></div><div>{evaluationDimensions.map((item) => <span key={item}>{item}<strong>--</strong></span>)}</div></section>
          {profile && <section className="scene-engine-grid"><section className="scene-panel"><div className="scene-panel-title"><div><FileSpreadsheet size={18} /><h3>场景专业仿真引擎</h3></div><span>{profile.regions.join(' / ')}</span></div><div className="scene-capability-list">{profile.engineCapabilities.map((item) => <div key={item}><strong>{item}</strong></div>)}</div></section><section className="scene-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>数据输入范围</h3></div><span>多源融合</span></div><div className="scene-chip-list">{profile.dataSources.map((item) => <span key={item}>{item}</span>)}</div></section></section>}
        </div>
      </section>
      <section id="evaluation-comparison" className="evaluation-flow-group" aria-labelledby="evaluation-comparison-heading">
        <div className="scene-flow-heading"><span>02</span><h3 id="evaluation-comparison-heading">政策前后与方案对比</h3></div>
        <div className="evaluation-flow-content">
          <section className="scene-panel"><div className="scene-panel-title"><div><ChartNoAxesCombined size={18} /><h3>政策实施前后</h3></div><span>同口径对照</span></div><div className="scene-comparison"><div><strong>评价指标</strong><strong>基准方案</strong><strong>政策方案</strong><strong>变化量</strong></div>{(profile?.indicators ?? []).map((item) => <div key={item}><span>{item}</span><span>--</span><span>--</span><span>--</span></div>)}{!profile && <Empty description="暂无可对比的场景指标" />}</div></section>
          <section className="scene-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>方案比选结论</h3></div></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无方案对比结果" /></section>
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
            <section className="scene-panel"><div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>政策工具组合</h3></div><span>{currentPolicies.length} 项已选</span></div><Checkbox.Group className="scene-policy-list" value={currentPolicies} onChange={(values) => setSelectedPolicies((old) => ({ ...old, [scene.id]: values as string[] }))}>{(profile?.policies ?? []).map((item) => <Checkbox key={item} value={item}>{item}</Checkbox>)}</Checkbox.Group>{!profile && <Empty description="暂无场景政策模板" />}</section>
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
          <GameEquilibriumPanel key={scene.id} sceneId={scene.id} actors={profile?.actors ?? ['发电主体', '电网主体', '用户主体', '储能主体']} />
        </div>
      </section>
    </div>}

    {section === 'trace' && <div className="scene-section"><div className="scene-section-heading"><div><span>仿真过程与任务</span><h2>过程追溯</h2></div></div><section className="scene-panel"><div className="scene-panel-title"><div><History size={18} /><h3>近期仿真任务</h3></div><span>{dashboard?.tasks.length ?? 0} 项</span></div>{dashboard ? <Table columns={columns} dataSource={dashboard.tasks} pagination={false} scroll={{ x: 780 }} /> : <Empty description="暂无仿真任务" />}</section><section className="scene-panel"><div className="scene-panel-title"><div><ClipboardList size={18} /><h3>运行过程记录</h3></div></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无可追溯的运行记录" /></section></div>}
  </div>
}
