import { Button, Empty, Tag } from 'antd'
import { FileBarChart, FileDown, Route } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { reportItems } from '../data'
import type { PrototypeContext } from '../prototypeScenes'

const sceneReports: Record<string, string> = {
  offshore: 'RPT-001', island: 'RPT-002', distribution: 'RPT-004',
  vpp: 'RPT-005', carbon: 'RPT-006',
}

export function ReportCenterPage() {
  const { activeSceneId } = useOutletContext<PrototypeContext>()
  const routeScene = (useLocation().state as { sceneId?: string } | null)?.sceneId ?? activeSceneId
  const [selectedId, setSelectedId] = useState(sceneReports[routeScene] ?? 'RPT-001')
  const selected = reportItems.find((item) => item.id === selectedId)

  return <div className="report-layout">
    <section className="panel report-list-panel"><div className="panel-heading"><div><span>六份场景交付物</span><h3>政策组合比选及建议报告</h3></div></div>
      <div className="report-items">{reportItems.map((item) => <button type="button" key={item.id} className={'report-item ' + (selectedId === item.id ? 'selected' : '')} onClick={() => setSelectedId(item.id)}>
        <span className="report-icon"><FileBarChart size={20} /></span><span className="report-meta"><strong>{item.name}</strong><span>{item.scene}</span></span><Tag>{item.status}</Tag>
      </button>)}</div>
      <div className="report-path"><Route size={17} /><div><strong>政策调控路径验证报告</strong><span>当前状态、调控节点、措施与目标效果</span></div><Tag>待生成</Tag></div>
    </section>
    <section className="panel report-preview"><div className="panel-heading"><div><span>报告内容</span><h3>{selected?.name ?? '请选择报告'}</h3></div>
      <Button icon={<FileDown size={16} />} disabled>导出 PDF</Button></div>
      {selected ? <article className="document-page"><header><span>源网荷储协同评估与治理政策仿真平台</span><h2>{selected.name}</h2><p>试点：{selected.scene} · {selected.status}</p></header>
        <section><h3>一、场景描述与数据边界</h3><p>--</p></section>
        <section><h3>二、政策工具组合及参数</h3><p>--</p></section>
        <section><h3>三、主体博弈均衡结果</h3><p>--</p></section>
        <section><h3>四、八维政策效果与方案排序</h3><p>--</p></section>
        <section><h3>五、敏感性与调控路径</h3><p>--</p></section>
        <section><h3>六、最优政策建议</h3><p>--</p></section>
      </article> : <Empty description="请选择报告" />}
    </section>
  </div>
}
