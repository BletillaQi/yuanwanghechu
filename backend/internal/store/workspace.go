package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"

	"yuanwanghechu/backend/internal/model"
)

//go:embed workspace.sql
var workspaceSchema string

var ErrFileTooLarge = errors.New("file exceeds size limit")

type Workspace struct {
	db   *sql.DB
	root string
}

func OpenWorkspace(ctx context.Context, db *sql.DB, root string) (*Workspace, error) {
	absolute, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(absolute, 0700); err != nil {
		return nil, fmt.Errorf("create file storage: %w", err)
	}
	if _, err := db.ExecContext(ctx, workspaceSchema); err != nil {
		return nil, fmt.Errorf("initialize workspace database: %w", err)
	}
	return &Workspace{db: db, root: absolute}, nil
}

type StoredFile struct {
	model.Upload
	Kind    string
	OwnerID sql.NullInt64
}

type StagedFile struct {
	Path   string
	Size   int64
	sha256 string
}

func (f StagedFile) Discard() { _ = os.Remove(f.Path) }

// Stage keeps incomplete uploads off the published file path and on the same volume.
func (s *Workspace) Stage(input io.Reader, suffix string, limit int64) (StagedFile, error) {
	file, err := os.CreateTemp(s.root, ".incoming-*"+suffix)
	if err != nil {
		return StagedFile{}, err
	}
	digest := sha256.New()
	size, err := io.Copy(io.MultiWriter(file, digest), io.LimitReader(input, limit+1))
	if size > limit {
		err = ErrFileTooLarge
	}
	if err == nil {
		err = file.Sync()
	}
	closeErr := file.Close()
	if err == nil {
		err = closeErr
	}
	staged := StagedFile{Path: file.Name(), Size: size, sha256: hex.EncodeToString(digest.Sum(nil))}
	if err != nil {
		staged.Discard()
		return StagedFile{}, err
	}
	return staged, nil
}

func (s *Workspace) FindFile(ctx context.Context, id string) (StoredFile, error) {
	file := StoredFile{Upload: model.Upload{ID: id}}
	err := s.db.QueryRowContext(ctx, `SELECT name, size_bytes, kind, owner_id FROM workspace_files WHERE id=$1`, id).
		Scan(&file.Name, &file.Size, &file.Kind, &file.OwnerID)
	return file, err
}

func (s *Workspace) FilePath(id string) string { return filepath.Join(s.root, id) }

func insertFile(ctx context.Context, tx *sql.Tx, staged StagedFile, kind, name string, ownerID int64) (model.Upload, error) {
	key := make([]byte, 16)
	if _, err := rand.Read(key); err != nil {
		return model.Upload{}, err
	}
	item := model.Upload{ID: kind + "-" + hex.EncodeToString(key), Name: name, Size: staged.Size}
	_, err := tx.ExecContext(ctx, `INSERT INTO workspace_files (id, owner_id, kind, name, size_bytes, sha256)
		VALUES ($1, $2, $3, $4, $5, $6)`, item.ID, ownerID, kind, item.Name, item.Size, staged.sha256)
	return item, err
}

func (s *Workspace) publish(tx *sql.Tx, staged StagedFile, id string) error {
	if err := os.Rename(staged.Path, s.FilePath(id)); err != nil {
		return err
	}
	if runtime.GOOS != "windows" {
		dir, err := os.Open(s.root)
		if err != nil {
			return err
		}
		defer dir.Close()
		if err := dir.Sync(); err != nil {
			return err
		}
	}
	// If the commit outcome is unknown, preserve the blob for any committed reference.
	return tx.Commit()
}

func (s *Workspace) SaveUpload(ctx context.Context, staged StagedFile, name string, ownerID int64) (model.Upload, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.Upload{}, err
	}
	defer tx.Rollback()
	item, err := insertFile(ctx, tx, staged, "upload", name, ownerID)
	if err != nil {
		return model.Upload{}, err
	}
	return item, s.publish(tx, staged, item.ID)
}

func (s *Workspace) SaveEfficacy(ctx context.Context, staged StagedFile, name string, ownerID int64, result *model.EfficacyResult) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(1708741074, hashtext($1))", result.SceneID); err != nil {
		return err
	}
	item, err := insertFile(ctx, tx, staged, "efficacy", name, ownerID)
	if err != nil {
		return err
	}
	result.InputFileID, result.InputHash = item.ID, staged.sha256
	value, err := json.Marshal(result)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO workspace_efficacy_runs (input_file_id, scene_id, result)
		VALUES ($1, $2, $3)`, item.ID, result.SceneID, string(value)); err != nil {
		return err
	}
	return s.publish(tx, staged, item.ID)
}

func (s *Workspace) LatestEfficacy(ctx context.Context, sceneID string) (model.EfficacyResult, sql.NullInt64, error) {
	var value []byte
	var ownerID sql.NullInt64
	var result model.EfficacyResult
	err := s.db.QueryRowContext(ctx, `SELECT r.result, f.owner_id
		FROM workspace_efficacy_runs r JOIN workspace_files f ON f.id = r.input_file_id
		WHERE r.scene_id=$1 ORDER BY r.created_at DESC, r.input_file_id DESC LIMIT 1`, sceneID).Scan(&value, &ownerID)
	if err != nil {
		return result, ownerID, err
	}
	err = json.Unmarshal(value, &result)
	return result, ownerID, err
}

func (s *Workspace) Draft(ctx context.Context, userID int64) (json.RawMessage, error) {
	var value []byte
	err := s.db.QueryRowContext(ctx, `SELECT configuration FROM workspace_setup_drafts WHERE user_id=$1`, userID).Scan(&value)
	return value, err
}

func (s *Workspace) SaveDraft(ctx context.Context, userID int64, value json.RawMessage) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO workspace_setup_drafts (user_id, configuration) VALUES ($1, $2)
		ON CONFLICT (user_id) DO UPDATE SET configuration=EXCLUDED.configuration`, userID, string(value))
	return err
}
