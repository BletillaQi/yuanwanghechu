import type { ReactNode } from 'react'

export function ScenePolicyLayout({ plan, response, game }: { plan: ReactNode; response: ReactNode; game: ReactNode }) {
  const sections = [
    { id: 'policy-plan', label: '政策方案', content: plan },
    { id: 'policy-response', label: '主体响应', content: response },
    { id: 'policy-game', label: '均衡与冲突', content: game },
  ]
  return <div className="scene-section">
    <div className="scene-section-heading"><h2>政策与博弈</h2></div>
    <nav className="scene-flow-nav" aria-label="政策与博弈分区">
      {sections.map((section, index) => <a key={section.id} href={'#' + section.id}><small>0{index + 1}</small><strong>{section.label}</strong></a>)}
    </nav>
    {sections.map((section, index) => <section key={section.id} id={section.id} className="policy-flow-group" aria-labelledby={section.id + '-heading'}>
      <div className="scene-flow-heading"><span>0{index + 1}</span><h3 id={section.id + '-heading'}>{section.label}</h3></div>
      <div className="policy-flow-content">{section.content}</div>
    </section>)}
  </div>
}
