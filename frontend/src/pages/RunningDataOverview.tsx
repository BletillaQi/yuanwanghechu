import { Button, Descriptions, Drawer, Empty, Segmented, Table } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useMemo, useState } from 'react'
import { Navigate, useLocation, useOutletContext } from 'react-router-dom'
import { MetricTile } from '../components/MetricTile'
import { supportsPolicyModel } from '../policyModels'
import { MarketDataSource } from '../components/MarketDataSource'
import { scenarios } from '../data'
import { scenarioDashboardData } from '../dashboardData'
import type { ScenarioDashboardData } from '../dashboardData'
import type { PrototypeContext } from '../prototypeScenes'

export function RunningDataOverview({ sceneId, dashboardOverride }: { sceneId: string; dashboardOverride?: ScenarioDashboardData }) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { hash } = useLocation()
  const [seriesView, setSeriesView] = useState('储能充放电')
  const { customScenes } = useOutletContext<PrototypeContext>()
  const active = [...scenarios, ...customScenes].find((item) => item.id === sceneId) ?? scenarios[0]
  const dashboard = dashboardOverride ?? scenarioDashboardData[active.id]
  const storageSeries = dashboard?.trend.series.filter((series) => series.name.includes('储能')) ?? []
  const trendOption = useMemo(() => ({
    color: ['#6366f1', '#d68b22', '#6366f1'], tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 0, textStyle: { color: '#667085' } }, grid: { left: 42, right: 18, top: 42, bottom: 28 },
    xAxis: { type: 'category', data: dashboard?.trend.labels ?? [], axisLine: { lineStyle: { color: '#d7dde5' } } },
    yAxis: { type: 'value', name: dashboard?.trend.unit, splitLine: { lineStyle: { color: '#edf0f4' } } },
    series: dashboard?.trend.series.map((series) => ({
      ...series,
      smooth: series.type === 'line',
      symbol: series.type === 'line' ? 'none' : undefined,
      barMaxWidth: series.type === 'bar' ? 14 : undefined,
    })) ?? [],
  }), [dashboard])
  const mixOption = useMemo(() => ({
    color: ['#6366f1', '#818cf8', '#d68b22', '#8e9baa'], tooltip: { trigger: 'item' }, legend: { bottom: 0, icon: 'circle' },
    series: [{ type: 'pie', radius: ['48%', '72%'], center: ['50%', '43%'], label: { formatter: '{d}%', position: 'inside', color: '#fff', fontWeight: 700 }, data: dashboard?.composition.items ?? [] }],
  }), [dashboard])
  if (supportsPolicyModel(sceneId) && hash === '#scene-config') return <Navigate to={'/scenes/'+sceneId+'/policy#scene-config'} replace />
  return (
    <div className="scene-section running-data-section">
      <div className="scene-section-heading"><h2>运行数据总览</h2><Button onClick={() => setDetailsOpen(true)}>源网荷储配置</Button></div>
      {dashboard ? <>
      <section className="metric-grid">
        {dashboard.metrics.map((metric) => <MetricTile key={metric.label} {...metric} />)}
      </section>
      <section className="dashboard-grid">
        <article className="panel panel-wide"><div className="panel-heading"><div><span>{dashboard.trend.eyebrow}</span><h3>{dashboard.trend.title}</h3></div></div><ReactECharts option={trendOption} style={{ height: 310 }} /></article>
        <article className="panel"><div className="panel-heading"><div><span>{dashboard.composition.eyebrow}</span><h3>{dashboard.composition.title}</h3></div></div><ReactECharts option={mixOption} style={{ height: 310 }} /></article>
      </section>
      <section className="panel running-series-panel">
        <div className="panel-heading"><div><h3>{seriesView}</h3></div><Segmented options={['储能充放电', '现货市场价格', '气象数据']} value={seriesView} onChange={setSeriesView} /></div>
        {seriesView === '储能充放电' && storageSeries.length > 0 ? <ReactECharts option={{ ...trendOption, series: storageSeries }} style={{ height: 260 }} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`暂无${seriesView}数据`} />}
      </section>
      </> : <section className="panel"><Empty description="暂无运行指标与时序数据" /></section>}
      <Drawer title="源网荷储配置总览" open={detailsOpen} onClose={() => setDetailsOpen(false)} width={440}>
        {supportsPolicyModel(sceneId) && <MarketDataSource key={sceneId} sceneId={sceneId}/> }
        {'fileName' in active ? <><Descriptions column={1} size="small" className="scene-details" items={[{ key: 'file', label: 'CSV 文件', children: active.fileName }, { key: 'rows', label: '数据行数', children: active.rowCount }, { key: 'columns', label: '字段', children: active.columns.join('、') }]} /><h3>原始数据预览（前 20 行）</h3><Table size="small" pagination={false} rowKey="key" scroll={{ x: Math.max(360, active.columns.length * 140) }} columns={active.columns.map((label, index) => ({ title: label, dataIndex: String(index), width: 140 }))} dataSource={active.rows.slice(0, 20).map((cells, index) => ({ key: index, ...Object.fromEntries(cells.map((cell, column) => [String(column), cell])) }))} /></> : <div className="scene-data-list">{['电源装机及出力', '局部网架与节点', '负荷时序与特性', '储能容量与运行约束'].map((item) => <div key={item}><strong>{item}</strong><span>--</span></div>)}</div>}
      </Drawer>
    </div>
  )
}
