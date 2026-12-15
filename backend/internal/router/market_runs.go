package router

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/model"
)

var policyScenes = map[string]bool{"vpp": true, "offshore": true, "island": true, "distribution": true, "weather": true, "carbon": true}

func runSceneID(run model.MarketRunInfo) string {
	if run.SceneID == "" {
		return "vpp"
	} // Records saved before scene isolation.
	return run.SceneID
}

func (s *Server) listMarketRuns(w http.ResponseWriter, r *http.Request) {
	sceneID := r.PathValue("id")
	if !policyScenes[sceneID] {
		reject(w, 404, "当前场景尚未配置策略模型")
		return
	}
	user := requestUser(r)
	respond(w, 200, s.marketRunSummaries(user.ID, sceneID, user.Role == auth.Admin))
}

func (s *Server) getReports(w http.ResponseWriter, r *http.Request) {
	respond(w, 200, s.marketRunSummaries(requestUser(r).ID, "", false))
}

func (s *Server) marketRunSummaries(ownerID int64, sceneID string, includeUnowned bool) []model.MarketRunInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	runs := []model.MarketRunInfo{}
	for i := len(s.data.MarketRuns) - 1; i >= 0; i-- {
		run := s.data.MarketRuns[i]
		if run.OwnerID != ownerID && !(includeUnowned && run.OwnerID == 0) {
			continue
		}
		info := run.MarketRunInfo
		info.SceneID = runSceneID(info)
		if sceneID == "" || info.SceneID == sceneID {
			runs = append(runs, info)
		}
	}
	return runs
}

func (s *Server) getMarketRun(w http.ResponseWriter, r *http.Request) {
	user := requestUser(r)
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, run := range s.data.MarketRuns {
		if run.ID == r.PathValue("run") && runSceneID(run.MarketRunInfo) == r.PathValue("id") &&
			(run.OwnerID == user.ID || (run.OwnerID == 0 && user.Role == auth.Admin)) {
			run.SceneID = runSceneID(run.MarketRunInfo)
			respond(w, 200, run)
			return
		}
	}
	reject(w, 404, "未找到这次推演")
}

func (s *Server) runMarket(worker *topic2Worker) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sceneID := r.PathValue("id")
		if !policyScenes[sceneID] {
			reject(w, 404, "当前场景尚未配置策略模型")
			return
		}
		input, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8192))
		var limit *http.MaxBytesError
		if errors.As(err, &limit) {
			reject(w, 413, "方案数据过大")
			return
		}
		scheme := json.RawMessage(input)
		if err != nil || !json.Valid(scheme) {
			reject(w, 400, "方案格式无效")
			return
		}
		var data struct {
			Name  string          `json:"name"`
			Scene json.RawMessage `json:"scene"`
		}
		s.mu.Lock()
		stored := s.data.Documents[sceneID]["market-context"]
		s.mu.Unlock()
		if len(stored) > 0 {
			if err := json.Unmarshal(stored, &data); err != nil || data.Name == "" || len(data.Scene) == 0 || data.Scene[0] != '{' {
				reject(w, 422, "场景数据配置无效")
				return
			}
		} else {
			if sceneID != "vpp" {
				reject(w, 422, "请先在配置场景数据中导入本场景的主体策略、收益与结算规则")
				return
			}
			data.Name = "合成验证日"
			data.Scene = json.RawMessage(`{"id":"vpp","seed":910000}`)
		}
		body, err := json.Marshal(map[string]any{"sceneId": sceneID, "scene": data.Scene, "scheme": scheme})
		if err != nil {
			reject(w, 400, "场景或方案格式无效")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
		defer cancel()
		reply, err := worker.evaluate(ctx, body)
		if err != nil {
			if ctx.Err() != nil {
				reject(w, 504, "推演超时或取消")
				return
			}
			reject(w, 503, "主体推演服务不可用，请检查模型运行环境")
			return
		}
		if reply.Status != 200 {
			respond(w, reply.Status, reply.Data)
			return
		}
		var result struct {
			RuleVersion string `json:"ruleVersion"`
			Before      struct {
				Summary json.RawMessage `json:"summary"`
			} `json:"before"`
			After struct {
				Summary      json.RawMessage `json:"summary"`
				SceneHash    string          `json:"sceneHash"`
				ModelVersion string          `json:"modelVersion"`
			} `json:"after"`
		}
		if err = json.Unmarshal(reply.Data, &result); err != nil || result.After.SceneHash == "" || result.RuleVersion == "" || len(result.After.Summary) == 0 || len(result.Before.Summary) == 0 {
			reject(w, 502, "主体推演结果格式错误")
			return
		}
		var token [16]byte
		if _, err = rand.Read(token[:]); err != nil {
			reject(w, 500, "无法生成推演编号")
			return
		}
		run := model.MarketRun{MarketRunInfo: model.MarketRunInfo{
			SceneID: sceneID, ID: hex.EncodeToString(token[:]), CreatedAt: time.Now().UTC().Format(time.RFC3339Nano),
			Scheme: scheme, RuleVersion: result.RuleVersion, SceneName: data.Name, SceneHash: result.After.SceneHash, ModelVersion: result.After.ModelVersion,
			Before: result.Before.Summary, After: result.After.Summary,
		}, Detail: reply.Data, OwnerID: requestUser(r).ID}
		s.mu.Lock()
		s.data.MarketRuns = append(s.data.MarketRuns, run)
		err = s.save()
		if err != nil {
			s.data.MarketRuns = s.data.MarketRuns[:len(s.data.MarketRuns)-1]
		}
		s.mu.Unlock()
		if err != nil {
			reject(w, 500, "推演记录保存失败")
			return
		}
		respond(w, 201, run)
	}
}
