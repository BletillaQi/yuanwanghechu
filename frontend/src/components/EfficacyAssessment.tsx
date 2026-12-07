import { Alert, Button, Empty, Space, Table } from 'antd'
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { EfficacyResult, IndicatorValue } from '../efficacy'

const scoreFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const scoreDeltaFormat = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero',
})
const valueFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 })
const valueDeltaFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6, signDisplay: 'exceptZero' })

function score(value: number | null, delta = false) {
  return value === null ? '—' : (delta ? scoreDeltaFormat : scoreFormat).format(value)
}

function indicatorValue(value: IndicatorValue, unit: string, delta = false) {
  const format = delta ? valueDeltaFormat : valueFormat
  function measurement(amount: number | null, suffix: string) {
    if (amount === null) return '—'
    return format.format(amount) + (suffix === '%' ? '%' : ' ' + suffix)
  }
  if (typeof value !== 'object' || value === null) return measurement(value, unit)
  return <ul className="efficacy-values">{Object.entries(value).map(([key, amount]) => {
    const separator = key.lastIndexOf('_')
    const splitUnit = unit === '按产品分别计量' && separator > 0
    const label = splitUnit ? key.slice(0, separator) : key
    const suffix = splitUnit ? key.slice(separator + 1) : unit === '按产品分别计量' ? '' : unit
    return <li key={key}>{label} {measurement(amount, suffix)}</li>
  })}</ul>
}

function EfficacyDetails({ assessment }: { assessment: EfficacyResult }) {
  const { result, catalog, source } = assessment
  const before = result.基准方案
  const after = result.待评方案
  const scoreRows = [
    { name: '综合得分', before: before.综合得分, after: after.综合得分, delta: result.综合得分变化 },
    ...Object.keys(catalog).map(name => ({
      name, before: before.一级得分[name], after: after.一级得分[name], delta: result.一级得分变化[name],
    })),
  ]
  const provenance = [
    assessment.inputType === 'file' ? assessment.fileName : source.runId && '推演 ' + source.runId,
    source.dataset,
    source.dataNature,
    after.时序汇总.年份 + ' 年',
    result.负荷口径,
    '评分配置 ' + assessment.scoringVersion.slice(0, 12),
  ].filter(Boolean)

  return <>
    <p className="efficacy-source">{provenance.join(' · ')}</p>
    <Table size="small" rowKey="name" pagination={false} dataSource={scoreRows} scroll={{ x: 320 }} columns={[
      { title: '评分（满分 100）', dataIndex: 'name', render: value => <strong>{value}</strong> },
      { title: '基准方案', dataIndex: 'before', align: 'right', render: value => score(value) },
      { title: '待评方案', dataIndex: 'after', align: 'right', render: value => score(value) },
      { title: '变化（分）', dataIndex: 'delta', align: 'right', render: value => score(value, true) },
    ]} />
    {Object.entries(catalog).map(([dimension, groups]) => <details key={dimension}>
      <summary>{dimension}指标明细</summary>
      {Object.entries(groups).map(([group, indicators]) => {
        const rows = indicators.map(name => ({
          name,
          beforeScore: before.三级指标[name].得分,
          afterScore: after.三级指标[name].得分,
          ...result.三级指标变化[name],
        }))
        const baseline = before.二级得分[dimension][group]
        const candidate = after.二级得分[dimension][group]
        return <section className="efficacy-indicator-group" key={group}>
          <h4>{group} <small>基准 {score(baseline)} 分 · 待评 {score(candidate)} 分 · 变化 {score(baseline === null || candidate === null ? null : candidate - baseline, true)} 分</small></h4>
          <Table size="small" rowKey="name" pagination={false} dataSource={rows} scroll={{ x: 850 }} columns={[
            { title: '三级指标', dataIndex: 'name' },
            { title: '基准原值', render: (_, row) => indicatorValue(row.基准值, row.单位) },
            { title: '待评原值', render: (_, row) => indicatorValue(row.待评值, row.单位) },
            { title: '原值变化', render: (_, row) => indicatorValue(row.变化量, row.变化量单位, true) },
            { title: '基准得分', dataIndex: 'beforeScore', align: 'right', render: value => score(value) },
            { title: '待评得分', dataIndex: 'afterScore', align: 'right', render: value => score(value) },
            { title: '得分变化', dataIndex: '得分变化量', align: 'right', render: value => score(value, true) },
          ]} />
        </section>
      })}
    </details>)}
  </>
}

export function EfficacyAssessment({ sceneId }: { sceneId: string }) {
  const [assessment, setAssessment] = useState<EfficacyResult | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState<'reading' | 'uploading' | null>('reading')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void api.efficacy(sceneId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setAssessment(value) })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '无法读取效能评估结果') })
      .finally(() => { if (!controller.signal.aborted) setBusy(null) })
    return () => controller.abort()
  }, [sceneId])

  async function readLatest() {
    setBusy('reading')
    setError('')
    try {
      setAssessment(await api.efficacy(sceneId))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '无法读取效能评估结果')
    } finally {
      setBusy(null)
    }
  }

  async function evaluateFile() {
    if (!file) return
    setBusy('uploading')
    setError('')
    try {
      setAssessment(await api.evaluateEfficacyFile(sceneId, file))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '效能核算失败')
    } finally {
      setBusy(null)
    }
  }

  function exportResult() {
    if (!assessment) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(assessment, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = sceneId + '-效能核算.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <section id="evaluation-assessment" className="scene-panel efficacy-assessment" aria-labelledby="efficacy-heading">
    <div className="scene-panel-title"><h3 id="efficacy-heading">协同发展效能评估</h3></div>
    <Space wrap className="market-assessment">
      <label>年度核算工作簿 <input type="file" accept=".xlsx" disabled={busy !== null}
        onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
      <Button type="primary" disabled={!file || busy === 'reading'} loading={busy === 'uploading'}
        onClick={() => void evaluateFile()}>上传并核算</Button>
      <Button disabled={busy === 'uploading'} loading={busy === 'reading'} onClick={() => void readLatest()}>刷新结果</Button>
      <Button disabled={!assessment} onClick={exportResult}>导出结果</Button>
    </Space>
    {error && <Alert type="error" showIcon title={error} />}
    {assessment ? <EfficacyDetails assessment={assessment} /> : busy === null && <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description="暂无年度核算结果。可上传工作簿，或等待仿真服务提交逐时数据后刷新。" />}
  </section>
}

