package router

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var documentKinds = map[string]bool{"optimization": true, "stakeholders": true, "incentive": true, "load-response": true, "game-inputs": true, "policy-tools": true, "runtime-data": true, "market-context": true}
var algorithms = map[string]bool{"policy-optimization": true, "incentive": true, "efficacy": true, "scenario-simulation": true, "report-generation": true}

func (s *Server) registerWorkspaceRoutes(mux *http.ServeMux) {
	s.registerEfficacyRoutes(mux)
	mux.HandleFunc("GET /api/scenes", s.listScenes)
	mux.HandleFunc("POST /api/scenes", s.createScene)
	mux.HandleFunc("GET /api/scenes/{id}/status", s.getStatus)
	mux.HandleFunc("PUT /api/scenes/{id}/status", s.putStatus)
	mux.HandleFunc("GET /api/scenes/{id}/documents/{kind}", s.getDocument)
	mux.HandleFunc("PUT /api/scenes/{id}/documents/{kind}", s.putDocument)
	mux.HandleFunc("GET /api/setup-draft", s.getDraft)
	mux.HandleFunc("PUT /api/setup-draft", s.putDraft)
	mux.HandleFunc("GET /api/tasks", s.listTasks)
	mux.HandleFunc("POST /api/tasks", s.createTask)
	mux.HandleFunc("GET /api/models", s.getModels)
	mux.HandleFunc("GET /api/reports", s.getReports)
	topic2 := &topic2Worker{slot: make(chan struct{}, 1)}
	mux.HandleFunc("POST /api/algorithms/topic2-game", topic2.serveHTTP)
	mux.HandleFunc("GET /api/scenes/{id}/policy-runs", s.listMarketRuns)
	mux.HandleFunc("POST /api/scenes/{id}/policy-runs", s.runMarket(topic2))
	mux.HandleFunc("GET /api/scenes/{id}/policy-runs/{run}", s.getMarketRun)
	mux.HandleFunc("POST /api/algorithms/{kind}", s.unavailableAlgorithm)
	mux.HandleFunc("POST /api/uploads", s.uploadFile)
	mux.HandleFunc("GET /api/uploads/{id}", s.getUpload)
}
func (s *Server) uploadFile(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
	file, header, e := r.FormFile("file")
	if e != nil {
		reject(w, 400, "file required")
		return
	}
	defer file.Close()
	name := filepath.Base(header.Filename)
	ext := strings.ToLower(filepath.Ext(name))
	if name == "" || name == "." || (ext != ".csv" && ext != ".bpa" && ext != ".cime") {
		reject(w, 400, "unsupported file")
		return
	}
	contents, e := io.ReadAll(io.LimitReader(file, (5<<20)+1))
	if e != nil || len(contents) > 5<<20 {
		reject(w, 400, "file exceeds 5 MB")
		return
	}
	id := fmt.Sprintf("upload-%d", time.Now().UnixNano())
	dir := filepath.Join(filepath.Dir(s.path), "uploads")
	if e = os.MkdirAll(dir, 0700); e != nil {
		reject(w, 500, "cannot save upload")
		return
	}
	path := filepath.Join(dir, id)
	if e = os.WriteFile(path, contents, 0600); e != nil {
		reject(w, 500, "cannot save upload")
		return
	}
	uploaded := Upload{ID: id, Name: name, Size: int64(len(contents))}
	s.mu.Lock()
	s.data.Uploads[id] = uploaded
	if e = s.save(); e != nil {
		delete(s.data.Uploads, id)
		s.mu.Unlock()
		_ = os.Remove(path)
		reject(w, 500, "cannot save upload")
		return
	}
	s.mu.Unlock()
	respond(w, 201, uploaded)
}
func (s *Server) getUpload(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid upload id")
		return
	}
	s.mu.Lock()
	item, ok := s.data.Uploads[id]
	s.mu.Unlock()
	if !ok {
		reject(w, 404, "upload not found")
		return
	}
	w.Header().Set("Content-Disposition", "attachment; filename*=UTF-8''"+url.PathEscape(item.Name))
	http.ServeFile(w, r, filepath.Join(filepath.Dir(s.path), "uploads", id))
}
func readRaw(r *http.Request) (json.RawMessage, error) {
	r.Body = http.MaxBytesReader(nil, r.Body, 8<<20)
	var value json.RawMessage
	if e := json.NewDecoder(r.Body).Decode(&value); e != nil {
		return nil, e
	}
	if len(value) == 0 || string(value) == "null" {
		return nil, fmt.Errorf("empty document")
	}
	return value, nil
}
func (s *Server) listScenes(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	out := make([]CustomScene, 0, len(s.data.Scenes))
	for _, scene := range s.data.Scenes {
		out = append(out, scene)
	}
	s.mu.Unlock()
	respond(w, 200, out)
}
func (s *Server) createScene(w http.ResponseWriter, r *http.Request) {
	var scene CustomScene
	r.Body = http.MaxBytesReader(nil, r.Body, 8<<20)
	if e := json.NewDecoder(r.Body).Decode(&scene); e != nil || !strings.HasPrefix(scene.ID, "custom-") || !validID(scene.ID) || strings.TrimSpace(scene.Name) == "" || strings.TrimSpace(scene.Location) == "" || len(scene.Columns) < 2 || len(scene.Rows) == 0 || len(scene.Rows) != scene.RowCount {
		reject(w, 400, "invalid scene")
		return
	}
	for _, row := range scene.Rows {
		if len(row) != len(scene.Columns) {
			reject(w, 400, "invalid CSV rows")
			return
		}
	}
	s.mu.Lock()
	if _, ok := s.data.Scenes[scene.ID]; ok {
		s.mu.Unlock()
		reject(w, 409, "scene exists")
		return
	}
	for _, existing := range s.data.Scenes {
		if existing.Name == scene.Name {
			s.mu.Unlock()
			reject(w, 409, "scene name exists")
			return
		}
	}
	s.data.Scenes[scene.ID] = scene
	if e := s.save(); e != nil {
		delete(s.data.Scenes, scene.ID)
		s.mu.Unlock()
		reject(w, 500, "cannot save scene")
		return
	}
	s.mu.Unlock()
	respond(w, 201, scene)
}
func (s *Server) getStatus(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	s.mu.Lock()
	status := s.data.StatusOverrides[id]
	s.mu.Unlock()
	respond(w, 200, map[string]any{"manual": status})
}
func (s *Server) putStatus(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	var input struct {
		Manual string `json:"manual"`
	}
	if e := decode(r, &input); e != nil || (input.Manual != "" && input.Manual != "待分析" && input.Manual != "分析中" && input.Manual != "已完成") {
		reject(w, 400, "invalid status")
		return
	}
	s.mu.Lock()
	old, ok := s.data.StatusOverrides[id]
	if input.Manual == "" {
		delete(s.data.StatusOverrides, id)
	} else {
		s.data.StatusOverrides[id] = input.Manual
	}
	if e := s.save(); e != nil {
		if ok {
			s.data.StatusOverrides[id] = old
		} else {
			delete(s.data.StatusOverrides, id)
		}
		s.mu.Unlock()
		reject(w, 500, "cannot save status")
		return
	}
	s.mu.Unlock()
	respond(w, 200, input)
}
func (s *Server) getDocument(w http.ResponseWriter, r *http.Request) {
	id, kind := r.PathValue("id"), r.PathValue("kind")
	if !validID(id) || !documentKinds[kind] {
		reject(w, 400, "invalid document key")
		return
	}
	s.mu.Lock()
	v := s.data.Documents[id][kind]
	s.mu.Unlock()
	if len(v) == 0 {
		reject(w, 404, "document not found")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(v)
}
func (s *Server) putDocument(w http.ResponseWriter, r *http.Request) {
	id, kind := r.PathValue("id"), r.PathValue("kind")
	if !validID(id) || !documentKinds[kind] {
		reject(w, 400, "invalid document key")
		return
	}
	value, e := readRaw(r)
	if e != nil {
		reject(w, 400, "invalid document")
		return
	}
	s.mu.Lock()
	if s.data.Documents[id] == nil {
		s.data.Documents[id] = map[string]json.RawMessage{}
	}
	old, ok := s.data.Documents[id][kind]
	s.data.Documents[id][kind] = value
	if e = s.save(); e != nil {
		if ok {
			s.data.Documents[id][kind] = old
		} else {
			delete(s.data.Documents[id], kind)
		}
		s.mu.Unlock()
		reject(w, 500, "cannot save document")
		return
	}
	s.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(value)
}
func (s *Server) getDraft(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	v := s.data.SetupDraft
	s.mu.Unlock()
	if len(v) == 0 {
		reject(w, 404, "draft not found")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(v)
}
func (s *Server) putDraft(w http.ResponseWriter, r *http.Request) {
	v, e := readRaw(r)
	if e != nil {
		reject(w, 400, "invalid draft")
		return
	}
	s.mu.Lock()
	old := s.data.SetupDraft
	s.data.SetupDraft = v
	if e = s.save(); e != nil {
		s.data.SetupDraft = old
		s.mu.Unlock()
		reject(w, 500, "cannot save draft")
		return
	}
	s.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(v)
}
func (s *Server) listTasks(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	out := append([]Task{}, s.data.Tasks...)
	s.mu.Unlock()
	if id := r.URL.Query().Get("sceneId"); id != "" {
		filtered := []Task{}
		for _, task := range out {
			if task.SceneID == id {
				filtered = append(filtered, task)
			}
		}
		out = filtered
	}
	respond(w, 200, out)
}
func (s *Server) createTask(w http.ResponseWriter, r *http.Request) {
	var input struct {
		SceneID       string          `json:"sceneId"`
		Name          string          `json:"name"`
		Configuration json.RawMessage `json:"configuration"`
	}
	r.Body = http.MaxBytesReader(nil, r.Body, 8<<20)
	if e := json.NewDecoder(r.Body).Decode(&input); e != nil || !validID(input.SceneID) || strings.TrimSpace(input.Name) == "" || len(input.Configuration) == 0 {
		reject(w, 400, "invalid task")
		return
	}
	var configuration struct {
		Uploads []Upload `json:"uploads"`
	}
	if e := json.Unmarshal(input.Configuration, &configuration); e != nil {
		reject(w, 400, "invalid task configuration")
		return
	}
	task := Task{ID: fmt.Sprintf("task-%d", time.Now().UnixNano()), SceneID: input.SceneID, Name: input.Name, Status: "排队中", Phase: "等待模型接入", Progress: 0, Updated: time.Now().Format(time.RFC3339), Configuration: input.Configuration}
	s.mu.Lock()
	for _, upload := range configuration.Uploads {
		if saved, ok := s.data.Uploads[upload.ID]; !ok || saved.Name != upload.Name {
			s.mu.Unlock()
			reject(w, 400, "unknown upload")
			return
		}
	}
	s.data.Tasks = append(s.data.Tasks, task)
	if e := s.save(); e != nil {
		s.data.Tasks = s.data.Tasks[:len(s.data.Tasks)-1]
		s.mu.Unlock()
		reject(w, 500, "cannot save task")
		return
	}
	s.mu.Unlock()
	respond(w, 201, task)
}
func (s *Server) getModels(w http.ResponseWriter, r *http.Request) {
	respond(w, 200, []map[string]string{{"name": "policy-optimization", "status": "not_connected"}, {"name": "game-equilibrium", "status": "ready"}, {"name": "topic2-game", "status": "ready"}, {"name": "scenario-simulation", "status": "not_connected"}, {"name": "efficacy", "status": "ready"}, {"name": "report-generation", "status": "not_connected"}})
}
func (s *Server) getReports(w http.ResponseWriter, r *http.Request) { respond(w, 200, []any{}) }
func (s *Server) unavailableAlgorithm(w http.ResponseWriter, r *http.Request) {
	kind := r.PathValue("kind")
	if !algorithms[kind] {
		reject(w, 404, "unknown algorithm")
		return
	}
	respond(w, 501, map[string]string{"status": "not_implemented", "algorithm": kind})
}
