package router

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestGameAndPersistence(t *testing.T) {
	s := &Server{path: filepath.Join(t.TempDir(), "state.json"), data: Data{Policies: map[string]Policy{}, Traces: map[string]Trace{}}}
	policyBody := []byte(`{"values":{"capacityTarget":1200},"template":"自定义模板"}`)
	request := func(method, path string, body []byte, handler http.HandlerFunc) *httptest.ResponseRecorder {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, path, bytes.NewReader(body))
		r.SetPathValue("id", "offshore")
		handler(w, r)
		return w
	}
	if w := request("PUT", "/api/scenes/offshore/policy", policyBody, s.putPolicy); w.Code != 200 {
		t.Fatalf("policy save: %d %s", w.Code, w.Body.String())
	}
	p := Payoff{Outside: 10, Inside: 0, Synergy: 0}
	q := Payoff{Outside: 10, Inside: 20, Synergy: 0}
	body, _ := json.Marshal(GameRequest{Actors: []string{"发电", "电网"}, Before: []Payoff{p, p}, After: []Payoff{q, q}})
	w := request("POST", "/api/scenes/offshore/game", body, s.runGame)
	if w.Code != 200 {
		t.Fatalf("game: %d %s", w.Code, w.Body.String())
	}
	var result GameResult
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Before) != 1 || len(result.After) != 1 || result.Before[0].Strategies[0] || !result.After[0].Strategies[0] || result.Trajectory.Status != "收敛" {
		t.Fatalf("unexpected result: %+v", result)
	}
	reloaded := &Server{data: Data{}}
	// A new process can load the JSON file without losing the scene records.
	data, err := os.ReadFile(s.path)
	if err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(data, &reloaded.data); err != nil {
		t.Fatal(err)
	}
	if reloaded.data.Traces["offshore"].Policy.Template != "自定义模板" {
		t.Fatal("trace lost policy snapshot")
	}
	if w := request("GET", "/api/scenes/offshore/trace", nil, s.getTrace); w.Code != 200 {
		t.Fatal(w.Code)
	}
	// A run can be submitted before the editor's latest background save finishes.
	withSnapshot := []byte(`{"actors":["用户"],"before":[{}],"after":[{}],"policy":{"values":{"compensation":3},"template":"优化推荐"}}`)
	if w := request("POST", "/api/scenes/offshore/game", withSnapshot, s.runGame); w.Code != 200 {
		t.Fatalf("game with policy snapshot: %d %s", w.Code, w.Body.String())
	}
	if got := s.data.Traces["offshore"].Policy; got.Template != "优化推荐" || got.Values["compensation"] != float64(3) {
		t.Fatalf("trace did not retain the submitted policy: %+v", got)
	}
	if s.data.Policies["offshore"].Template != "自定义模板" {
		t.Fatal("run replaced the editable scene policy")
	}
	if w := request("POST", "/api/scenes/offshore/game", []byte(`{"actors":[]}`), s.runGame); w.Code != 400 {
		t.Fatal("invalid game was accepted")
	}
}
