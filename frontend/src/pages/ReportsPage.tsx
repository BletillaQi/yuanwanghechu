import { Button, Empty, Tag, message } from 'antd'
import { Download, FileBarChart, FileDown, FilePlus2, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { reportItems } from '../data'

export function ReportsPage() {
  const [selectedId, setSelectedId] = useState(reportItems[0].id)
  const [generated, setGenerated] = useState<string[]>([])
  const [messageApi, contextHolder] = message.useMessage()
  const selected = useMemo(() => reportItems.find((item) => item.id === selectedId), [selectedId])
  const statusOf = (id: string, original: string) => generated.includes(id) ? '已生成' : original

  const generate = (id: string) => {
    setGenerated((items) => items.includes(id) ? items : [...items, id])
    messageApi.success('报告已在前端原型中生成')
  }
  const download = () => {
    if (!selected) return
    const text = selected.name + '\n\n仿真场景：' + selected.scene + '\n综合建议：优先采用兼顾储能激励与碳约束的协同策略。'
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    link.download = selected.id + '.txt'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return <div className="report-layout">
    {contextHolder}
    <section className="panel report-list-panel">
      <div className="panel-heading"><div><span>成果文件</span><h3>仿真分析报告</h3></div><Button type="primary" icon={<FilePlus2 size={16} />}>新建报告</Button></div>
      <div className="report-items">{reportItems.map((item) => {
        const currentStatus = statusOf(item.id, item.status)
        return <div key={item.id} className={'report-item ' + (selectedId === item.id ? 'selected' : '')} onClick={() => setSelectedId(item.id)}>
          <span className="report-icon"><FileBarChart size={20} /></span>
          <div className="report-meta"><strong>{item.name}</strong><span>{item.id} · {item.scene}</span><small>更新时间：{generated.includes(item.id) ? '刚刚' : item.updated}</small></div>
          <Tag color={currentStatus === '已生成' ? 'success' : currentStatus === '待更新' ? 'warning' : 'default'}>{currentStatus}</Tag>
          {currentStatus !== '已生成' ? <Button type="link" icon={<RefreshCw size={15} />} onClick={(event) => { event.stopPropagation(); generate(item.id) }}>生成</Button> : <Button type="link" icon={<Download size={15} />}>下载</Button>}
        </div>
      })}</div>
    </section>
    <section className="panel report-preview">
      <div className="panel-heading"><div><span>文档预览</span><h3>{selected?.name ?? '请选择报告'}</h3></div><div className="action-row"><Button icon={<FileDown size={16} />} onClick={download}>下载文本预览</Button><Button type="primary" onClick={() => selected && generate(selected.id)}>重新生成</Button></div></div>
      {selected ? <article className="document-page">
        <header><span>源网荷储协同仿真平台</span><h2>{selected.name}</h2><p>任务编号：{selected.id} · 生成日期：2026 年 10 月 27 日</p></header>
        <section><h3>一、仿真场景概述</h3><p>本报告面向“{selected.scene}”场景，基于发电企业、电网企业、储能运营商、负荷聚合商等多主体策略交互，对政策组合的系统影响进行仿真分析。</p></section>
        <section><h3>二、关键结论</h3><ol><li>推荐方案综合评价得分 0.912，系统收益较基准方案提升 12.4%。</li><li>清洁能源消纳率达到 94.2%，碳排放预计下降 18.2%。</li><li>储能容量补偿可提升资源参与积极性，并降低峰谷差。</li></ol></section>
        <section><h3>三、政策建议</h3><p>建议采用阶梯碳价与储能容量补偿的组合机制，同时保留需求响应补贴作为高峰时段的辅助调节手段。正式报告将由后端基于仿真结果生成 PDF 或 Word 文档。</p></section>
        <footer>前端功能原型 · 数据仅用于界面演示</footer>
      </article> : <Empty description="请选择报告" />}
    </section>
  </div>
}
