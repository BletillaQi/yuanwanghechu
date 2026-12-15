import { Alert, Button, Empty, Spin } from 'antd'
import { FileBarChart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '../api'
import { MarketComparison } from '../components/MarketResults'
import type { MarketRunInfo } from '../marketRuns'

function reportDate(report: MarketRunInfo) {
  return new Date(report.createdAt).toLocaleString('zh-CN', { hour12: false })
}

export function ReportCenterPage() {
  const sceneId = (useLocation().state as { sceneId?: string } | null)?.sceneId
  const [reports, setReports] = useState<MarketRunInfo[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void api.reports(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setReports(items) })
      .catch(() => { if (!controller.signal.aborted) setError('无法读取报告，请稍后重试') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [loadAttempt])

  function retry() {
    setError('')
    setLoading(true)
    setLoadAttempt((attempt) => attempt + 1)
  }

  if (loading) return <div className="panel"><Spin aria-label="正在读取报告" /></div>
  if (error) return <Alert type="error" showIcon title={error} action={<Button onClick={retry}>重试</Button>} />
  if (!reports.length) return <div className="panel"><Empty description="完成一次政策推演后，报告会显示在这里。" /></div>

  const selected = reports.find((report) => report.id === selectedId)
    ?? reports.find((report) => report.sceneId === sceneId) ?? reports[0]

  return (
    <div className="report-layout">
      <section className="panel report-list-panel" aria-labelledby="report-list-title">
        <div className="panel-heading"><div><h3 id="report-list-title">我的报告</h3></div></div>
        <div className="report-items">
          {reports.map((report) => <button type="button" key={report.id}
            className={'report-item' + (selected.id === report.id ? ' selected' : '')}
            aria-pressed={selected.id === report.id} onClick={() => setSelectedId(report.id)}>
            <span className="report-icon"><FileBarChart size={20} aria-hidden="true" /></span>
            <span className="report-meta"><strong>{report.scheme.name}</strong><span>{report.sceneName}</span><small>{reportDate(report)}</small></span>
          </button>)}
        </div>
      </section>
      <article className="panel report-preview" aria-labelledby="report-title">
        <div className="panel-heading"><div><h3 id="report-title">{selected.scheme.name}</h3><span>{selected.sceneName} · {reportDate(selected)}</span></div></div>
        <section aria-labelledby="report-comparison-title">
          <h4 id="report-comparison-title">政策前后对比</h4>
          <MarketComparison run={selected} />
        </section>
      </article>
    </div>
  )
}
