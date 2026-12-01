import { Button, InputNumber, Select, Slider } from 'antd'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { api } from '../api'
import { customPolicyTemplate as customTemplate, optimizedPolicyTemplate, policyCategories as categories, policyDefaults, policyTemplates as templates, savePolicyValues, storedPolicyTemplate, storedPolicyValues, type PolicyCategory, type PolicyValues } from '../policyParameters'

export type PolicyParameterPanelHandle = {
  applyRecommendation: (values: PolicyValues) => void
  updatePeakValleySpread: (value: number) => void
}

export function PolicyParameterPanel({ sceneId, ref, onChange }: { sceneId: string; ref?: Ref<PolicyParameterPanelHandle>; onChange?: () => void }) {
  const [values, setValues] = useState(() => storedPolicyValues(sceneId))
  const [selectedTemplate, setSelectedTemplate] = useState(() => storedPolicyTemplate(sceneId))
  const [saveError, setSaveError] = useState(false)
  const edited = useRef(false)
  const saveQueue = useRef(Promise.resolve())
  useEffect(() => {
    let active = true
    void api.policy(sceneId).then((saved) => {
      if (!active || edited.current) return
      setValues(saved.values)
      setSelectedTemplate(saved.template)
      savePolicyValues(sceneId, saved.values, saved.template)
    }).catch(() => {})
    return () => { active = false }
  }, [sceneId])
  const persist = (next: PolicyValues, source?: string) => {
    edited.current = true
    savePolicyValues(sceneId, next, source)
    saveQueue.current = saveQueue.current.then(() => api.savePolicy(sceneId, next, source ?? customTemplate))
      .then(() => setSaveError(false)).catch(() => setSaveError(true))
    onChange?.()
  }
  const update = (key: string, value: number | string) => {
    const next = { ...values, [key]: value }
    setValues(next)
    setSelectedTemplate(customTemplate)
    persist(next)
  }
  useImperativeHandle(ref, () => ({
    applyRecommendation(next) {
      setValues(next)
      setSelectedTemplate(optimizedPolicyTemplate)
      persist(next, optimizedPolicyTemplate)
    },
    updatePeakValleySpread(value) { update('peakValleySpread', value) },
  }))
  const resetCategory = (category: PolicyCategory) => {
    const next = { ...values, ...Object.fromEntries(category.fields.map((field) =>
      [field.key, 'options' in field ? field.options[0] : 0])) }
    setValues(next)
    setSelectedTemplate(customTemplate)
    persist(next)
  }
  const resetAll = () => {
    const next = policyDefaults()
    setValues(next)
    setSelectedTemplate(customTemplate)
    persist(next)
  }
  const loadTemplate = (name: string) => {
    if (name === customTemplate) {
      const next = policyDefaults()
      setValues(next)
      setSelectedTemplate(customTemplate)
      persist(next)
      return
    }
    const next = { ...policyDefaults(), ...templates[name] }
    setValues(next)
    setSelectedTemplate(name)
    persist(next, name)
  }

  return <section className="scene-panel policy-parameter-panel">
    <div className="scene-panel-title"><div><SlidersHorizontal size={18} /><h3>五类政策工具参数配置</h3></div><Button icon={<RotateCcw size={15} />} onClick={resetAll}>重置全部</Button></div>
    {saveError && <div role="alert">后端保存失败，修改仅保留在当前浏览器。</div>}
    <div className="policy-template-bar"><label htmlFor="policy-template-select">政策模板</label><Select id="policy-template-select" value={selectedTemplate} options={[{ value: customTemplate, label: customTemplate }, ...(selectedTemplate === optimizedPolicyTemplate ? [{ value: optimizedPolicyTemplate, label: optimizedPolicyTemplate, disabled: true }] : []), ...Object.keys(templates).map((name) => ({ value: name, label: `${name}（示例）` }))]} onChange={loadTemplate} /></div>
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
  </section>
}
