package router

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestWorkspaceRoutes(t *testing.T) {
	s := &Server{path: filepath.Join(t.TempDir(), "state.json"), data: Data{
		Policies: map[string]Policy{}, Traces: map[string]Trace{}, Documents: map[string]map[string]json.RawMessage{},
		Scenes: map[string]CustomScene{}, StatusOverrides: map[string]string{}, Tasks: []Task{}, Uploads: map[string]Upload{},
	}}
	mux := http.NewServeMux()
	s.registerWorkspaceRoutes(mux)
	call := func(method, path, body string) *httptest.ResponseRecorder {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		mux.ServeHTTP(w, r)
		return w
	}
	scene := `{"id":"custom-test","shortName":"测试","name":"测试场景","location":"福建","description":"测试","fileName":"data.csv","columns":["a","b"],"rowCount":1,"rows":[["1","2"]],"preview":[["1","2"]]}`
	if w := call("POST", "/api/scenes", scene); w.Code != 201 {
		t.Fatalf("create scene: %d %s", w.Code, w.Body.String())
	}
	if w := call("GET", "/api/scenes", ""); w.Code != 200 || !bytes.Contains(w.Body.Bytes(), []byte("custom-test")) {
		t.Fatalf("list scenes: %s", w.Body.String())
	}
	if w := call("PUT", "/api/scenes/custom-test/status", `{"manual":"分析中"}`); w.Code != 200 {
		t.Fatal(w.Code)
	}
	if w := call("GET", "/api/scenes/custom-test/status", ""); !bytes.Contains(w.Body.Bytes(), []byte("分析中")) {
		t.Fatal(w.Body.String())
	}
	if w := call("PUT", "/api/scenes/custom-test/documents/stakeholders", `{"generator":{"current":5}}`); w.Code != 200 {
		t.Fatal(w.Code)
	}
	if w := call("GET", "/api/scenes/custom-test/documents/stakeholders", ""); !bytes.Contains(w.Body.Bytes(), []byte("generator")) {
		t.Fatal(w.Body.String())
	}
	if w := call("POST", "/api/tasks", `{"sceneId":"custom-test","name":"测试任务","configuration":{"combinations":1}}`); w.Code != 201 || !bytes.Contains(w.Body.Bytes(), []byte("排队中")) {
		t.Fatal(w.Body.String())
	}
	if w := call("GET", "/api/tasks?sceneId=custom-test", ""); !bytes.Contains(w.Body.Bytes(), []byte("测试任务")) {
		t.Fatal(w.Body.String())
	}
	if w := call("POST", "/api/algorithms/efficacy", `{}`); w.Code != 501 {
		t.Fatal(w.Code)
	}
	if w := call("POST", "/api/algorithms/unknown", `{}`); w.Code != 404 {
		t.Fatal(w.Code)
	}
}
