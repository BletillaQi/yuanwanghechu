import { Button, Drawer, Input, Select, Space } from 'antd'
import { useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { type MarketContext, type MarketRun, type MarketRunInfo, type Scheme } from '../marketRuns'
import { customPolicyTemplate, optimizedPolicyTemplate, policyCategories, policySource, type PolicyValues } from '../policyParameters'
import { sceneProfiles } from '../sceneProfiles'
import { initialContext, isSceneExample, sceneExamples } from '../policyModels'
import { useScenePolicy } from '../useScenePolicy'
import { useSceneDocument } from '../useSceneDocument'
import { saveCausalTrace } from '../causalTrace'
import { ScenePolicyLayout } from './ScenePolicyLayout'
import { PolicyParameterPanel } from './PolicyParameterPanel'
import { PolicyOptimizationPanel } from './PolicyOptimizationPanel'
import { StakeholderBenefitsPanel, type StakeholderBenefitsPanelHandle } from './StakeholderBenefitsPanel'
import { IncentiveCompatibilityPanel } from './IncentiveCompatibilityPanel'
import { LoadResponsePanel } from './LoadResponsePanel'
import { GameEquilibriumPanel } from './GameEquilibriumPanel'
import { MarketGameResults } from './MarketGameResults'
import { MarketDataSource } from './MarketDataSource'

export function MarketPolicySection({ sceneId, result, records, picker, onComplete, historyError }: {
  sceneId: string;
  result: MarketRun | null; records: MarketRunInfo[]; picker: ReactNode; onComplete: (run: MarketRun) => void; historyError: string
}) {
  const { policy, save, loading, saveError } = useScenePolicy(sceneId)
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [configurationOpen, setConfigurationOpen] = useState(false)
  const [context, setContext] = useState<MarketContext>(() => initialContext(sceneId))
  const [contextReady, setContextReady] = useState(false)
  useSceneDocument<MarketContext>(sceneId, 'market-context', setContext, () => setContextReady(true))
  const [running, setRunning] = useState(false)
  const [manualRunning, setManualRunning] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [gameMode, setGameMode] = useState('market')
  const benefits = useRef<StakeholderBenefitsPanelHandle>(null)
  const fields = ['compensation', ...policyCategories.flatMap(c => c.fields.map(f => f.key))]
  const values = Object.fromEntries(fields.map(key => [key, policy.values[key] ?? 0]))
  const name = String(policy.values.schemeName ?? '当前方案')
  const missingContext = context.scene.schema !== 'asset-policy-v1' || context.scene.id !== sceneId
  const runIssue = !name.trim() ? '请填写方案名称。' : ''
  const scheme: Scheme = { model: 'asset-policy', name: name.trim(), source: policySource(policy.template), tools: [], values, workspacePolicy: policy }
  const changed = result && (JSON.stringify([result.scheme.name, result.scheme.tools, result.scheme.values]) !== JSON.stringify([scheme.name, scheme.tools, scheme.values]) ||
    (result.scheme.workspacePolicy && JSON.stringify(result.scheme.workspacePolicy) !== JSON.stringify(policy)))
  function changePolicy(next: PolicyValues, template?: string) {
    save(next, template)
    setError('')
    setRevision(v => v + 1)
  }
  function adopt(next: PolicyValues) {
    changePolicy({ ...policy.values, ...next, schemeName: '推荐方案' }, optimizedPolicyTemplate)
  }
  function applyExamplePolicy() {
    const example = sceneExamples[sceneId]
    changePolicy({ ...policy.values, ...example.policy, schemeName: example.label + '样例（模拟）' }, customPolicyTemplate)
  }
  async function run() {
    if (running || loading || !contextReady || runIssue) return
    if (missingContext) {
      setError('尚未启动推演：当前场景缺少适用于五类政策推演的基础数据。请通过“配置场景数据”补齐设备容量、负荷出力、成本和交易基础数据，保存后再运行。')
      return
    }
    setRunning(true)
    setError('')
    try {
      onComplete(await api.evaluateScheme(sceneId, scheme))
      setGameMode('market')
    } catch (err) { setError(err instanceof Error ? err.message : '推演失败') }
    finally { setRunning(false) }
  }
  const selectRecord = <div className="policy-run-selection">
    {picker}
    {result && <span>{result.sceneName}</span>}
    {changed && <span role="status">当前方案已修改，下方显示所选历史推演。</span>}
    {historyError && <span role="alert">{historyError}</span>}
  </div>
  return <><ScenePolicyLayout plan={<>
    <PolicyParameterPanel sceneId={sceneId} policy={policy} saveError={saveError}
      loading={loading || !contextReady} running={running} onChange={changePolicy}
      integration={{
        onRun: () => void run(),
        runDisabled: !!runIssue,
        notice: '五类政策参数直接用于资产扩容、价格结算、补贴与碳成本及运行约束计算。收益由场景基础数据和运行结果生成。N-1 目前仅作供需容量筛查。',
        metadata: <><Space wrap className="policy-run-selection"><label>方案名称 <Input aria-label="方案名称" value={name} disabled={running || loading} maxLength={80} onChange={e => changePolicy({...policy.values, schemeName:e.target.value}, policy.template)} /></label>
          <span>场景数据：{context.name}</span><Button type="link" disabled={running} onClick={() => setConfigurationOpen(true)}>配置场景数据</Button></Space>
          {isSceneExample(sceneId, context.scene) && <p>
            <Button disabled={running || loading} onClick={applyExamplePolicy}>填入配套样例政策</Button>
            <span>将替换当前方案参数，随后点击“运行主体推演”。</span>
          </p>}
          {loading || !contextReady ? <p role="status">正在读取政策与场景配置…</p> : <>
            {missingContext && !error && <p role="status">当前场景尚未配置适用于五类政策推演的基础数据。请通过“配置场景数据”补齐设备、负荷、成本和交易条件，再使用当前政策参数运行推演。</p>}
            {runIssue && <p role="status">{runIssue}</p>}
          </>}
          {error && <p role="alert">{error}</p>}
        </>,
        recommendation: <PolicyOptimizationPanel sceneId={sceneId} onApply={adopt} evaluated={records} context={context} />,
      }} />
  </>} response={<>
    {selectRecord}
    <StakeholderBenefitsPanel sceneId={sceneId} market={result} ref={benefits} onChange={() => setRevision(v => v + 1)}/>
    <IncentiveCompatibilityPanel sceneId={sceneId} market={result} revision={revision} onCurrentChange={(group,value) => benefits.current?.updateCurrent(group,value)}/>
    <LoadResponsePanel sceneId={sceneId} market={result} compensation={Number(values.compensation ?? 0)} peakValleySpread={Number(policy.values.peakValleySpread)}
      onPolicyChange={(key,value) => changePolicy({...policy.values,[key]:value})}/>
  </>} game={<>
    <div className="policy-run-selection"><label>推演方式 <Select aria-label="推演方式" value={gameMode} onChange={setGameMode} options={[
      {value:'market',label:'政策驱动的主体策略推演'}, {value:'manual',label:'手工收益矩阵'},
    ]}/></label>{result && <span>当前结果 · {result.scheme.name}</span>}</div>
    {gameMode === 'market' ? <MarketGameResults sceneId={sceneId} run={result}/> : <GameEquilibriumPanel sceneId={sceneId} actors={sceneProfiles[sceneId].actors} policy={policy}
      standalone formId="manual-game-form" running={manualRunning} onRunningChange={setManualRunning} onReady={() => {}}
      onTraceChange={(game, snapshot) => saveCausalTrace(sceneId, {game, policy:snapshot.values, template:snapshot.template})}/>}
  </>}/>
    <Drawer title="配置场景数据" placement="right" width={480} open={configurationOpen || hash === '#scene-config'} onClose={() => {
      setConfigurationOpen(false)
      if (hash === '#scene-config') navigate({ hash: '#policy-plan' }, { replace: true })
    }}>
      <MarketDataSource key={sceneId} sceneId={sceneId} onSaved={next => { setContext(next); setError('') }}/>
    </Drawer>
  </>
}
