import { ScenePolicyLayout } from './ScenePolicyLayout'
import { Checkbox, Empty } from 'antd'
import { SlidersHorizontal } from 'lucide-react'
import { useRef, useState } from 'react'
import { useScenePolicy } from '../useScenePolicy'
import type { PolicyValues } from '../policyParameters'
import type { CausalTraceSnapshot } from './CausalTracePanel'
import { GameEquilibriumPanel, type ConflictComparison } from './GameEquilibriumPanel'
import { IncentiveCompatibilityPanel } from './IncentiveCompatibilityPanel'
import { LoadResponsePanel } from './LoadResponsePanel'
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

  return <ScenePolicyLayout plan={<>
    <PolicyParameterPanel sceneId={sceneId} policy={policy} saveError={saveError} loading={loading || !inputsReady} running={running} onChange={savePolicy} />
    <section className="scene-panel"><div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>政策工具组合</h3></div><span>{currentPolicies.length} 项已选</span></div>
      <Checkbox.Group className="scene-policy-list" value={currentPolicies} onChange={(values) => onToolsChange(values as string[])}>
        {availablePolicies.map((item) => <Checkbox key={item} value={item}>{item}</Checkbox>)}
      </Checkbox.Group>
      {!availablePolicies.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无场景政策模板" />}
    </section>
  </>} response={<>
    <StakeholderBenefitsPanel sceneId={sceneId} ref={stakeholderPanelRef} onChange={() => setPrecheckRevision(revision => revision + 1)} />
    <IncentiveCompatibilityPanel sceneId={sceneId} revision={precheckRevision} onCurrentChange={(group, value) => stakeholderPanelRef.current?.updateCurrent(group, value)} />
    <LoadResponsePanel sceneId={sceneId} peakValleySpread={Number(policy.values.peakValleySpread)} compensation={Number(policy.values.compensation)}
      onPolicyChange={(key, value) => savePolicy({ ...policy.values, [key]: value })} />
  </>} game={<GameEquilibriumPanel sceneId={sceneId} actors={actors} policy={policy} running={running}
    onRunningChange={setRunning} onReady={() => setInputsReady(true)} onComparisonChange={onComparisonChange}
    onTraceChange={(game, runPolicy) => onTraceChange({ game, policy: runPolicy.values, template: runPolicy.template })} />} />
}
