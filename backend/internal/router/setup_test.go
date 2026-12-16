package router

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/store"
)

func TestFirstAdministratorSetup(t *testing.T) {
	ctx, _, _, dsn := accountTestSchema(t)
	db, err := store.OpenPostgres(dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	accounts, err := auth.Open(ctx, db, "", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := accounts.ProvisionLocalDeveloper(ctx, "development password"); !errors.Is(err, auth.ErrSetupRequired) {
		t.Fatalf("developer provisioning before setup: %v", err)
	}
	dir := t.TempDir()
	workspace, err := store.OpenWorkspace(ctx, db, filepath.Join(dir, "uploads"))
	if err != nil {
		t.Fatal(err)
	}
	statePath := filepath.Join(dir, "state.json")
	local, err := New(statePath, accounts, workspace, true, false)
	if err != nil {
		t.Fatal(err)
	}
	proxied, err := New(statePath, accounts, workspace, true, true)
	if err != nil {
		t.Fatal(err)
	}
	const host = "http://127.0.0.1:8081"
	const setupPath = "/api/auth/setup"
	type setupRequest struct {
		handler http.Handler
		peer    string
		headers map[string]string
	}
	serverBrowser := setupRequest{handler: local, peer: "127.0.0.1:53121"}
	remoteBrowser := setupRequest{handler: local, peer: "192.0.2.5:53121"}
	forwardedBrowser := setupRequest{handler: local, peer: serverBrowser.peer, headers: map[string]string{"X-Forwarded-For": "192.0.2.5"}}
	publicProxy := setupRequest{handler: proxied, peer: "192.0.2.17:53121"}
	setupProxy := setupRequest{handler: proxied, peer: publicProxy.peer, headers: map[string]string{"X-Platform-Local-Setup": "1"}}
	call := func(source setupRequest, method, path, body, origin string, session *http.Cookie) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, host+path, strings.NewReader(body)).WithContext(ctx)
		req.RemoteAddr = source.peer
		for name, value := range source.headers {
			req.Header.Set(name, value)
		}
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		if session != nil {
			req.AddCookie(session)
		}
		rec := httptest.NewRecorder()
		source.handler.ServeHTTP(rec, req)
		return rec
	}
	assertStatus := func(source setupRequest, required, available bool) {
		t.Helper()
		rec := call(source, http.MethodGet, setupPath, "", "", nil)
		var status struct {
			Required  *bool `json:"required"`
			Available *bool `json:"available"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &status); err != nil || rec.Code != http.StatusOK ||
			status.Required == nil || *status.Required != required || status.Available == nil || *status.Available != available ||
			rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("unexpected setup status: %d %s", rec.Code, rec.Body.String())
		}
	}
	assertStatus(serverBrowser, true, true)
	assertStatus(setupProxy, true, true)

	const password = "permanent admin pass phrase"
	input := auth.RegistrationInput{Username: "Site-Admin", DisplayName: "平台管理员", Password: password}
	valid, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	for _, external := range []setupRequest{remoteBrowser, forwardedBrowser, publicProxy} {
		assertStatus(external, true, false)
		if rec := call(external, http.MethodPost, setupPath, string(valid), host, nil); rec.Code != http.StatusForbidden {
			t.Fatalf("public setup request was not rejected: %d", rec.Code)
		}
	}
	if rec := call(serverBrowser, http.MethodPost, setupPath, string(valid), "https://unrelated.test", nil); rec.Code != http.StatusForbidden {
		t.Fatal("cross-origin setup did not return 403")
	}
	if rec := call(serverBrowser, http.MethodPost, setupPath, `{"username":"admin","displayName":"Admin","password":"short"}`, host, nil); rec.Code != http.StatusBadRequest {
		t.Fatal("setup should reject an invalid password")
	}
	if rec := call(serverBrowser, http.MethodPost, "/api/auth/register", `{"username":"another","displayName":"User","password":"another pass phrase"}`, "", nil); rec.Code != http.StatusConflict {
		t.Fatal("public registration should wait for administrator setup")
	}

	results := make(chan *httptest.ResponseRecorder, 2)
	for _, source := range []setupRequest{serverBrowser, setupProxy} {
		go func() { results <- call(source, http.MethodPost, setupPath, string(valid), host, nil) }()
	}
	created, rejected := <-results, <-results
	if created.Code != http.StatusCreated {
		created, rejected = rejected, created
	}
	if created.Code != http.StatusCreated || rejected.Code != http.StatusConflict {
		t.Fatalf("expected only one administrator creation, got %d and %d", created.Code, rejected.Code)
	}
	var user auth.User
	if err := json.Unmarshal(created.Body.Bytes(), &user); err != nil || user.Username != "site-admin" ||
		user.Role != auth.Admin || user.DisplayName != input.DisplayName || !user.Active || user.MustChangePassword {
		t.Fatalf("unexpected administrator account: %+v (%v)", user, err)
	}
	cookies := created.Result().Cookies()
	if len(cookies) != 1 || !cookies[0].HttpOnly || !cookies[0].Secure {
		t.Fatal("setup should issue a secure, HttpOnly session cookie")
	}
	if rec := call(serverBrowser, http.MethodGet, "/api/users", "", "", cookies[0]); rec.Code != http.StatusOK {
		t.Fatal("the new administrator should have immediate access to user management")
	}
	assertStatus(serverBrowser, false, false)
	assertStatus(setupProxy, false, false)
	if rec := call(serverBrowser, http.MethodPost, setupPath, string(valid), "", nil); rec.Code != http.StatusConflict {
		t.Fatal("setup accepted a request after the first administrator was created")
	}
	if rec := call(serverBrowser, http.MethodPost, "/api/auth/login", `{"username":"site-admin","password":"`+password+`"}`, "", nil); rec.Code != http.StatusOK {
		t.Fatal("the password chosen in the setup wizard did not work at login")
	}
}
