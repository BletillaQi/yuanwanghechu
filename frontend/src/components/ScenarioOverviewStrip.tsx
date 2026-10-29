import type { DashboardMetric, ScenarioDashboardData } from '../dashboardData'

const commonLabels = ['新能源渗透率', '新能源消纳率', '越限节点数']
type OverviewMetric = Pick<DashboardMetric, 'label' | 'value' | 'suffix'>

export function ScenarioOverviewStrip({ dashboard, rowCount }: { dashboard?: ScenarioDashboardData; rowCount?: number }) {
  const common: OverviewMetric[] = commonLabels.map((label) => dashboard?.metrics.find((metric) => metric.label === label) ?? { label, value: '--' })
  const specific: OverviewMetric = dashboard?.metrics.find((metric) => !commonLabels.includes(metric.label))
    ?? { label: '导入数据行数', value: rowCount === undefined ? '--' : String(rowCount) }

  return <section className="scene-kpis" aria-label="场景关键指标概览">
    {[...common, specific].map((metric) => <div key={metric.label}>
      <span>{metric.label}</span>
      <strong>{metric.value}{metric.value !== '--' && metric.suffix && <small>{metric.suffix}</small>}</strong>
    </div>)}
  </section>
}
