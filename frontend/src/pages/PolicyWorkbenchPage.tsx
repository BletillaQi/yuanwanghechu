import { Button, Empty, InputNumber, Select, Slider, message } from 'antd'
import { ArrowRight, FolderOpen, Save, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

type PolicyKey = 'planning' | 'pricing' | 'market' | 'regulation' | 'security'
type PolicyValues = Record<PolicyKey, number>
const storageKey = 'yuanwanghechu-policy-draft-v1'
const policyFields: { key: PolicyKey; label: string; parameter: string; unit: string; min: number; max: number }[] = [
  { key: 'planning', label: '规划', parameter: '储能配建比例', unit: '%', min: 0, max: 100 },
  { key: 'pricing', label: '价格', parameter: '峰谷电价差', unit: '元/kWh', min: 0, max: 5 },
  { key: 'market', label: '市场', parameter: '绿证配额', unit: '%', min: 0, max: 100 },
  { key: 'regulation', label: '监管', parameter: '碳排放上限', unit: '吨', min: 0, max: 100000 },
  { key: 'security', label: '安全', parameter: '备用容量比例', unit: '%', min: 0, max: 100 },
]
const templates: Record<string, PolicyValues> = {
  '稳健协同': { planning: 20, pricing: 0.8, market: 25, regulation: 30000, security: 15 },
  '消纳优先': { planning: 35, pricing: 1.2, market: 35, regulation: 28000, security: 18 },
  '低碳优先': { planning: 30, pricing: 1.0, market: 50, regulation: 22000, security: 20 },
}
const actors = ['发电企业', '电网企业', '电力用户', '储能运营商']

export function PolicyWorkbenchPage() {
  const navigate = useNavigate()
  const [messageApi, contextHolder] = message.useMessage()
  const [values, setValues] = useState<PolicyValues>(templates['稳健协同'])
  const [template, setTemplate] = useState('稳健协同')
  const [priceResponse, setPriceResponse] = useState(0.8)
  const [carbonResponse, setCarbonResponse] = useState(30)

  const saveDraft = () => {
    try { localStorage.setItem(storageKey, JSON.stringify({ values, template })); messageApi.success('参数草稿已保存在本浏览器') }
    catch { messageApi.error('浏览器无法保存草稿') }
  }
  const loadDraft = () => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (!saved) { messageApi.info('没有可加载的本机草稿'); return }
      const parsed: unknown = JSON.parse(saved)
      if (!parsed || typeof parsed !== 'object' || !('values' in parsed) || !parsed.values || typeof parsed.values !== 'object' || !policyFields.every((field) => typeof (parsed.values as Record<string, unknown>)[field.key] === 'number')) throw new Error('草稿格式无效')
      setValues(parsed.values as PolicyValues)
      setTemplate('自定义草稿')
      messageApi.success('已加载本机参数草稿')
    } catch { messageApi.error('草稿格式无效，无法加载') }
  }

  return <div className="page-stack policy-page">
    {contextHolder}
    <div className="access-heading"><div><span>政策设计与博弈推演</span><h2>政策推演工作台</h2></div></div>
    <section className="legacy-section"><div className="legacy-heading"><div><span>01 / 参数输入</span><h3>政策组合</h3></div><div className="action-row"><Select aria-label="政策模板" value={template} style={{ minWidth: 150 }} options={Object.keys(templates).map((name) => ({ value: name, label: name }))} onChange={(name: string) => { setTemplate(name); setValues(templates[name]); messageApi.info('已加载政策模板') }} /><Button icon={<Save size={16} />} onClick={saveDraft}>保存草稿</Button><Button icon={<FolderOpen size={16} />} onClick={loadDraft}>加载草稿</Button></div></div><div className="policy-fields">{policyFields.map((field) => <label key={field.key}><span>{field.label}</span><strong>{field.parameter}</strong><InputNumber value={values[field.key]} min={field.min} max={field.max} addonAfter={field.unit} onChange={(value) => { setValues((current) => ({ ...current, [field.key]: value ?? 0 })); setTemplate('自定义草稿') }} /></label>)}</div></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>02 / 目标约束</span><h3>多目标政策优化</h3></div><Button disabled icon={<SlidersHorizontal size={16} />}>开始优化</Button></div><div className="objective-grid"><label>优化目标<Select defaultValue="综合效能最大" options={['综合效能最大', '碳排放最小', '主体收益均衡'].map((name) => ({ value: name }))} /></label><label>碳排放上限<InputNumber min={0} addonAfter="吨" /></label></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无优化结果" /></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>03 / 主体诉求</span><h3>利益诉求与激励预校验</h3></div><Button disabled>执行预校验</Button></div><div className="actor-rows">{actors.map((actor) => <div key={actor}><strong>{actor}</strong><span>基准收益 -- / 当前收益 --</span></div>)}</div></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>04 / 响应与博弈</span><h3>负荷侧动态响应</h3></div><Button disabled>执行博弈推演</Button></div><div className="response-grid"><label><span>经济激励：峰谷价差 {priceResponse} 元/kWh</span><Slider min={0} max={3} step={0.1} value={priceResponse} onChange={setPriceResponse} /></label><label><span>非经济激励：碳积分权重 {carbonResponse}%</span><Slider min={0} max={100} value={carbonResponse} onChange={setCarbonResponse} /></label></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无响应与均衡结果" /><Button type="link" icon={<ArrowRight size={16} />} iconPlacement="end" onClick={() => navigate('/running')}>查看运行监控</Button></section>
    <section className="legacy-section"><div className="legacy-heading"><div><span>05 / 冲突消解</span><h3>政策前后关键冲突</h3></div></div><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无冲突对比结果" /></section>
  </div>
}
