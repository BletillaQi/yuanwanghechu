package router

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func topic2Post(handler http.Handler, path, input string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("POST", path, strings.NewReader(input)))
	return w
}

func TestTopic2Routes(t *testing.T) {
	mux := http.NewServeMux()
	(&Server{}).registerWorkspaceRoutes(mux)
	for _, tc := range []struct {
		path, body string
		code       int
	}{
		{"/api/algorithms/topic2-game", "{", 400},
		{"/api/algorithms/topic2-game", strings.Repeat(" ", (256<<10)+1), 413},
		{"/api/algorithms/load-response", "{}", 404},
	} {
		if w := topic2Post(mux, tc.path, tc.body); w.Code != tc.code {
			t.Fatal(w.Code, w.Body.String())
		}
	}
}

func TestTopic2PythonWorker(t *testing.T) {
	dir, err := filepath.Abs("../../../simulation")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dir, ".venv")); os.IsNotExist(err) && os.Getenv("TOPIC2_PYTHON") == "" {
		t.Skip("create simulation/.venv or set TOPIC2_PYTHON for integration")
	}
	t.Setenv("TOPIC2_DIR", dir)
	w := &topic2Worker{slot: make(chan struct{}, 1)}
	t.Cleanup(w.stop)
	handler := http.HandlerFunc(w.serveHTTP)
	post := func(input string, code int) *httptest.ResponseRecorder {
		t.Helper()
		r := topic2Post(handler, "/api/algorithms/topic2-game", input)
		if r.Code != code {
			t.Fatalf("%d: %.300s", r.Code, r.Body.String())
		}
		return r
	}
	post(`{"scene":{},"policy":{"id":"bad","minStorageReputation":2}}`, 422)
	pid := w.cmd.Process.Pid
	for _, tc := range []struct {
		input string
		want  float64
	}{
		{"{\n \"scene\": {},\n \"policy\": {\"id\":\"A\"}}", 83.895},
		{`{"scene":{},"policy":{"id":"B","minStorageReputation":1}}`, 0},
	} {
		r := post(tc.input, 200)
		var out struct {
			Summary struct {
				Delivered float64 `json:"deliveredKwh"`
			}
			Intervals []json.RawMessage
		}
		if err := json.Unmarshal(r.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		if len(out.Intervals) != 24 || out.Summary.Delivered < tc.want-0.001 || out.Summary.Delivered > tc.want+0.001 {
			t.Fatalf("unexpected hourly results: %d slots, %.5f kWh", len(out.Intervals), out.Summary.Delivered)
		}
		if w.cmd.Process.Pid != pid {
			t.Fatal("worker should be reused")
		}
	}
}
