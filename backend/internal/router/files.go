package router

import (
	"database/sql"
	"errors"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/store"
)

const uploadLimit = 5 << 20

var storedFileID = regexp.MustCompile(`^(upload|efficacy)-[0-9a-f]{32}$`)
var legacyUploadID = regexp.MustCompile(`^upload-[0-9]{1,19}$`)

func canReadFile(user auth.User, ownerID sql.NullInt64) bool {
	return user.Role == auth.Admin || (user.Role == auth.Researcher && ownerID.Valid && user.ID == ownerID.Int64)
}

func (s *Server) uploadFile(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
	file, header, err := r.FormFile("file")
	if err != nil {
		reject(w, 400, "file required")
		return
	}
	defer file.Close()
	defer r.MultipartForm.RemoveAll()
	name := filepath.Base(header.Filename)
	ext := strings.ToLower(filepath.Ext(name))
	if ext != ".csv" && ext != ".bpa" && ext != ".cime" {
		reject(w, 400, "unsupported file")
		return
	}
	staged, err := s.workspace.Stage(file, ext, uploadLimit)
	if errors.Is(err, store.ErrFileTooLarge) {
		reject(w, 400, "file exceeds 5 MiB")
		return
	}
	if err != nil {
		reject(w, 500, "cannot save upload")
		return
	}
	defer staged.Discard()

	uploaded, err := s.workspace.SaveUpload(r.Context(), staged, name, requestUser(r).ID)
	if err != nil {
		reject(w, 500, "cannot save upload")
		return
	}
	respond(w, 201, uploaded)
}

func (s *Server) accessibleFile(r *http.Request, id string) (store.StoredFile, string, error) {
	if storedFileID.MatchString(id) {
		file, err := s.workspace.FindFile(r.Context(), id)
		if err != nil {
			return store.StoredFile{}, "", err
		}
		if !canReadFile(requestUser(r), file.OwnerID) {
			return store.StoredFile{}, "", sql.ErrNoRows
		}
		return file, s.workspace.FilePath(id), nil
	}
	if !legacyUploadID.MatchString(id) {
		return store.StoredFile{}, "", sql.ErrNoRows
	}
	s.mu.Lock()
	item, exists := s.data.Uploads[id]
	s.mu.Unlock()
	if !exists {
		return store.StoredFile{}, "", sql.ErrNoRows
	}
	path := s.workspace.FilePath(id)
	if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
		path = filepath.Join(filepath.Dir(s.path), "uploads", id)
	}
	return store.StoredFile{Upload: item, Kind: "upload"}, path, nil
}

func (s *Server) getUpload(w http.ResponseWriter, r *http.Request) {
	item, path, err := s.accessibleFile(r, r.PathValue("id"))
	if errors.Is(err, sql.ErrNoRows) {
		reject(w, 404, "upload not found")
		return
	}
	if err != nil {
		reject(w, 500, "cannot read upload")
		return
	}
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		reject(w, 404, "upload not found")
		return
	}
	if err != nil {
		reject(w, 500, "cannot read upload")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		reject(w, 500, "cannot read upload")
		return
	}
	w.Header().Set("Content-Disposition", "attachment; filename*=UTF-8''"+url.PathEscape(item.Name))
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, item.Name, info.ModTime(), file)
}
