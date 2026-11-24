import { Button, Select, Slider } from 'antd'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import { payoffsForStrategies } from '../gameEquilibrium'
import type { GameTrace } from './GameEquilibriumPanel'

const speedOptions = [
  { value: 0.5, label: '0.5×' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
]

export function ActorEvolutionPlayback({ game }: { game: GameTrace }) {
  const rounds = game.trajectory.rounds
  const lastRound = rounds.length - 1
  const [round, setRound] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      const next = Math.min(round + 1, lastRound)
      setRound(next)
      if (next === lastRound) setPlaying(false)
    }, 950 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, round, lastRound, speed])

  const strategies = rounds[round]
  const previous = round > 0 ? rounds[round - 1] : null
  const payoffs = payoffsForStrategies(game.afterInputs, strategies)
  const step = (delta: number) => {
    setPlaying(false)
    setRound((current) => Math.max(0, Math.min(lastRound, current + delta)))
  }

  return <div className="actor-replay" aria-label="主体行为演化回放">
    <div className="actor-replay-toolbar">
      <Button icon={<SkipBack size={15} />} title="上一轮" aria-label="上一轮" disabled={round === 0} onClick={() => step(-1)} />
      <Button type="primary" icon={playing ? <Pause size={15} /> : <Play size={15} />} disabled={lastRound === 0}
        onClick={() => {
          if (playing) setPlaying(false)
          else { if (round === lastRound) setRound(0); setPlaying(true) }
        }}>{playing ? '暂停' : '播放'}</Button>
      <Button icon={<SkipForward size={15} />} title="下一轮" aria-label="下一轮" disabled={round === lastRound} onClick={() => step(1)} />
      <span className="actor-replay-counter" role="status">第 {round} / {lastRound} 轮</span>
      <Select aria-label="回放速度" value={speed} options={speedOptions} onChange={setSpeed} />
    </div>
    <Slider className="actor-replay-slider" ariaLabelForHandle="演化回放进度" min={0} max={lastRound} value={round}
      tooltip={{ formatter: (value) => `第 ${value} 轮` }} onChange={(value) => { setPlaying(false); setRound(value) }} />
    <div className="actor-replay-rows">{game.actors.map((actor, index) => {
      const participates = strategies[index]
      const changed = previous && previous[index] !== participates
      return <div className="actor-replay-row" key={actor}>
        <strong>{actor}</strong>
        <div className="actor-replay-strategy"><span data-participates={participates}>{participates ? '参与' : '不参与'}</span>
          <small>{round === 0 ? '初始策略' : changed ? `${previous[index] ? '参与' : '不参与'} → ${participates ? '参与' : '不参与'}` : '策略保持'}</small></div>
        <div className="actor-replay-payoff"><small>当轮收益</small><b>{Number(payoffs[index].toFixed(2))} 分</b></div>
        <div className="actor-replay-track" aria-label={`${actor}策略轨迹`}>{rounds.map((choices, stepIndex) =>
          <span key={stepIndex} className={stepIndex === round ? 'current' : stepIndex > round ? 'future' : ''}
            data-participates={choices[index]} title={`第 ${stepIndex} 轮：${choices[index] ? '参与' : '不参与'}`} />)}</div>
      </div>
    })}</div>
    <div className="actor-replay-caption">政策后主体收益下的顺序最佳响应迭代 · {game.trajectory.status}</div>
  </div>
}
