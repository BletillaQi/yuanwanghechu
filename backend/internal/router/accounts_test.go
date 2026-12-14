package router

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/model"
	"yuanwanghechu/backend/internal/store"
)

func TestPostgresAccountAndWorkspaceLifecycle(t *testing.T) {
	dsn := os.Getenv("ACCOUNT_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set ACCOUNT_TEST_DATABASE_URL to a PostgreSQL test database")
	}
	baseURL, err := url.Parse(dsn)
	if err != nil || baseURL.Host == "" {
		t.Fatal("ACCOUNT_TEST_DATABASE_URL must be a PostgreSQL URL")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	testSchema := fmt.Sprintf("account_test_%d", time.Now().UnixNano())
	if _, err := db.ExecContext(ctx, "CREATE SCHEMA "+testSchema); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if _, err := db.Exec("DROP SCHEMA " + testSchema + " CASCADE"); err != nil {
			t.Error(err)
		}
	}()
	settings := baseURL.Query()
	settings.Set("search_path", testSchema)
	baseURL.RawQuery = settings.Encode()

	const temporary = "temporary pass phrase"
	const permanent = "new secret pass phrase"
	directory := t.TempDir()
	state := filepath.Join(directory, "state.json")
	filesDir := filepath.Join(directory, "persistent-files")
	legacyDir := filepath.Join(directory, "uploads")
	if err := os.Mkdir(legacyDir, 0700); err != nil {
		t.Fatal(err)
	}
	legacyID := "upload-1900000000000000000"
	if err := os.WriteFile(filepath.Join(legacyDir, legacyID), []byte("legacy contents"), 0600); err != nil {
		t.Fatal(err)
	}
	legacy := model.NewData()
	legacy.Uploads[legacyID] = model.Upload{ID: legacyID, Name: "legacy.csv", Size: 15}
	legacy.SetupDraft = json.RawMessage(`{"name":"legacy draft"}`)
	if err := store.Save(state, legacy); err != nil {
		t.Fatal(err)
	}
	open := func(name, password string) (*sql.DB, *store.Workspace, http.Handler) {
		t.Helper()
		connection, err := store.OpenPostgres(baseURL.String())
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = connection.Close() })
		accounts, err := auth.Open(ctx, connection, name, password)
		if err != nil {
			t.Fatal(err)
		}
		workspace, err := store.OpenWorkspace(ctx, connection, filesDir)
		if err != nil {
			t.Fatal(err)
		}
		handler, err := New(state, accounts, workspace, true)
		if err != nil {
			t.Fatal(err)
		}
		return connection, workspace, handler
	}
	connection, workspace, handler := open("PLATFORM-ADMIN", temporary)
	requestBody := func(method, path, contentType string, body []byte, cookie *http.Cookie, want int) *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, "https://platform.test"+path, bytes.NewReader(body)).WithContext(ctx)
		req.Header.Set("Content-Type", contentType)
		if cookie != nil {
			req.AddCookie(cookie)
		}
		handler.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s: want %d, got %d: %s", method, path, want, rec.Code, rec.Body.String())
		}
		return rec
	}
	request := func(method, path, body string, cookie *http.Cookie, want int) *httptest.ResponseRecorder {
		t.Helper()
		return requestBody(method, path, "application/json", []byte(body), cookie, want)
	}
	submitFile := func(path, filename string, contents []byte, cookie *http.Cookie) *httptest.ResponseRecorder {
		t.Helper()
		var body bytes.Buffer
		form := multipart.NewWriter(&body)
		part, err := form.CreateFormFile("file", filename)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := part.Write(contents); err != nil {
			t.Fatal(err)
		}
		if err := form.Close(); err != nil {
			t.Fatal(err)
		}
		return requestBody("POST", path, form.FormDataContentType(), body.Bytes(), cookie, 201)
	}
	readAccount := func(rec *httptest.ResponseRecorder) auth.User {
		t.Helper()
		var user auth.User
		if err := json.Unmarshal(rec.Body.Bytes(), &user); err != nil || user.ID == 0 {
			t.Fatalf("invalid account response: %s", rec.Body.String())
		}
		if strings.Contains(rec.Body.String(), "password_hash") || strings.Contains(rec.Body.String(), "argon2id") {
			t.Fatal("account response contains password material")
		}
		return user
	}
	session := func(rec *httptest.ResponseRecorder) *http.Cookie {
		t.Helper()
		cookies := rec.Result().Cookies()
		if len(cookies) != 1 || !cookies[0].HttpOnly || !cookies[0].Secure || cookies[0].SameSite != http.SameSiteStrictMode {
			t.Fatalf("missing session cookie attributes")
		}
		return cookies[0]
	}
	login := func(name, password string, want int) *httptest.ResponseRecorder {
		t.Helper()
		return request("POST", "/api/auth/login", fmt.Sprintf(`{"username":%q,"password":%q}`, name, password), nil, want)
	}
	change := func(cookie *http.Cookie) *http.Cookie {
		t.Helper()
		body := fmt.Sprintf(`{"currentPassword":%q,"newPassword":%q}`, temporary, permanent)
		return session(request("POST", "/api/auth/password", body, cookie, 200))
	}

	request("GET", "/api/health", "", nil, 200)
	request("GET", "/api/scenes", "", nil, 401)
	initial := login("platform-admin", temporary, 200)
	admin := readAccount(initial)
	if !admin.MustChangePassword || admin.Role != auth.Admin {
		t.Fatal("initial administrator must change password")
	}
	oldAdmin := session(initial)
	request("GET", "/api/users", "", oldAdmin, 403)
	adminCookie := change(oldAdmin)
	request("GET", "/api/auth/session", "", oldAdmin, 401)

	foreign := httptest.NewRequest("POST", "https://platform.test/api/auth/logout", nil).WithContext(ctx)
	foreign.AddCookie(adminCookie)
	foreign.Header.Set("Origin", "https://unrelated.test")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, foreign)
	if rec.Code != 403 {
		t.Fatalf("cross-origin write returned %d", rec.Code)
	}

	createExceptRole := fmt.Sprintf(`"displayName":"Test account","password":%q`, temporary)
	account := readAccount(request("POST", "/api/users", `{"username":"Viewer-01","role":"viewer",`+createExceptRole+"}", adminCookie, 201))
	request("POST", "/api/users", `{"username":"viewer-01","role":"viewer",`+createExceptRole+"}", adminCookie, 409)
	viewerCookie := change(session(login("VIEWER-01", temporary, 200)))
	request("GET", "/api/scenes", "", viewerCookie, 200)
	request("GET", "/api/scenes/offshore/documents/runtime-data", "", viewerCookie, 404)
	request("GET", "/api/scenes/offshore/documents/market-context", "", viewerCookie, 403)
	request("GET", "/api/uploads/example", "", viewerCookie, 403)
	request("GET", "/api/users", "", viewerCookie, 403)
	request("POST", "/api/tasks", "{}", viewerCookie, 403)

	addResearcher := func(username string) (auth.User, *http.Cookie) {
		t.Helper()
		account := readAccount(request("POST", "/api/users", fmt.Sprintf(`{"username":%q,"role":"researcher",`, username)+createExceptRole+"}", adminCookie, 201))
		return account, change(session(login(username, temporary, 200)))
	}
	owner, ownerCookie := addResearcher("storage-owner")
	_, peerCookie := addResearcher("storage-peer")
	if draft := request("GET", "/api/setup-draft", "", adminCookie, 200).Body.String(); !strings.Contains(draft, "legacy draft") {
		t.Fatalf("administrator could not recover legacy draft: %s", draft)
	}
	request("GET", "/api/setup-draft", "", ownerCookie, 404)
	request("PUT", "/api/setup-draft", `{"name":"personal draft"}`, ownerCookie, 200)
	request("GET", "/api/setup-draft", "", peerCookie, 404)
	if legacyCopy := request("GET", "/api/uploads/"+legacyID, "", peerCookie, 200).Body.String(); legacyCopy != "legacy contents" {
		t.Fatal("legacy upload does not match the stored bytes")
	}
	contents := []byte("a,b\n1,2\n")
	uploaded := submitFile("/api/uploads", "measurements.csv", contents, ownerCookie)
	var upload Upload
	if err := json.Unmarshal(uploaded.Body.Bytes(), &upload); err != nil || upload.ID == "" {
		t.Fatalf("upload metadata: %s (%v)", uploaded.Body.String(), err)
	}
	raw, err := os.ReadFile(filepath.Join(filesDir, upload.ID))
	if err != nil || !bytes.Equal(raw, contents) {
		t.Fatalf("upload not saved to persistent volume: %v", err)
	}
	fileAPI := "/api/uploads/" + upload.ID
	request("GET", fileAPI, "", peerCookie, 404)
	request("GET", fileAPI, "", viewerCookie, 403)
	request("GET", fileAPI, "", adminCookie, 200)
	taskWithFile := fmt.Sprintf(`{"name":"private-file-task","sceneId":"offshore","configuration":{"uploads":[{"id":%q,"name":"measurements.csv"}]}}`, upload.ID)
	request("POST", "/api/tasks", taskWithFile, peerCookie, 400)
	request("POST", "/api/tasks", taskWithFile, ownerCookie, 201)

	requestBody("POST", "/api/scenes/offshore/efficacy/stream", "application/x-ndjson", nil, ownerCookie, 400)
	var archived model.EfficacyResult
	var input []byte
	if workbookPath := os.Getenv("EFFICACY_TEST_WORKBOOK"); workbookPath != "" {
		input, err = os.ReadFile(workbookPath)
		if err != nil {
			t.Fatal(err)
		}
		result := submitFile("/api/scenes/offshore/efficacy/file", "annual.xlsx", input, ownerCookie)
		if err := json.Unmarshal(result.Body.Bytes(), &archived); err != nil {
			t.Fatal(err)
		}
	} else {
		input = []byte("test input for archived results")
		staged, err := workspace.Stage(bytes.NewReader(input), ".ndjson", efficacyStreamLimit)
		if err != nil {
			t.Fatal(err)
		}
		defer staged.Discard()
		archived = model.EfficacyResult{SceneID: "offshore", ScoringVersion: "test", InputType: "stream",
			Catalog: json.RawMessage(`{"category":{}}`), Result: json.RawMessage(`{"score":7}`)}
		if err := workspace.SaveEfficacy(ctx, staged, "annual.ndjson", owner.ID, &archived); err != nil {
			t.Fatal(err)
		}
	}
	if archived.InputFileID == "" || archived.InputHash != fmt.Sprintf("%x", sha256.Sum256(input)) {
		t.Fatalf("archive result is missing its input reference or hash: %s", archived.InputFileID)
	}
	archivePath := "/api/uploads/" + archived.InputFileID
	request("GET", archivePath, "", peerCookie, 404)
	if viewerResult := request("GET", "/api/scenes/offshore/efficacy", "", viewerCookie, 200).Body.String(); strings.Contains(viewerResult, "inputFileId") {
		t.Fatal("read-only result exposed the archived file link")
	}

	adminPath := fmt.Sprintf("/api/users/%d", admin.ID)
	request("PATCH", adminPath, `{"active":false}`, adminCookie, 403)
	request("DELETE", adminPath, "", adminCookie, 403)

	if err := connection.Close(); err != nil {
		t.Fatal(err)
	}
	_, _, handler = open("", "")
	request("GET", "/api/auth/session", "", adminCookie, 200)
	request("GET", "/api/auth/session", "", viewerCookie, 200)
	if list := request("GET", "/api/users", "", adminCookie, 200).Body.String(); !strings.Contains(list, "viewer-01") {
		t.Fatalf("expected account after restart: %s", list)
	}
	if data := request("GET", fileAPI, "", ownerCookie, 200).Body.Bytes(); !bytes.Equal(data, contents) {
		t.Fatal("file contents changed across restart")
	}
	if draft := request("GET", "/api/setup-draft", "", ownerCookie, 200).Body.String(); !strings.Contains(draft, "personal draft") {
		t.Fatal("personal draft lost across restart")
	}
	if result := request("GET", "/api/scenes/offshore/efficacy", "", ownerCookie, 200).Body.String(); !strings.Contains(result, archived.InputFileID) {
		t.Fatal("latest result lost its archive link after restart")
	}
	if source := request("GET", archivePath, "", ownerCookie, 200).Body.Bytes(); !bytes.Equal(source, input) {
		t.Fatal("archived input changed across restart")
	}

	target := fmt.Sprintf("/api/users/%d", account.ID)
	request("PATCH", target, `{"active":false}`, adminCookie, 200)
	request("GET", "/api/auth/session", "", viewerCookie, 401)
	login("viewer-01", permanent, 401)
	request("PATCH", target, `{"active":true,"role":"researcher"}`, adminCookie, 200)
	researchCookie := session(login("viewer-01", permanent, 200))
	request("GET", "/api/users", "", researchCookie, 403)
	request("POST", "/api/tasks", `{"name":"test-run","sceneId":"offshore","configuration":{}}`, researchCookie, 201)
	request("PATCH", target, `{"role":"viewer"}`, adminCookie, 200)
	request("GET", "/api/auth/session", "", researchCookie, 401)
	viewerCookie = session(login("viewer-01", permanent, 200))
	request("POST", "/api/tasks", "{}", viewerCookie, 403)

	request("PATCH", target, fmt.Sprintf(`{"password":%q}`, temporary), adminCookie, 200)
	request("GET", "/api/auth/session", "", viewerCookie, 401)
	login("viewer-01", permanent, 401)
	viewerCookie = change(session(login("viewer-01", temporary, 200)))
	request("DELETE", target, "", adminCookie, 204)
	request("GET", "/api/auth/session", "", viewerCookie, 401)
	request("POST", "/api/auth/logout", "", adminCookie, 204)
	request("GET", "/api/auth/session", "", adminCookie, 401)

	var audited int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM "+testSchema+".auth_audit_log WHERE action='user_deleted' AND target_username='viewer-01'").Scan(&audited); err != nil || audited != 1 {
		t.Fatalf("expected deletion audit record, got %d (%v)", audited, err)
	}
	for attempt := 0; attempt < 8; attempt++ {
		login("nonexistent-user", "wrong", 401)
	}
	login("nonexistent-user", "wrong", 429)
}
