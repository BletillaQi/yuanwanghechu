package game

import (
	"fmt"
	"yuanwanghechu/backend/internal/model"
)

func payoffAt(values []model.Payoff, strategies []bool, index int) float64 {
	if !strategies[index] {
		return values[index].Outside
	}
	others := 0
	for at, choice := range strategies {
		if at != index && choice {
			others++
		}
	}
	return values[index].Inside + values[index].Synergy*float64(others)
}

func Solve(values []model.Payoff) []model.Equilibrium {
	out := []model.Equilibrium{}
	for mask := 0; mask < 1<<len(values); mask++ {
		strategies := make([]bool, len(values))
		for index := range values {
			strategies[index] = mask&(1<<index) != 0
		}
		stable := true
		payoffs := make([]float64, len(values))
		for index := range values {
			payoffs[index] = payoffAt(values, strategies, index)
			strategies[index] = !strategies[index]
			alternative := payoffAt(values, strategies, index)
			strategies[index] = !strategies[index]
			if payoffs[index] < alternative-1e-9 {
				stable = false
				break
			}
		}
		if stable {
			out = append(out, model.Equilibrium{Strategies: strategies, Payoffs: payoffs})
		}
	}
	return out
}

func Trace(values []model.Payoff) model.Trajectory {
	current := make([]bool, len(values))
	out := model.Trajectory{Rounds: [][]bool{current}}
	seen := map[string]bool{fmt.Sprint(current): true}
	for round := 0; round < 24; round++ {
		next := append([]bool(nil), current...)
		for index := range values {
			before := payoffAt(values, next, index)
			next[index] = !next[index]
			if payoffAt(values, next, index) <= before+1e-9 {
				next[index] = !next[index]
			}
		}
		out.Rounds = append(out.Rounds, next)
		key := fmt.Sprint(next)
		if key == fmt.Sprint(current) {
			out.Status = "收敛"
			return out
		}
		if seen[key] {
			out.Status = "循环"
			return out
		}
		seen[key] = true
		current = next
	}
	out.Status = "达到轮次上限"
	return out
}
