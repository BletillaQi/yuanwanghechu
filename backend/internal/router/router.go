package router

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/middleware"
	"yuanwanghechu/backend/internal/model"
	"yuanwanghechu/backend/internal/store"
)

type Policy = model.Policy
type Payoff = model.Payoff
type GameRequest = model.GameRequest
type GameResult = model.GameResult
type Trace = model.Trace
type Data = model.Data
type CustomScene = model.CustomScene
type Task = model.Task
type Upload = model.Upload

type Server struct {
	mu        sync.Mutex
	path      string
	data      model.Data
	workspace *store.Workspace
}

func New(path string, accountStore *auth.Store, workspace *store.Workspace, secureCookie, trustSetupProxy bool) (http.Handler, error) {
	if accountStore == nil || workspace == nil {
		return nil, errors.New("account and workspace storage are required")
	}
	mux, err := newWorkspace(path, workspace)
	if err != nil {
		return nil, err
	}
	accounts := accountRoutes{store: accountStore, secure: secureCookie, trustSetupProxy: trustSetupProxy}
	accounts.register(mux)
	return middleware.Wrap(accounts.protect(mux)), nil
}

func newWorkspace(path string, workspace *store.Workspace) (*http.ServeMux, error) {
	data, err := store.Load(path)
	if err != nil {
		return nil, err
	}
	s := &Server{path: path, data: data, workspace: workspace}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) { respond(w, 200, map[string]string{"status": "ok"}) })
	mux.HandleFunc("GET /api/scenes/{id}/policy", s.getPolicy)
	mux.HandleFunc("PUT /api/scenes/{id}/policy", s.putPolicy)
	mux.HandleFunc("POST /api/scenes/{id}/game", s.runGame)
	mux.HandleFunc("GET /api/scenes/{id}/trace", s.getTrace)
	s.registerWorkspaceRoutes(mux)
	return mux, nil
}
func validID(id string) bool { return id != "" && len(id) <= 80 && !strings.ContainsAny(id, "/\\") }
func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func reject(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}
func decode(r *http.Request, value any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, 1<<20)
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	return d.Decode(value)
}
func (s *Server) save() error { return store.Save(s.path, s.data) }

func (s *Server) getPolicy(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	s.mu.Lock()
	p, ok := s.data.Policies[id]
	s.mu.Unlock()
	if !ok {
		reject(w, 404, "policy not found")
		return
	}
	respond(w, 200, p)
}
func (s *Server) putPolicy(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !validID(id) {
		reject(w, 400, "invalid scene id")
		return
	}
	var policy model.Policy
	if err := decode(r, &policy); err != nil || policy.Template == "" || len(policy.Values) == 0 {
		reject(w, 400, "invalid policy")
		return
	}
	s.mu.Lock()
	old, ok := s.data.Policies[id]
	s.data.Policies[id] = policy
	if err := s.save(); err != nil {
		if ok {
			s.data.Policies[id] = old
		} else {
			delete(s.data.Policies, id)
		}
		s.mu.Unlock()
		reject(w, 500, "cannot save policy")
		return
	}
	s.mu.Unlock()
	respond(w, 200, policy)
}
