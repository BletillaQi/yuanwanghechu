import { Button, InputNumber, Select, Slider } from 'antd'
import { ChevronDown, ChevronUp, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { PolicyOptimizationPanel } from './PolicyOptimizationPanel'
import { customPolicyTemplate as customTemplate, optimizedPolicyTemplate, policyCategories as categories, policyDefaults, policyTemplates as templates, responseCompensation, type PolicyCategory, type PolicySnapshot, type PolicyValues } from '../policyParameters'

export function PolicyParameterPanel({ sceneId, policy, saveError, loading, running, onChange, integration }: {
  sceneId: string; policy: PolicySnapshot; saveError: boolean; loading: boolean; running: boolean
  integration?: {
    onRun: () => void; metadata: ReactNode; notice: string; runDisabled?: boolean
    recommendation: ReactNode
  }
  onChange: (values: PolicyValues, template?: string) => void
}) {
  const { values, template: selectedTemplate } = policy
  const [recommendationsOpen, setRecommendationsOpen] = useState(false)
  const update = (key: string, value: number | string) => {
    onChange({ ...values, [key]: value })
  }
  const resetCategory = (category: PolicyCategory) => {
    onChange({ ...values, ...Object.fromEntries(category.fields.map((field) =>
      [field.key, 'options' in field ? field.options[0] : 0])) })
  }
  const loadTemplate = (name: string) => {
    onChange({ ...policyDefaults(), ...values, ...templates[name] }, name)
  }

  return <section className="scene-panel policy-parameter-panel">
    <div className="scene-panel-title policy-run-heading"><div><SlidersHorizontal size={18} /><h3>当前方案参数</h3></div>
      <Button type="primary" icon={<Play size={15} />} htmlType={integration ? 'button' : 'submit'} form={integration ? undefined : 'scene-game-form'} onClick={integration?.onRun} disabled={loading || integration?.runDisabled} loading={running}>运行主体推演</Button>
    </div>
    {saveError && <div role="alert">后端保存失败，修改仅保留在当前浏览器。</div>}
    {integration?.metadata}
    <fieldset className="policy-edit-fields" disabled={loading || running}>
    <div className="policy-template-bar">
      <label htmlFor="policy-template-select">政策模板</label><Select id="policy-template-select" value={selectedTemplate} options={[{ value: customTemplate, label: customTemplate }, ...(selectedTemplate === optimizedPolicyTemplate ? [{ value: optimizedPolicyTemplate, label: optimizedPolicyTemplate, disabled: true }] : []), ...Object.keys(templates).map((name) => ({ value: name, label: `${name}（示例）` }))]} onChange={loadTemplate} />
      <label htmlFor="policy-compensation">{responseCompensation.label}</label>
      <InputNumber id="policy-compensation" min={responseCompensation.min} max={responseCompensation.max} step={responseCompensation.step} value={Number(values.compensation)} addonAfter={responseCompensation.unit} onChange={(value) => update('compensation', value ?? 0)} />
      <Button aria-expanded={recommendationsOpen} aria-controls="policy-recommendations" icon={recommendationsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />} onClick={() => setRecommendationsOpen(!recommendationsOpen)}>按目标推荐参数</Button>
    </div>
    <div id="policy-recommendations" hidden={!recommendationsOpen}>
      {integration ? integration.recommendation : <PolicyOptimizationPanel sceneId={sceneId} onApply={(next) => {
        onChange({ ...values, ...next }, optimizedPolicyTemplate)
        setRecommendationsOpen(false)
      }} />}
    </div>
    {integration && <p className="policy-application-note">{integration.notice}</p>}
    <div className="policy-tools-heading"><strong>五类政策工具参数</strong><Button type="text" size="small" icon={<RotateCcw size={14} />} onClick={() => onChange({ ...values, ...policyDefaults() })}>重置全部</Button></div>
    <div className="policy-category-list">
      {categories.map((category) => <div key={category.key} className="policy-category-row">
        <div className="policy-category-heading"><h4>{category.label}</h4><Button type="text" size="small" icon={<RotateCcw size={14} />} onClick={() => resetCategory(category)} aria-label={`重置${category.label}参数`} title={`重置${category.label}参数`} /></div>
        <div className="policy-parameter-fields">
          {category.fields.map((field) => <label key={field.key} className="policy-parameter-field">
            <span>{field.label}</span>
            {'options' in field ? <Select value={values[field.key] as string} options={field.options.map((option) => ({ value: option }))} onChange={(value) => update(field.key, value)} /> :
              <div className="policy-numeric-control"><Slider min={field.min} max={field.max} step={field.step} value={values[field.key] as number} onChange={(value) => update(field.key, value)} />
                <InputNumber min={field.min} max={field.max} step={field.step} value={values[field.key] as number} addonAfter={field.unit} onChange={(value) => update(field.key, value ?? field.min)} /></div>}
          </label>)}
        </div>
      </div>)}
    </div>
    </fieldset>
  </section>
}
