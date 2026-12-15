package auth

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/lib/pq"
)

const (
	Admin      = "admin"
	Researcher = "researcher"
)

var (
	ErrInvalid         = errors.New("invalid account data")
	ErrCredentials     = errors.New("invalid credentials")
	ErrPendingApproval = errors.New("account pending approval")
	ErrThrottled       = errors.New("too many password requests")
	ErrUnauthorized    = errors.New("session expired")
	ErrForbidden       = errors.New("insufficient permissions")
	ErrNotFound        = errors.New("user not found")
	ErrDuplicate       = errors.New("username already exists")
	ErrSelf            = errors.New("cannot change your own role or status or delete your own account")
	ErrSamePassword    = errors.New("new password must differ from current password")
	usernamePattern    = regexp.MustCompile(`^[a-z0-9._-]{1,32}$`)
)

//go:embed schema.sql
var schema string

type User struct {
	ID                 int64  `json:"id"`
	Username           string `json:"username"`
	DisplayName        string `json:"displayName"`
	Role               string `json:"role"`
	Active             bool   `json:"active"`
	MustChangePassword bool   `json:"mustChangePassword"`
	PendingApproval    bool   `json:"pendingApproval"`
}

type UserInput struct {
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Role        string `json:"role"`
	Password    string `json:"password"`
}

type UserUpdate struct {
	Username    *string `json:"username"`
	DisplayName *string `json:"displayName"`
	Role        *string `json:"role"`
	Active      *bool   `json:"active"`
	Password    string  `json:"password"`
}

type Store struct {
	db            *sql.DB
	passwordSlots chan struct{}
}

func Open(ctx context.Context, db *sql.DB, adminUsername, adminPassword string) (*Store, error) {
	store := &Store{db: db, passwordSlots: make(chan struct{}, 4)}
	if err := store.initialize(ctx, adminUsername, adminPassword); err != nil {
		return nil, fmt.Errorf("initialize account database: %w", err)
	}
	return store, nil
}

func (s *Store) initialize(ctx context.Context, username, password string) error {
	tx, err := s.beginUserWrite(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, schema); err != nil {
		return err
	}
	var hasUsers bool
	if err := tx.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM auth_users)").Scan(&hasUsers); err != nil {
		return err
	}
	if !hasUsers {
		username = normalizeUsername(username)
		if !usernamePattern.MatchString(username) || !validPassword(password) {
			return errors.New("set BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD (15 characters minimum) to create the first administrator")
		}
		hash, err := s.hashPassword(ctx, password)
		if err != nil {
			return err
		}
		admin, err := insertUser(ctx, tx, UserInput{Username: username, DisplayName: "平台管理员", Role: Admin}, hash)
		if err != nil {
			return err
		}
		if err := audit(ctx, tx, "bootstrap_admin", admin, admin); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Serialize account administration so queued writes recheck the actor's access.
func (s *Store) beginUserWrite(ctx context.Context) (*sql.Tx, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(1708741073, 1)"); err != nil {
		tx.Rollback()
		return nil, err
	}
	return tx, nil
}

func normalizeUsername(username string) string {
	return strings.ToLower(strings.TrimSpace(username))
}

func (input *UserInput) validate() bool {
	input.Username = normalizeUsername(input.Username)
	input.DisplayName = strings.TrimSpace(input.DisplayName)
	if input.Role == "viewer" {
		input.Role = Researcher
	}
	size := utf8.RuneCountInString(input.DisplayName)
	return usernamePattern.MatchString(input.Username) && !strings.ContainsRune(input.DisplayName, 0) &&
		size >= 1 && size <= 32 && (input.Role == Admin || input.Role == Researcher)
}

const userColumns = "id, username, display_name, role, active, must_change_password, pending_approval"

type scanner interface{ Scan(...any) error }

func readUser(row scanner, extra ...any) (User, error) {
	var u User
	err := row.Scan(append([]any{&u.ID, &u.Username, &u.DisplayName, &u.Role, &u.Active, &u.MustChangePassword, &u.PendingApproval}, extra...)...)
	return u, err
}

func audit(ctx context.Context, tx *sql.Tx, action string, actor, target User) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO auth_audit_log
		(action, actor_id, actor_username, target_id, target_username) VALUES ($1, $2, $3, $4, $5)`,
		action, actor.ID, actor.Username, target.ID, target.Username)
	return err
}

func writeError(err error) error {
	var dbErr *pq.Error
	if errors.As(err, &dbErr) && dbErr.Constraint == "auth_users_username_key" {
		return ErrDuplicate
	}
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	return err
}
