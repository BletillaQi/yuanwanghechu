import { Tag } from 'antd'
import { GitBranch } from 'lucide-react'
import type { GameTrace } from './GameEquilibriumPanel'
import { policyCategories, type PolicyValues } from '../policyParameters'
import { evaluationDimensions } from '../data'

export type CausalTraceSnapshot = { game: GameTrace; policy: PolicyValues; template: string }

function score(value: number) { return Number(value.toFixed(2)) }

export function CausalTracePanel({ snapshot, policy, template }: {
  snapshot: CausalTraceSnapshot | null
  policy: PolicyValues
  template: string
}) {
  const game = snapshot?.game
  const before = game?.before
  const after = game?.after
  const values = snapshot?.policy ?? policy
  const source = snapshot?.template ?? template

  return <section className="scene-panel causal-trace-panel" aria-label="完整因果链回溯">
    <div className="scene-panel-title"><div><GitBranch size={18} /><h3>完整因果链回溯</h3></div><span>{game ? '最近一次博弈推演' : '当前场景'}</span></div>
    <ol className="causal-trace-list">
      <li className="causal-trace-step">
        <span className="causal-trace-number">01</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>政策参数设置</h4><Tag>已配置</Tag></div>
          <p>政策模板：{source} · 五类政策工具参数</p>
          <details><summary>查看参数快照</summary><div className="causal-policy-groups">{policyCategories.map((category) =>
            <div key={category.key}><strong>{category.label}</strong>{category.fields.map((field) =>
              <span key={field.key}>{field.label}：{values[field.key]}{'unit' in field ? field.unit : ''}</span>)}</div>)}</div></details>
        </div>
      </li>
      <li className="causal-trace-step">
        <span className="causal-trace-number">02</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>博弈模型输入</h4><Tag color={game ? 'success' : 'default'}>{game ? '已录入' : '待推演'}</Tag></div>
          <p>输入来源：手动录入的政策前后主体收益参数。</p>
          {game && <details><summary>查看政策前后收益输入</summary><div className="causal-input-scroll"><table>
            <thead><tr><th scope="col">主体</th><th scope="col">政策前不参与</th><th scope="col">政策前参与</th><th scope="col">政策前协同增益</th><th scope="col">政策后不参与</th><th scope="col">政策后参与</th><th scope="col">政策后协同增益</th></tr></thead>
            <tbody>{game.actors.map((actor, index) => <tr key={actor}><th scope="row">{actor}</th>
              <td>{score(game.beforeInputs[index].outside)}</td><td>{score(game.beforeInputs[index].inside)}</td><td>{score(game.beforeInputs[index].synergy)}</td>
              <td>{score(game.afterInputs[index].outside)}</td><td>{score(game.afterInputs[index].inside)}</td><td>{score(game.afterInputs[index].synergy)}</td>
            </tr>)}</tbody>
          </table></div></details>}
        </div>
      </li>
      <li className="causal-trace-step">
        <span className="causal-trace-number">03</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>主体策略演化</h4><Tag color={game ? 'success' : 'default'}>{game ? game.trajectory.status : '待推演'}</Tag></div>
          {game ? <div className="causal-rounds">{game.trajectory.rounds.map((round, index) => <div key={index}>
            <strong>第 {index} 轮</strong><span>{game.actors.map((actor, actorIndex) => `${actor}：${round[actorIndex] ? '参与' : '不参与'}`).join(' · ')}</span>
          </div>)}</div> : <p>--</p>}
        </div>
      </li>
      <li className="causal-trace-step">
        <span className="causal-trace-number">04</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>均衡结果</h4><Tag color={before && after ? 'success' : 'default'}>{game ? before && after ? '已求解' : '未找到纯策略均衡' : '待推演'}</Tag></div>
          {before && after ? <div className="causal-equilibrium-rows">{game.actors.map((actor, index) => <div key={actor}>
            <strong>{actor}</strong><span>政策前 {before.strategies[index] ? '参与' : '不参与'} · {score(before.payoffs[index])} 分</span>
            <span>政策后 {after.strategies[index] ? '参与' : '不参与'} · {score(after.payoffs[index])} 分</span>
          </div>)}</div> : <p>--</p>}
        </div>
      </li>
      <li className="causal-trace-step">
        <span className="causal-trace-number">05</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>效能评估输入</h4><Tag>未提交</Tag></div>
          <p>{after ? game.actors.map((actor, index) => `${actor}：${after.strategies[index] ? '参与' : '不参与'}`).join(' · ') : '--'}</p>
        </div>
      </li>
      <li className="causal-trace-step">
        <span className="causal-trace-number">06</span><div className="causal-trace-content">
          <div className="causal-trace-heading"><h4>八维效能得分输出</h4><Tag>未计算</Tag></div>
          <div className="causal-output"><span>综合效能得分</span><strong>-- / 100</strong>{evaluationDimensions.map((dimension) =>
            <div key={dimension}><span>{dimension}</span><strong>--</strong></div>)}</div>
        </div>
      </li>
    </ol>
  </section>
}
