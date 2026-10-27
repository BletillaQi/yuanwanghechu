interface MetricTileProps {
  label: string
  value: string
  suffix?: string
  trend?: string
  hint?: string
  tone: 'blue' | 'green' | 'orange' | 'red'
}

export function MetricTile({ label, value, suffix, trend, hint, tone }: MetricTileProps) {
  return (
    <section className={'metric-tile ' + tone}>
      <span className="metric-label">{label}</span>
      <strong>{value}<small>{suffix}</small></strong>
      <div className="metric-foot"><span>{hint ?? '较上一轮'}</span>{trend && <b>{trend}</b>}</div>
    </section>
  )
}
