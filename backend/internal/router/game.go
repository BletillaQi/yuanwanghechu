package router

import (
	"math"
	"net/http"
	"strings"
	"yuanwanghechu/backend/internal/game"
	"yuanwanghechu/backend/internal/model"
)

func validPayoffs(values []model.Payoff, count int) bool {
	if len(values) != count {
		return false
	}
	for _, value := range values {
		for _, number := range []float64{value.Outside, value.Inside, value.Synergy} {
			if math.IsNaN(number) || math.IsInf(number, 0) || number < -100 || number > 100 {
				return false
			}
		}
	}
	return true
}
func (s *Server) runGame(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	var input struct {
		model.GameRequest
		Policy *model.Policy `json:"policy"`
	}
	if err := decode(r, &input); err != nil || len(input.Actors) < 1 || len(input.Actors) > 12 || !validPayoffs(input.Before, len(input.Actors)) || !validPayoffs(input.After, len(input.Actors)) {
		reject(w, 400, "invalid game inputs")
		return
	}
	if input.Policy != nil && (input.Policy.Template == "" || len(input.Policy.Values) == 0) {
		reject(w, 400, "invalid policy snapshot")
		return
	}
	seen := map[string]bool{}
	for _, actor := range input.Actors {
		if strings.TrimSpace(actor) == "" || seen[actor] {
			reject(w, 400, "invalid actors")
			return
		}
		seen[actor] = true
	}
	output := model.GameResult{Before: game.Solve(input.Before), After: game.Solve(input.After), Trajectory: game.Trace(input.After)}
	s.mu.Lock()
	policy := s.data.Policies[id]
	if input.Policy != nil {
		policy = *input.Policy
	}
	old, ok := s.data.Traces[id]
	s.data.Traces[id] = model.Trace{Game: input.GameRequest, Result: output, Policy: policy}
	if err := s.save(); err != nil {
		if ok {
			s.data.Traces[id] = old
		} else {
			delete(s.data.Traces, id)
		}
		s.mu.Unlock()
		reject(w, 500, "cannot save game trace")
		return
	}
	s.mu.Unlock()
	respond(w, 200, output)
}
func (s *Server) getTrace(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	s.mu.Lock()
	value, ok := s.data.Traces[id]
	s.mu.Unlock()
	if !ok {
		reject(w, 404, "trace not found")
		return
	}
	respond(w, 200, value)
}
