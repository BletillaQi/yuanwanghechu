package router

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestEfficacyIngestRoutes(t *testing.T) {
	handler, err := New(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		method, path, contentType string
		status                    int
	}{
		{"GET", "/api/scenes/island/efficacy", "", http.StatusOK},
		{"GET", "/api/scenes/custom/efficacy", "", http.StatusNotFound},
		{"POST", "/api/scenes/custom/efficacy/file", "", http.StatusNotFound},
		{"POST", "/api/scenes/island/efficacy/file", "application/json", http.StatusBadRequest},
		{"POST", "/api/scenes/island/efficacy/stream", "application/json", http.StatusUnsupportedMediaType},
		{"POST", "/api/scenes/island/efficacy/stream", "application/x-ndjson", http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.method+" "+tc.path+" "+tc.contentType, func(t *testing.T) {
			request := httptest.NewRequest(tc.method, tc.path, strings.NewReader(""))
			request.Header.Set("Content-Type", tc.contentType)
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != tc.status {
				t.Fatalf("status = %d, want %d: %s", recorder.Code, tc.status, recorder.Body)
			}
			if tc.status == http.StatusOK && strings.TrimSpace(recorder.Body.String()) != "null" {
				t.Fatalf("empty result = %s, want null", recorder.Body)
			}
		})
	}
}
