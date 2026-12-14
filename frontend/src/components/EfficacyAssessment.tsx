import { Alert, Button, Descriptions, Drawer, Empty, Modal, Popover, Space, Table, Tabs, Tag, Upload } from 'antd'
import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'
import { ChartNoAxesCombined, ClipboardList, FileDown, FileUp, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAccount } from '../access'
import type { EfficacyResult, IndicatorValue } from '../efficacy'
import { MetricTile } from './MetricTile'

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
    return format.format(amount) + (suffix === '%' ? '%' : suffix && ' ' + suffix)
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

function IndicatorDetails({ assessment, dimension }: { assessment: EfficacyResult; dimension: string }) {
  const { result, catalog } = assessment
  const before = result.基准方案
  const after = result.待评方案
  return Object.entries(catalog[dimension]).map(([group, indicators]) => {
    const rows = indicators.map(name => ({
      name,
      beforeScore: before.三级指标[name].得分,
      afterScore: after.三级指标[name].得分,
      ...result.三级指标变化[name],
    }))
    const baseline = before.二级得分[dimension][group]
    const candidate = after.二级得分[dimension][group]
    const delta = baseline === null || candidate === null ? null : candidate - baseline
    return <section className="efficacy-indicator-group" key={group}>
      <h4>{group} <small>基准 {score(baseline)} 分 · 待评 {score(candidate)} 分 · 变化 {score(delta, true)} 分</small></h4>
      <Table size="small" rowKey="name" pagination={false} dataSource={rows} scroll={{ x: 735 }} columns={[
        { title: '三级指标', dataIndex: 'name' },
        { title: '基准原值', render: (_, row) => indicatorValue(row.基准值, row.单位) },
        { title: '待评原值', render: (_, row) => indicatorValue(row.待评值, row.单位) },
        { title: '原值变化', render: (_, row) => indicatorValue(row.变化量, row.变化量单位, true) },
        { title: '基准得分', dataIndex: 'beforeScore', align: 'right', render: value => score(value) },
        { title: '待评得分', dataIndex: 'afterScore', align: 'right', render: value => score(value) },
        { title: '得分变化', dataIndex: '得分变化量', align: 'right', render: value => score(value, true) },
      ]} />
    </section>
  })
}

function AssessmentSource({ assessment }: { assessment: EfficacyResult }) {
  const { result, source } = assessment
  const details = [
    { key: 'input', label: assessment.inputType === 'file' ? '工作簿' : '推演编号', children: assessment.fileName ?? source.runId },
    { key: 'dataset', label: '数据集', children: source.dataset },
    { key: 'scope', label: '负荷口径', children: result.负荷口径 },
    { key: 'scoring', label: '评分配置', children: assessment.scoringVersion.slice(0, 12) },
  ].filter(item => item.children)
  return <Space size={8} wrap className="efficacy-source">
    <Tag>{result.待评方案.时序汇总.年份} 年</Tag>
    <Popover trigger="click" title="核算数据来源" placement="bottomLeft"
      content={<Descriptions className="efficacy-source-details" size="small" column={1} items={details} />}>
      <Button size="small" type="link">查看数据来源</Button>
    </Popover>
  </Space>
}

function AssessmentOverview({ assessment }: { assessment: EfficacyResult }) {
  const [openDimension, setOpenDimension] = useState<string | null>(null)
  const { result, catalog } = assessment
  const before = result.基准方案
  const after = result.待评方案
  const dimensions = Object.keys(catalog)
  const rows = dimensions.map(name => ({
    name, before: before.一级得分[name], after: after.一级得分[name], delta: result.一级得分变化[name],
  }))
  const lowest = Math.min(...rows.flatMap(row => row.after === null ? [] : [row.after]))
  const weakest = rows.filter(row => row.after === lowest)
  const focus = weakest[0]
  const focusIndicators = focus ? Object.values(catalog[focus.name]).flat()
    .flatMap(name => {
      const value = after.三级指标[name].得分
      return value === null ? [] : [{ name, score: value }]
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 2) : []
  const [beforeColor, afterColor] = ['#6366f1', '#178777']
  const radar: EChartsOption = {
    color: [beforeColor, afterColor],
    tooltip: { trigger: 'item' },
    legend: { bottom: 0, data: ['基准方案', '待评方案'], textStyle: { color: '#52647d', fontSize: 12 } },
    radar: {
      indicator: dimensions.map(name => ({ name, min: 0, max: 100 })),
      center: ['50%', '47%'], radius: '64%', splitNumber: 4, axisNameGap: 12,
      axisName: { color: '#52647d', fontSize: 12 },
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      splitLine: { lineStyle: { color: '#dbe4ee' } },
      splitArea: { areaStyle: { color: ['#f8fafc', '#fff'] } },
    },
    series: [{ type: 'radar', symbolSize: 5, lineStyle: { width: 2 }, areaStyle: { opacity: .12 }, data: [
      { name: '基准方案', value: rows.map(row => row.before) },
      { name: '待评方案', value: rows.map(row => row.after) },
    ] }],
  }
  const totalChange = result.综合得分变化
  return <>
    <div className="metric-grid efficacy-kpis" aria-label="综合得分概览">
      <MetricTile label="基准方案得分" value={score(before.综合得分)} suffix=" / 100" hint="综合得分" tone="blue" />
      <MetricTile label="待评方案得分" value={score(after.综合得分)} suffix=" / 100" hint="综合得分" tone="green" />
      <MetricTile label="综合得分变化" value={score(totalChange, true)} suffix=" 分" hint="待评较基准"
        tone={totalChange !== null && totalChange < 0 ? 'orange' : 'green'} />
    </div>
    <div className="scene-two-column efficacy-panels">
      <section className="scene-panel" aria-label="四维效能雷达图">
        <div className="scene-panel-title"><div><ChartNoAxesCombined size={17} /><h3>四维效能分布</h3></div></div>
        <ReactECharts notMerge option={radar} style={{ height: 276 }} />
      </section>
      <section className="scene-panel">
        <div className="scene-panel-title efficacy-panel-title">
          <h3>政策前后得分对比</h3>
          <Button size="small" onClick={() => setOpenDimension(dimensions[0])}>查看指标明细</Button>
        </div>
        <table className="efficacy-score-table">
          <thead><tr><th scope="col">效能维度</th><th scope="col">基准</th><th scope="col">待评</th><th scope="col">变化（分）</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.name} data-lowest={row.after === lowest}>
            <th scope="row">{row.name}</th><td>{score(row.before)}</td><td>{score(row.after)}</td>
            <td className={row.delta && row.delta > 0 ? 'payoff-positive' : row.delta && row.delta < 0 ? 'payoff-negative' : undefined}>
              {score(row.delta, true)}
            </td>
          </tr>)}</tbody>
        </table>
        {focus && <div className="efficacy-diagnosis" aria-label="短板诊断">
          <ClipboardList size={17} />
          <div><strong>短板诊断</strong>
            <p>待评最低维度为{weakest.map(row => row.name).join('、')}（{score(focus.after)} 分）。</p>
            {focusIndicators.length > 0 && <p>{weakest.length > 1 && focus.name + '中，'}得分较低的指标为{focusIndicators.map(item => item.name + '（' + score(item.score) + ' 分）').join('、')}。</p>}
          </div>
        </div>}
      </section>
    </div>
    <Drawer title="效能指标明细" size={900} open={openDimension !== null} onClose={() => setOpenDimension(null)}>
      <Tabs activeKey={openDimension ?? dimensions[0]} onChange={setOpenDimension} destroyOnHidden
        items={dimensions.map(dimension => ({
          key: dimension, label: dimension, children: <IndicatorDetails assessment={assessment} dimension={dimension} />,
        }))} />
    </Drawer>
  </>
}

export function EfficacyAssessment({ sceneId }: { sceneId: string }) {
  const canEdit = useAccount()?.role !== 'viewer'
  const [assessment, setAssessment] = useState<EfficacyResult | null>(null)
  const [reading, setReading] = useState(true)
  const [importOpen, setImportOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [importError, setImportError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void api.efficacy(sceneId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setAssessment(value) })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '无法读取效能评估结果') })
      .finally(() => { if (!controller.signal.aborted) setReading(false) })
    return () => controller.abort()
  }, [sceneId])

  async function readLatest() {
    setReading(true)
    setError('')
    try {
      setAssessment(await api.efficacy(sceneId))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '无法读取效能评估结果')
    } finally {
      setReading(false)
    }
  }

  function closeImport() {
    setImportOpen(false)
    setFile(null)
    setImportError('')
  }

  async function evaluateFile() {
    if (!file) return
    setUploading(true)
    setImportError('')
    try {
      setAssessment(await api.evaluateEfficacyFile(sceneId, file))
      setError('')
      closeImport()
    } catch (failure) {
      setImportError(failure instanceof Error ? failure.message : '效能核算失败')
    } finally {
      setUploading(false)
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

  return <section id="evaluation-assessment" className="efficacy-assessment evaluation-flow-group" aria-labelledby="efficacy-heading">
    <header className="efficacy-toolbar">
      <div><h3 id="efficacy-heading">协同发展效能评估</h3>{assessment && <AssessmentSource assessment={assessment} />}</div>
      <Space wrap>
        {canEdit && <Button type="primary" icon={<FileUp size={16} />} disabled={reading} onClick={() => setImportOpen(true)}>导入工作簿</Button>}
        <Button icon={<RefreshCw size={15} />} loading={reading} disabled={uploading} onClick={() => void readLatest()}>刷新结果</Button>
        {assessment?.inputFileId && <Button icon={<FileDown size={16} />} href={`/api/uploads/${encodeURIComponent(assessment.inputFileId)}`}>下载原始输入</Button>}
        <Button icon={<FileDown size={16} />} disabled={!assessment} onClick={exportResult}>导出结果</Button>
      </Space>
    </header>
    {error && <Alert type="error" showIcon title={error} />}
    {assessment ? <AssessmentOverview assessment={assessment} /> : !reading && <section className="scene-panel">
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={canEdit ? '暂无年度核算结果。可导入工作簿，或在仿真数据提交后刷新。' : '暂无年度核算结果。'} />
    </section>}
    <Modal title="导入年度核算工作簿" open={importOpen} onCancel={() => { if (!uploading) closeImport() }}
      okText="上传并核算" cancelText="取消" okButtonProps={{ disabled: !file }} cancelButtonProps={{ disabled: uploading }}
      confirmLoading={uploading} onOk={() => void evaluateFile()}>
      <div className="efficacy-import">
        <Upload accept=".xlsx" maxCount={1} showUploadList={false} disabled={uploading}
          beforeUpload={selected => { setFile(selected); setImportError(''); return false }}>
          <Button icon={<FileUp size={16} />} disabled={uploading}>{file ? '更换工作簿' : '选择工作簿'}</Button>
        </Upload>
        <span>{file?.name ?? '请选择 .xlsx 文件'}</span>
        {importError && <Alert type="error" showIcon title={importError} />}
      </div>
    </Modal>
  </section>
}

