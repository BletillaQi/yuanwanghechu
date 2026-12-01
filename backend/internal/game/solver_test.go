package game

import (
	"testing"
	"yuanwanghechu/backend/internal/model"
)

func TestSolveMultipleEquilibria(t *testing.T) {
	values := []model.Payoff{{Outside: 1, Inside: 0, Synergy: 2}, {Outside: 1, Inside: 0, Synergy: 2}}
	if got := Solve(values); len(got) != 2 {
		t.Fatalf("wanted two equilibria, got %d", len(got))
	}
}
