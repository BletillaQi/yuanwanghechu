package router

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/model"
)

func TestMarketSchemeHistory(t *testing.T) {
	dir, err := filepath.Abs("../../../simulation")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(filepath.Join(dir, ".venv")); os.IsNotExist(err) && os.Getenv("TOPIC2_PYTHON") == "" {
		t.Skip("create simulation/.venv or set TOPIC2_PYTHON for integration")
	}
	t.Setenv("TOPIC2_DIR", dir)
	path := filepath.Join(t.TempDir(), "state.json")
	h, err := newWorkspace(path, nil)
	if err != nil {
		t.Fatal(err)
	}
	const runs = "/api/scenes/vpp/policy-runs"
	const contextPath = "/api/scenes/vpp/documents/market-context"
	user := auth.User{ID: 1, Role: auth.Researcher}
	call := func(method, route, body string, code int) []byte {
		t.Helper()
		resp := httptest.NewRecorder()
		req := httptest.NewRequest(method, route, strings.NewReader(body))
		h.ServeHTTP(resp, req.WithContext(context.WithValue(req.Context(), accountKey{}, user)))
		if resp.Code != code {
			t.Fatalf("%s %s: %d %.240s", method, route, resp.Code, resp.Body.String())
		}
		return resp.Body.Bytes()
	}
	call("PUT", contextPath, `{"name":"测试日","scene":{"seed":910001}}`, 200)
	body := `{"name":"峰段补偿","source":"手动配置","tools":["需求响应补偿"],"values":{"compensation":0.7,"responseStartHour":17,"responseEndHour":20}}`
	var saved model.MarketRun
	if err := json.Unmarshal(call("POST", runs, body, 201), &saved); err != nil {
		t.Fatal(err)
	}
	if saved.SceneID != "vpp" || saved.ID == "" || saved.RuleVersion == "" || saved.SceneName != "测试日" || !strings.Contains(string(saved.Detail), `"seed":910001`) {
		t.Fatal("missing input snapshot or rule version")
	}
	call("POST", runs, `{"name":"无效方案","source":"手动配置","tools":["未知"],"values":{}}`, 422)
	call("PUT", contextPath, `{"name":"其他日","scene":{"seed":42}}`, 200)
	h, err = newWorkspace(path, nil)
	if err != nil {
		t.Fatal(err)
	}
	var history []model.MarketRunInfo
	if err := json.Unmarshal(call("GET", runs, "", 200), &history); err != nil || len(history) != 1 || history[0].ID != saved.ID {
		t.Fatal("history must contain only the successful run", err)
	}
	var restored model.MarketRun
	if err := json.Unmarshal(call("GET", runs+"/"+saved.ID, "", 200), &restored); err != nil || string(restored.Detail) != string(saved.Detail) {
		t.Fatal("the saved run must survive a scene change and store reload", err)
	}
	if !strings.Contains(string(call("GET", "/api/reports", "", 200)), saved.ID) {
		t.Fatal("the owner should receive a report after a successful run")
	}
	for _, other := range []auth.User{{ID: 2, Role: auth.Researcher}, {ID: 3, Role: auth.Admin}} {
		user = other
		if string(call("GET", "/api/reports", "", 200)) != "[]\n" || string(call("GET", runs, "", 200)) != "[]\n" {
			t.Fatal("another account can see the owner's report or history")
		}
		call("GET", runs+"/"+saved.ID, "", 404)
	}
	user = auth.User{ID: 2, Role: auth.Researcher}
	var peerRun model.MarketRun
	if err := json.Unmarshal(call("POST", runs, body, 201), &peerRun); err != nil {
		t.Fatal(err)
	}
	for ownerID, want := range map[int64]string{1: saved.ID, 2: peerRun.ID} {
		user = auth.User{ID: ownerID, Role: auth.Researcher}
		var reports []model.MarketRunInfo
		if err := json.Unmarshal(call("GET", "/api/reports", "", 200), &reports); err != nil || len(reports) != 1 || reports[0].ID != want {
			t.Fatalf("account %d must receive only its own report: %v", ownerID, err)
		}
	}
	user = auth.User{ID: 3, Role: auth.Admin}
	call("GET", runs+"/missing", "", http.StatusNotFound)
	call("GET", "/api/scenes/offshore/policy-runs/"+saved.ID, "", http.StatusNotFound)
	if string(call("GET", "/api/scenes/offshore/policy-runs", "", 200)) != "[]\n" {
		t.Fatal("runs must be isolated by scene")
	}
	call("POST", "/api/scenes/offshore/policy-runs", body, 422)
	call("POST", "/api/scenes/unknown/policy-runs", body, 404)
	// Old persisted VPP records lack sceneId; keep them reachable only under VPP.
	var legacy model.Data
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(raw, &legacy); err != nil {
		t.Fatal(err)
	}
	legacy.MarketRuns[0].SceneID = ""
	legacy.MarketRuns[0].OwnerID = 0
	raw, err = json.Marshal(legacy)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, raw, 0600); err != nil {
		t.Fatal(err)
	}
	h, err = newWorkspace(path, nil)
	if err != nil {
		t.Fatal(err)
	}
	var migrated model.MarketRun
	if err = json.Unmarshal(call("GET", runs+"/"+saved.ID, "", 200), &migrated); err != nil || migrated.SceneID != "vpp" {
		t.Fatal("legacy VPP run must remain accessible", err)
	}
	if string(call("GET", "/api/reports", "", 200)) != "[]\n" {
		t.Fatal("unowned legacy results must not appear as anyone's personal reports")
	}
	call("GET", "/api/scenes/carbon/policy-runs/"+saved.ID, "", 404)
}
