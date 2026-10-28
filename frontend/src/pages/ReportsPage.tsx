import { Button, Empty } from 'antd'
import { FileBarChart, FileDown, FilePlus2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { reportItems } from '../data'
import type { PrototypeContext } from '../prototypeScenes'

const sceneReports: Record<string, string> = {
  offshore: 'RPT-001', island: 'RPT-002', distribution: 'RPT-003',
  weather: 'RPT-004', vpp: 'RPT-005', carbon: 'RPT-006',
}

export function ReportsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { activeSceneId } = useOutletContext<PrototypeContext>()
  const sceneId = (location.state as { sceneId?: string } | null)?.sceneId ?? activeSceneId
  const items = reportItems.filter((item) => item.id === sceneReports[sceneId])
  const [selectedId, setSelectedId] = useState(sceneReports[sceneId] ?? '')
  const selected = items.find((item) => item.id === selectedId) ?? items[0]
  const download = (item: (typeof reportItems)[number] | undefined) => {
    if (!item) return
    const text = item.name + '\n\n仿真场景：' + item.scene + '\n\n场景分析：--\n政策参数：--\n博弈推演：--\n效能评估：--\n政策建议：--'
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    link.download = item.id + '-template.txt'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return <div className="report-layout">
    <section className="panel report-list-panel">
      <div className="panel-heading"><div><span>成果文件</span><h3>仿真分析报告</h3></div><Button type="primary" icon={<FilePlus2 size={16} />} onClick={() => navigate('/new', { state: { sceneId } })}>新建仿真任务</Button></div>
      <div className="report-items">{items.map((item) => {
        return <div key={item.id} className={'report-item ' + (selectedId === item.id ? 'selected' : '')} onClick={() => setSelectedId(item.id)}>
          <span className="report-icon"><FileBarChart size={20} /></span>
          <div className="report-meta"><strong>{item.name}</strong><span>{item.id} · {item.scene}</span></div>
        </div>
      })}{items.length === 0 && <Empty description="当前场景暂无报告" />}</div>
    </section>
    <section className="panel report-preview">
      <div className="panel-heading"><div><span>文档预览</span><h3>{selected?.name ?? '请选择报告'}</h3></div><div className="action-row"><Button icon={<FileDown size={16} />} onClick={() => download(selected)}>下载模板</Button><Button onClick={() => window.print()}>打印模板</Button></div></div>
      {selected ? <article className="document-page">
        <header><span>源网荷储协同仿真平台</span><h2>{selected.name}</h2><p>场景：{selected.scene}</p></header>
        <section><h3>一、场景分析</h3><p>--</p></section>
        <section><h3>二、政策参数与博弈推演</h3><p>--</p></section>
        <section><h3>三、效能评估与前后对比</h3><p>--</p></section>
        <section><h3>四、政策建议</h3><p>--</p></section>
      </article> : <Empty description="请选择报告" />}
    </section>
  </div>
}
