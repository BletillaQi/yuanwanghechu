export type ActorPayoff = { outside: number; inside: number; synergy: number }
export type Equilibrium = { strategies: boolean[]; payoffs: number[] }
export type Trajectory = { rounds: boolean[][]; status: '收敛' | '循环' | '达到轮次上限' }

export function participationGap(actors: ActorPayoff[], strategies: boolean[], index: number): number {
  const others = strategies.filter(Boolean).length - Number(strategies[index])
  return Math.max(0, actors[index].outside - actors[index].inside - actors[index].synergy * others)
}

function payoff(actors: ActorPayoff[], strategies: boolean[], index: number): number {
  if (!strategies[index]) return actors[index].outside
  return actors[index].inside + actors[index].synergy * (strategies.filter(Boolean).length - 1)
}

export function payoffsForStrategies(actors: ActorPayoff[], strategies: boolean[]): number[] {
  return actors.map((_, index) => payoff(actors, strategies, index))
}

export function solvePureEquilibria(actors: ActorPayoff[]): Equilibrium[] {
  const equilibria: Equilibrium[] = []
  for (let mask = 0; mask < 2 ** actors.length; mask++) {
    const strategies = actors.map((_, index) => Boolean(mask & (1 << index)))
    const stable = actors.every((_, index) => {
      const alternative = [...strategies]
      alternative[index] = !alternative[index]
      return payoff(actors, strategies, index) >= payoff(actors, alternative, index) - 1e-9
    })
    if (stable) equilibria.push({ strategies, payoffs: actors.map((_, index) => payoff(actors, strategies, index)) })
  }
  return equilibria
}

export function traceBestResponses(actors: ActorPayoff[]): Trajectory {
  const rounds: boolean[][] = [actors.map(() => false)]
  const seen = new Set([rounds[0].join(',')])
  for (let round = 0; round < 24; round++) {
    const next = [...rounds[round]]
    for (let index = 0; index < actors.length; index++) {
      const alternative = [...next]
      alternative[index] = !alternative[index]
      if (payoff(actors, alternative, index) > payoff(actors, next, index) + 1e-9) next[index] = alternative[index]
    }
    rounds.push(next)
    if (next.every((choice, index) => choice === rounds[round][index])) return { rounds, status: '收敛' }
    const key = next.join(',')
    if (seen.has(key)) return { rounds, status: '循环' }
    seen.add(key)
  }
  return { rounds, status: '达到轮次上限' }
}
