import { Button, Empty, InputNumber, Slider } from 'antd'
import ReactECharts from 'echarts-for-react'
import { Activity } from 'lucide-react'
import { useState } from 'react'
import { responseCompensation } from '../policyParameters'
import { useSceneDocument } from '../useSceneDocument'

import type { MarketRun } from '../marketRuns'
import { MarketResponse } from './MarketResults'

type ResponseValues = { compensation: number; carbonPoints: number; socialResponsibility: number }
type ResponseKey = keyof ResponseValues | 'peakValleySpread'
const storageKey = 'yuanwanghechu-load-response-v1'
const defaults: ResponseValues = { compensation: 0, carbonPoints: 0, socialResponsibility: 0 }
const baseline = [77, 73, 70, 68, 69, 73, 82, 96, 107, 109, 105, 101, 99, 102, 107, 112, 119, 129, 137, 140, 136, 123, 104, 88]
const peakHours = [17, 18, 19, 20, 21]
const receivingHours = [1, 2, 3, 4, 5, 11, 12, 13, 14]
const groups = [
  { title: '经济激励', fields: [
    { key: 'peakValleySpread', label: '峰谷价差', unit: '元/kWh', max: 5, step: 0.1 },
    responseCompensation,
  ] },
  { title: '非经济激励', fields: [
    { key: 'carbonPoints', label: '碳积分', unit: '分', max: 100, step: 1 },
    { key: 'socialResponsibility', label: '社会责任', unit: '分', max: 100, step: 1 },
  ] },
] as const

function storedResponse(sceneId: string): ResponseValues {
  const values = { ...defaults }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return values
    const scene = (saved as Record<string, unknown>)[sceneId]
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return values
    for (const group of groups) for (const field of group.fields) {
      if (field.key === 'peakValleySpread') continue
      const value = (scene as Record<string, unknown>)[field.key]
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= field.max) values[field.key] = value
    }
  } catch { return values }
  return values
}

export function LoadResponsePanel({ sceneId, compensation, peakValleySpread, onPolicyChange, market }: {
  market?: MarketRun | null
  sceneId: string; compensation: number; peakValleySpread: number
  onPolicyChange: (key: 'compensation' | 'peakValleySpread', value: number) => void
}) {
  const [view, setView] = useState('settlement')
  const [saved, setValues] = useState(() => storedResponse(sceneId))
  const backend = useSceneDocument<ResponseValues>(sceneId, 'load-response', setValues)
  const values = { ...saved, compensation }
  const update = (key: ResponseKey, value: number) => {
    if (key === 'peakValleySpread' || key === 'compensation') { onPolicyChange(key, value); return }
    const next = { ...values, [key]: value }
    setValues(next)
    backend.save(next)
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
      const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, [sceneId]: next }))
    } catch { /* Keep edits in memory when browser storage is unavailable. */ }
  }

  // Illustrative normalized load profile: incentives shift a capped share of peak-hour demand into low-load hours.
  const economic = peakValleySpread / 5 * 0.65 + values.compensation / 5 * 0.35
  const nonEconomic = values.carbonPoints / 100 * 0.55 + values.socialResponsibility / 100 * 0.45
  const peakReduction = Math.min(0.35, economic * 0.24 + nonEconomic * 0.11)
  const shiftedLoad = peakHours.reduce((sum, hour) => sum + baseline[hour] * peakReduction, 0)
  const response = baseline.map((load, hour) => Number((load - (peakHours.includes(hour) ? load * peakReduction : 0) + (receivingHours.includes(hour) ? shiftedLoad / receivingHours.length : 0)).toFixed(1)))
  const chartOption = {
    animationDuration: 220,
    grid: { left: 54, right: 22, top: 24, bottom: 54 },
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, data: ['基准负荷', '响应后负荷'] },
    xAxis: { type: 'category', boundaryGap: false, name: '时刻', data: baseline.map((_, hour) => `${String(hour).padStart(2, '0')}:00`), axisLabel: { interval: 2 } },
    yAxis: { type: 'value', name: '相对负荷', min: 60, splitLine: { lineStyle: { color: '#edf1f5' } } },
    series: [
      { name: '基准负荷', type: 'line', data: baseline, smooth: 0.25, showSymbol: false, lineStyle: { width: 2, color: '#8396a6' }, itemStyle: { color: '#8396a6' } },
      { name: '响应后负荷', type: 'line', data: response, smooth: 0.25, showSymbol: false, lineStyle: { width: 3, color: '#148574' }, itemStyle: { color: '#148574' } },
    ],
  }

  if (market !== undefined && view === 'settlement') return <section className="scene-panel load-response-panel">
    <div className="scene-panel-title"><div><Activity size={18}/><h3>负荷侧动态响应模拟</h3></div><Button onClick={() => setView('illustration')}>激励参数与曲线示意</Button></div>
    {market ? <MarketResponse run={market}/> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={sceneId === 'vpp' ? '运行推演后显示政策前后负荷曲线' : '运行推演后显示政策前后主体策略响应'}/>}
  </section>
  return <section className="scene-panel load-response-panel">
    <div className="scene-panel-title"><div><Activity size={18} /><h3>负荷侧动态响应模拟</h3></div><span>归一化曲线示意</span></div>
    {market !== undefined && <Button onClick={() => setView('settlement')}>查看推演响应结果</Button>}
    {backend.error && <div role="alert">负荷响应参数保存到后端失败。</div>}
    <div className="load-response-groups">{groups.map((group) => <div className="load-response-group" key={group.title}>
      <h4>{group.title}</h4>
      {group.fields.map((field) => {
        const value = field.key === 'peakValleySpread' ? peakValleySpread : values[field.key]
        return <label className="load-response-field" key={field.key}>
          <span>{field.label}</span>
          <div><Slider min={0} max={field.max} step={field.step} value={value} onChange={(next) => update(field.key, next)} aria-label={`${field.label}滑条`} />
            <InputNumber min={0} max={field.max} step={field.step} value={value} addonAfter={field.unit} aria-label={field.label} onChange={(next) => update(field.key, next ?? 0)} /></div>
        </label>
      })}
    </div>)}</div>
    <div className="load-response-chart" role="img" aria-label="基准与响应后日负荷曲线示意"><ReactECharts option={chartOption} style={{ height: '100%', width: '100%' }} /></div>
  </section>
}
