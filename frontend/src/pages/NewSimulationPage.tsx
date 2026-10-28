import { Button, Checkbox, Input, InputNumber, Segmented, Select, Slider, Steps, Switch, message } from 'antd'
import { ArrowLeft, ArrowRight, Check, Play, Save } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { scenarios } from '../data'
import type { PrototypeContext } from '../prototypeScenes'

const actors = [
  ['发电企业', '海上风电、常规机组及分布式电源'], ['电网企业', '输配电运营与系统调度主体'],
  ['储能运营商', '电化学储能及抽水蓄能'], ['负荷聚合商', '工业、商业和居民可调负荷'],
  ['售电公司', '零售套餐与需求响应组织'], ['政府监管方', '补贴、碳约束及市场规则制定'],
]

export function NewSimulationPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { customScenes } = useOutletContext<PrototypeContext>()
  const allScenes = [...scenarios, ...customScenes]
  const [step, setStep] = useState(0)
  const [scene, setScene] = useState((location.state as { sceneId?: string } | null)?.sceneId ?? scenarios[0].id)
  const [taskName, setTaskName] = useState('海上风电多主体协同策略仿真')
  const [selectedActors, setSelectedActors] = useState(actors.map((item) => item[0]))
  const [messageApi, contextHolder] = message.useMessage()

  const finish = () => {
    if (customScenes.some((item) => item.id === scene)) { messageApi.warning('当前场景无法打开运行监控'); return }
    setTimeout(() => navigate('/running'), 450)
  }

  return (
    <div className="page-stack form-page">
      {contextHolder}
      <section className="panel wizard-head">
        <Steps current={step} items={[
          { title: '选择场景', content: '确定基础案例' }, { title: '参与主体', content: '配置博弈角色' },
          { title: '政策参数', content: '设置约束与机制' }, { title: '确认运行', content: '检查任务配置' },
        ]} />
      </section>

      {step === 0 && <section className="panel form-section">
        <div className="section-title"><span>01</span><div><h2>选择仿真场景</h2><p>场景决定基础电网模型、数据集和可用参与主体。</p></div></div>
        <div className="scene-picker">
          {scenarios.map(({ id, name, location, description, icon: Icon }) => (
            <button key={id} className={scene === id ? 'selected' : ''} onClick={() => { setScene(id); setTaskName(name + '协同策略仿真') }}>
              <span className="pick-icon"><Icon size={21} /></span><strong>{name}</strong><small>{location}</small><p>{description}</p>{scene === id && <Check className="selected-mark" size={18} />}
            </button>
          ))}
          {customScenes.map(({ id, name, location, description }) => <button key={id} className={scene === id ? 'selected' : ''} onClick={() => { setScene(id); setTaskName(name + '仿真') }}><strong>{name}</strong><small>{location} · 自定义 CSV</small><p>{description}</p>{scene === id && <Check className="selected-mark" size={18} />}</button>)}
        </div>
        <div className="form-grid compact-form">
          <label><span>任务名称</span><Input value={taskName} onChange={(event) => setTaskName(event.target.value)} /></label>
        </div>
      </section>}

      {step === 1 && <section className="panel form-section">
        <div className="section-title"><span>02</span><div><h2>配置参与主体</h2><p>勾选参与决策的主体，并设置其初始策略与约束。</p></div></div>
        <Checkbox.Group value={selectedActors} onChange={(values) => setSelectedActors(values as string[])} className="actor-picker">
          {actors.map(([name, detail]) => <label className="actor-option" key={name}><Checkbox value={name} /><div><strong>{name}</strong><span>{detail}</span></div><Select size="small" defaultValue="理性决策" options={[{ value: '理性决策' }, { value: '保守决策' }, { value: '激进决策' }]} /></label>)}
        </Checkbox.Group>
        <div className="inline-config"><div><strong>允许主体动态退出</strong><span>连续 10 轮收益低于约束时触发</span></div><Switch defaultChecked /></div>
      </section>}

      {step === 2 && <section className="panel form-section">
        <div className="section-title"><span>03</span><div><h2>设置政策与算法参数</h2><p>配置政策组合、主体约束与求解参数。</p></div></div>
        <Button onClick={() => navigate('/policy')}>五类政策工作台</Button>
        <div className="policy-grid">
          <label><div><strong>碳交易价格</strong><span>元 / tCO₂</span></div><Slider min={20} max={180} defaultValue={85} marks={{ 20: '20', 85: '85', 180: '180' }} /></label>
          <label><div><strong>绿证价格</strong><span>元 / 张</span></div><Slider min={0} max={120} defaultValue={48} marks={{ 0: '0', 48: '48', 120: '120' }} /></label>
          <label><div><strong>储能容量补偿</strong><span>元 / kWh·年</span></div><Slider min={0} max={300} defaultValue={160} marks={{ 0: '0', 160: '160', 300: '300' }} /></label>
          <label><div><strong>需求响应补贴</strong><span>元 / kWh</span></div><Slider min={0} max={5} step={0.1} defaultValue={1.8} marks={{ 0: '0', 1.8: '1.8', 5: '5' }} /></label>
        </div>
        <div className="form-grid">
          <label><span>博弈求解模式</span><Segmented block options={['合作博弈', '非合作博弈', '演化博弈']} defaultValue="演化博弈" /></label>
          <label><span>最大迭代轮数</span><InputNumber min={20} max={1000} defaultValue={100} addonAfter="轮" /></label>
          <label><span>收敛阈值</span><InputNumber min={0.0001} max={0.1} step={0.0001} defaultValue={0.001} /></label>
          <label><span>随机种子</span><InputNumber min={1} defaultValue={20261027} /></label>
        </div>
      </section>}

      {step === 3 && <section className="review-layout">
        <article className="panel form-section"><div className="section-title"><span>04</span><div><h2>确认任务配置</h2><p>核对场景、主体与政策参数。</p></div></div>
          <dl className="review-list"><div><dt>任务名称</dt><dd>{taskName}</dd></div><div><dt>任务场景</dt><dd>{allScenes.find((item) => item.id === scene)?.name}</dd></div><div><dt>参与主体</dt><dd>{selectedActors.join('、')}</dd></div><div><dt>求解方式</dt><dd>演化博弈 · 最大 100 轮</dd></div><div><dt>输出内容</dt><dd>主体收益、策略演化、系统效益、协同评估与报告</dd></div></dl>
        </article>
        <aside className="panel run-summary"><span>任务运行</span><strong>运行监控</strong><p>查看任务进度、主体策略与运行记录。</p><Button type="primary" size="large" icon={<Play size={18} />} onClick={finish}>查看运行监控</Button></aside>
      </section>}

      <div className="wizard-actions">
        <Button icon={<ArrowLeft size={16} />} disabled={step === 0} onClick={() => setStep((value) => value - 1)}>上一步</Button>
        <div><Button icon={<Save size={16} />} disabled>保存完整方案</Button>{step < 3 && <Button type="primary" icon={<ArrowRight size={16} />} iconPlacement="end" onClick={() => setStep((value) => value + 1)}>下一步</Button>}</div>
      </div>
    </div>
  )
}
