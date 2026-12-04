import { Checkbox, Empty } from 'antd'
import { SlidersHorizontal } from 'lucide-react'
import { useRef, useState } from 'react'
import { useScenePolicy } from '../useScenePolicy'
import type { PolicyValues } from '../policyParameters'
import type { CausalTraceSnapshot } from './CausalTracePanel'
import { GameEquilibriumPanel, type ConflictComparison } from './GameEquilibriumPanel'
import { IncentiveCompatibilityPanel } from './IncentiveCompatibilityPanel'
import { LoadResponsePanel } from './LoadResponsePanel'
import { VppEventPanel } from './VppEventPanel'
import { PolicyParameterPanel } from './PolicyParameterPanel'
import { StakeholderBenefitsPanel, type StakeholderBenefitsPanelHandle } from './StakeholderBenefitsPanel'

export function ScenePolicySection({ sceneId, actors, availablePolicies, currentPolicies, onToolsChange, onComparisonChange, onTraceChange }: {
  sceneId: string; actors: string[]; availablePolicies: string[]; currentPolicies: string[]
  onToolsChange: (items: string[]) => void
  onComparisonChange: (value: ConflictComparison | null) => void
  onTraceChange: (snapshot: CausalTraceSnapshot) => void
}) {
  const { policy, save, saveError, loading } = useScenePolicy(sceneId)
  const [inputsReady, setInputsReady] = useState(false)
  const [running, setRunning] = useState(false)
  const [precheckRevision, setPrecheckRevision] = useState(0)
  const stakeholderPanelRef = useRef<StakeholderBenefitsPanelHandle>(null)
  function savePolicy(values: PolicyValues, template?: string) {
    save(values, template)
    setPrecheckRevision((revision) => revision + 1)
  }

  return <div className="scene-section">
    <div className="scene-section-heading"><h2>政策与博弈</h2></div>
    <nav className="scene-flow-nav" aria-label="政策与博弈分区">
      <a href="#policy-plan"><small>01</small><strong>政策方案</strong></a>
      <a href="#policy-response"><small>02</small><strong>主体响应</strong></a>
      <a href="#policy-game"><small>03</small><strong>均衡与冲突</strong></a>
    </nav>
    <section id="policy-plan" className="policy-flow-group" aria-labelledby="policy-plan-heading">
      <div className="scene-flow-heading"><span>01</span><h3 id="policy-plan-heading">政策方案</h3></div>
      <div className="policy-flow-content">
        <PolicyParameterPanel sceneId={sceneId} policy={policy} saveError={saveError} loading={loading || !inputsReady} running={running} onChange={savePolicy} />
        <section className="scene-panel"><div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>政策工具组合</h3></div><span>{currentPolicies.length} 项已选</span></div>
          <Checkbox.Group className="scene-policy-list" value={currentPolicies} onChange={(values) => onToolsChange(values as string[])}>
            {availablePolicies.map((item) => <Checkbox key={item} value={item}>{item}</Checkbox>)}
          </Checkbox.Group>
          {!availablePolicies.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无场景政策模板" />}
        </section>
      </div>
    </section>
    <section id="policy-response" className="policy-flow-group" aria-labelledby="policy-response-heading">
      <div className="scene-flow-heading"><span>02</span><h3 id="policy-response-heading">主体响应</h3></div>
      <div className="policy-flow-content">
        <StakeholderBenefitsPanel sceneId={sceneId} ref={stakeholderPanelRef} onChange={() => setPrecheckRevision((revision) => revision + 1)} />
        <IncentiveCompatibilityPanel sceneId={sceneId} revision={precheckRevision} onCurrentChange={(group, value) => stakeholderPanelRef.current?.updateCurrent(group, value)} />
        <LoadResponsePanel sceneId={sceneId} peakValleySpread={Number(policy.values.peakValleySpread)} compensation={Number(policy.values.compensation)}
          onPolicyChange={(key, value) => savePolicy({ ...policy.values, [key]: value })} />
        {sceneId === 'vpp' && <VppEventPanel compensation={Number(policy.values.compensation)} />}
      </div>
    </section>
    <section id="policy-game" className="policy-flow-group" aria-labelledby="policy-game-heading">
      <div className="scene-flow-heading"><span>03</span><h3 id="policy-game-heading">均衡与冲突</h3></div>
      <div className="policy-flow-content">
        <GameEquilibriumPanel sceneId={sceneId} actors={actors} policy={policy} running={running}
          onRunningChange={setRunning} onReady={() => setInputsReady(true)} onComparisonChange={onComparisonChange}
          onTraceChange={(game, runPolicy) => onTraceChange({ game, policy: runPolicy.values, template: runPolicy.template })} />
      </div>
    </section>
  </div>
}
