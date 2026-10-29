import { Button, Checkbox, Input, InputNumber, Select, Steps, Switch, Tag, message } from 'antd'
import { ArrowLeft, ArrowRight, FolderOpen, Save } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { scenarios } from '../data'
import { SceneStatusControl } from '../components/SceneStatusControl'
import type { PrototypeContext } from '../prototypeScenes'
import { sceneProfiles } from '../sceneProfiles'

const tools = [
  { key: 'carbon', name: '碳定价', detail: '碳税 / 碳配额', unit: '元/t', max: 300 },
  { key: 'green', name: '绿电交易', detail: '绿证 / 配额制', unit: '%', max: 100 },
  { key: 'subsidy', name: '补贴政策', detail: '投资 / 度电补贴', unit: '元/kWh', max: 5 },
  { key: 'pricing', name: '电价机制', detail: '峰谷价差 / 现货限价', unit: '元/kWh', max: 5 },
  { key: 'storage', name: '储能激励', detail: '容量补偿 / 共享收益', unit: '元/kWh', max: 5 },
  { key: 'response', name: '需求响应', detail: '响应补偿', unit: '元/kWh', max: 5 },
] as const
type ToolKey = typeof tools[number]['key']
type Draft = {
  sceneId: string; region: string; name: string; actors: string[]; strategies: Record<string, string>; mode: string
  policies: ToolKey[]; values: Record<ToolKey, number>; combinations: number
  conditions: string[]; reuse: boolean; files: string[]
}
const defaultValues = Object.fromEntries(tools.map((tool) => [tool.key, 0])) as Record<ToolKey, number>
const presets: Record<string, { policies: ToolKey[]; values: Partial<Record<ToolKey, number>> }> = {
  稳健协同: { policies: ['green', 'pricing', 'storage'], values: { green: 25, pricing: 0.8, storage: 0.3 } },
  消纳优先: { policies: ['green', 'storage', 'response'], values: { green: 40, storage: 0.6, response: 0.8 } },
  低碳优先: { policies: ['carbon', 'green', 'subsidy'], values: { carbon: 90, green: 50, subsidy: 0.4 } },
}
const storageKey = 'yuanwanghechu-setup-draft-v1'

export function SimulationSetupPage() {
  const { customScenes, sceneStatusOverrides, setSceneStatusOverride } = useOutletContext<PrototypeContext>()
  const sceneId = (useLocation().state as { sceneId?: string } | null)?.sceneId
  const allScenes = [...scenarios, ...customScenes]
  const initialScene = allScenes.find((item) => item.id === sceneId) ?? scenarios[0]
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>({
    sceneId: initialScene.id, region: sceneProfiles[initialScene.id]?.regions[0] ?? initialScene.location,
    name: initialScene.name + '政策组合仿真', actors: sceneProfiles[initialScene.id]?.actors ?? [], strategies: {},
    mode: sceneProfiles[initialScene.id]?.gameModes[0] ?? '演化博弈', policies: [], values: defaultValues,
    combinations: 1, conditions: ['常态运行'], reuse: true, files: [],
  })
  const [messageApi, contextHolder] = message.useMessage()
  const profile = sceneProfiles[draft.sceneId]
  const selectedScene = allScenes.find((item) => item.id === draft.sceneId)
  const update = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))
  const chooseScene = (id: string) => {
    const next = allScenes.find((item) => item.id === id)
    if (!next) return
    const sceneProfile = sceneProfiles[id]
    update({ sceneId: id, region: sceneProfile?.regions[0] ?? next.location,
      name: next.name + '政策组合仿真', actors: sceneProfile?.actors ?? [], strategies: {}, mode: sceneProfile?.gameModes[0] ?? '演化博弈' })
  }
  const save = () => {
    try { localStorage.setItem(storageKey, JSON.stringify(draft)); messageApi.success('配置草稿已保存在本浏览器') }
    catch { messageApi.error('无法保存配置草稿') }
  }
  const load = () => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (!parsed || typeof parsed !== 'object') throw new Error()
      const saved = parsed as Partial<Draft>
      if (!allScenes.some((item) => item.id === saved.sceneId) || typeof saved.name !== 'string' ||
        typeof saved.region !== 'string' || typeof saved.mode !== 'string' ||
        !Array.isArray(saved.actors) || !saved.actors.every((actor) => typeof actor === 'string') ||
        !Array.isArray(saved.conditions) || !saved.conditions.every((item) => typeof item === 'string') ||
        !Array.isArray(saved.policies) || !saved.policies.every((item) => tools.some((tool) => tool.key === item)) ||
        !saved.values || !tools.every((tool) => typeof saved.values?.[tool.key] === 'number') ||
        !Number.isInteger(saved.combinations) || (saved.combinations ?? 0) < 1 || (saved.combinations ?? 0) > 100) throw new Error()
      setDraft({ ...saved, strategies: saved.strategies ?? {}, reuse: saved.reuse ?? true, files: [] } as Draft)
      messageApi.success('已加载配置草稿；请重新选择数据文件')
    } catch { messageApi.warning('没有有效的本机配置草稿') }
  }

  return <div className="page-stack form-page">
    {contextHolder}
    <section className="panel wizard-head"><Steps current={step} items={[
      { title: '场景与数据' }, { title: '主体与模式' }, { title: '政策与情景' }, { title: '确认配置' },
    ]} /></section>

    {step === 0 && <section className="panel form-section">
      <div className="section-title"><span>01</span><div><h2>场景与试点区域</h2></div></div>
      <div className="scene-picker">{allScenes.map((scene) => {
        const Icon = 'icon' in scene ? scene.icon : null
        return <div key={scene.id} className={'scene-picker-card' + (draft.sceneId === scene.id ? ' selected' : '')}>
          <button type="button" className="scene-picker-select" onClick={() => chooseScene(scene.id)}>
            {Icon && <span className="pick-icon"><Icon size={21} /></span>}<strong>{scene.name}</strong><small>{scene.location}</small><p>{scene.description}</p>
          </button>
          <SceneStatusControl sceneId={scene.id} sceneName={scene.shortName} overrides={sceneStatusOverrides} onChange={setSceneStatusOverride} />
        </div>
      })}</div>
      <div className="form-grid"><label><span>试点区域模板</span><Select value={draft.region} options={(profile?.regions ?? [selectedScene?.location ?? '']).map((value) => ({ value }))} onChange={(region) => update({ region })} /></label>
        <label><span>任务名称</span><Input value={draft.name} maxLength={80} onChange={(event) => update({ name: event.target.value })} /></label></div>
      <div className="form-grid"><label><span>局部电网数据（BPA / CIME）</span><Input type="file" accept=".bpa,.cime" onChange={(event) => update({ files: [...draft.files.filter((name) => !/\.(bpa|cime)$/i.test(name)), ...Array.from(event.target.files ?? []).map((file) => file.name)] })} /></label>
        <label><span>气象、出力、负荷或电碳数据（CSV）</span><Input type="file" accept=".csv" multiple onChange={(event) => update({ files: [...draft.files.filter((name) => !/\.csv$/i.test(name)), ...Array.from(event.target.files ?? []).map((file) => file.name)] })} /></label></div>
      <div className="scene-chip-list">{(profile?.dataSources ?? []).map((item) => <span key={item}>{item}</span>)}</div>
      <p className="setup-note">当前仅记录文件名；数据校验、外部电网等值化和多源融合需接入服务端。</p>
    </section>}

    {step === 1 && <section className="panel form-section">
      <div className="section-title"><span>02</span><div><h2>主体与博弈模式</h2></div></div>
      <Checkbox.Group className="actor-picker" value={draft.actors} onChange={(actors) => update({ actors: actors as string[] })}>
        {(profile?.actors ?? []).map((actor) => <div className="actor-option" key={actor}><Checkbox value={actor}>{actor}</Checkbox><Select aria-label={actor + '决策逻辑'} value={draft.strategies[actor] ?? '利润最大化'} options={['利润最大化', '风险规避', '跟随策略', '学习进化'].map((value) => ({ value }))} onChange={(strategy) => update({ strategies: { ...draft.strategies, [actor]: strategy } })} /></div>)}
      </Checkbox.Group>
      {!profile && <p className="setup-note">自定义场景的主体与博弈规则需由模型接口配置。</p>}
      <div className="form-grid"><label><span>博弈模式</span><Select value={draft.mode} options={(profile?.gameModes ?? ['演化博弈']).map((value) => ({ value }))} onChange={(mode) => update({ mode })} /></label></div>
      <p className="setup-note">策略空间由场景模板给出；收益函数、均衡求解与收敛条件由仿真模型提供。</p>
    </section>}

    {step === 2 && <section className="panel form-section">
      <div className="section-title"><span>03</span><div><h2>政策组合与运行情景</h2></div></div>
      <div className="setup-preset"><span>政策模板</span><Select placeholder="加载预置组合" options={Object.keys(presets).map((value) => ({ value }))} onChange={(name) => {
        const preset = presets[name]
        update({ policies: preset.policies, values: { ...defaultValues, ...preset.values } })
      }} /></div>
      <Checkbox.Group className="setup-tools" value={draft.policies} onChange={(policies) => update({ policies: policies as ToolKey[] })}>
        {tools.map((tool) => <div key={tool.key} className="setup-tool"><Checkbox value={tool.key}>{tool.name}<small>{tool.detail}</small></Checkbox>
          <InputNumber min={0} max={tool.max} step={tool.max === 300 ? 1 : 0.1} disabled={!draft.policies.includes(tool.key)} value={draft.values[tool.key]}
            addonAfter={tool.unit} onChange={(value) => update({ values: { ...draft.values, [tool.key]: value ?? 0 } })} /></div>)}
      </Checkbox.Group>
      <div className="form-grid"><label><span>政策组合数</span><InputNumber min={1} max={100} value={draft.combinations} onChange={(value) => update({ combinations: value ?? 1 })} /></label>
        <label><span>运行情景</span><Select mode="multiple" value={draft.conditions} options={['常态运行', '高新能源出力', '低新能源出力', '极端天气', '高负荷'].map((value) => ({ value }))} onChange={(conditions) => update({ conditions })} /></label></div>
      <div className="inline-config"><div><strong>复用中间结果</strong><span>重复参数的增量计算需服务端缓存支持</span></div><Switch checked={draft.reuse} onChange={(reuse) => update({ reuse })} /></div>
      <p className="setup-note">实验矩阵：1 类场景 × {draft.combinations} 组政策 × {draft.conditions.length} 种运行情景 = {draft.combinations * draft.conditions.length} 项任务。</p>
    </section>}

    {step === 3 && <section className="panel form-section">
      <div className="section-title"><span>04</span><div><h2>确认仿真配置</h2></div></div>
      <dl className="review-list"><div><dt>任务</dt><dd>{draft.name}</dd></div><div><dt>场景 / 区域</dt><dd>{selectedScene?.name} / {draft.region}</dd></div>
        <div><dt>主体 / 模式</dt><dd>{draft.actors.join('、') || '--'} / {draft.mode}</dd></div>
        <div><dt>政策工具</dt><dd>{draft.policies.map((key) => tools.find((tool) => tool.key === key)?.name).join('、') || '--'}</dd></div>
        <div><dt>运行矩阵</dt><dd>{draft.combinations} 组政策 × {draft.conditions.length} 种情景</dd></div>
        <div><dt>输入文件</dt><dd>{draft.files.length ? draft.files.map((name) => <Tag key={name}>{name}</Tag>) : '--'}</dd></div></dl>
      <p className="setup-note">配置仅保存在浏览器；任务提交、并行调度、进度与 20 分钟耗时验证须待后端及模型接入。</p>
      <Button type="primary" disabled>提交仿真任务</Button>
    </section>}

    <div className="wizard-actions"><Button icon={<ArrowLeft size={16} />} disabled={step === 0} onClick={() => setStep(step - 1)}>上一步</Button>
      <div><Button icon={<FolderOpen size={16} />} onClick={load}>加载草稿</Button><Button icon={<Save size={16} />} onClick={save}>保存草稿</Button>
        {step < 3 && <Button type="primary" icon={<ArrowRight size={16} />} iconPlacement="end" disabled={!draft.name.trim() || (step === 2 && draft.conditions.length === 0)} onClick={() => setStep(step + 1)}>下一步</Button>}</div>
    </div>
  </div>
}
