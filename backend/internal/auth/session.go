package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"errors"
	"time"
)

const SessionLifetime = 12 * time.Hour

func digestToken(token string) []byte {
	if len(token) != 43 {
		return nil
	}
	digest := sha256.Sum256([]byte(token))
	return digest[:]
}

func issueSession(ctx context.Context, tx *sql.Tx, userID int64) (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	_, err := tx.ExecContext(ctx, "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
		digestToken(token), userID, time.Now().Add(SessionLifetime))
	return token, err
}

func (s *Store) Current(ctx context.Context, token string) (User, error) {
	digest := digestToken(token)
	if digest == nil {
		return User{}, ErrUnauthorized
	}
	user, err := readUser(s.db.QueryRowContext(ctx, "SELECT "+userColumns+` FROM auth_users
		WHERE active AND id = (SELECT user_id FROM auth_sessions WHERE token_hash = $1 AND expires_at > now())`, digest))
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrUnauthorized
	}
	return user, err
}

func (s *Store) allowLogin(ctx context.Context, username string) error {
	if _, err := s.db.ExecContext(ctx, "DELETE FROM auth_login_attempts WHERE expires_at <= now()"); err != nil {
		return err
	}
	var attempts int
	err := s.db.QueryRowContext(ctx, `INSERT INTO auth_login_attempts AS bucket (username, attempts, expires_at)
		VALUES ($1, 1, now() + interval '15 minutes')
		ON CONFLICT (username) DO UPDATE SET
			attempts = CASE WHEN bucket.expires_at <= now() THEN 1 ELSE bucket.attempts + 1 END,
			expires_at = CASE WHEN bucket.expires_at <= now() THEN EXCLUDED.expires_at ELSE bucket.expires_at END
		WHERE bucket.expires_at <= now() OR bucket.attempts < 8
		RETURNING attempts`, username).Scan(&attempts)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrThrottled
	}
	return err
}

func (s *Store) Login(ctx context.Context, username, password, oldToken string) (User, string, error) {
	username = normalizeUsername(username)
	if !usernamePattern.MatchString(username) || len(password) == 0 || len(password) > 256 {
		return User{}, "", ErrCredentials
	}
	if err := s.allowLogin(ctx, username); err != nil {
		return User{}, "", err
	}

	var id int64
	var hash string
	err := s.db.QueryRowContext(ctx, "SELECT id, password_hash FROM auth_users WHERE username=$1 AND (active OR pending_approval)", username).Scan(&id, &hash)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return User{}, "", err
	}
	matches, err := s.verifyPassword(ctx, password, hash)
	if err != nil {
		return User{}, "", err
	}
	if !matches {
		return User{}, "", ErrCredentials
	}
	if _, err := s.db.ExecContext(ctx, "DELETE FROM auth_sessions WHERE expires_at <= now()"); err != nil {
		return User{}, "", err
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return User{}, "", err
	}
	defer tx.Rollback()
	user, err := readUser(tx.QueryRowContext(ctx, "SELECT "+userColumns+` FROM auth_users
		WHERE id=$1 AND username=$2 AND password_hash=$3 AND (active OR pending_approval) FOR UPDATE`, id, username, hash))
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, "", ErrCredentials
	}
	if err != nil {
		return User{}, "", err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM auth_login_attempts WHERE username=$1", username); err != nil {
		return User{}, "", err
	}
	if user.PendingApproval {
		if err := tx.Commit(); err != nil {
			return User{}, "", err
		}
		return User{}, "", ErrPendingApproval
	}
	if digest := digestToken(oldToken); digest != nil {
		if _, err := tx.ExecContext(ctx, "DELETE FROM auth_sessions WHERE token_hash=$1", digest); err != nil {
			return User{}, "", err
		}
	}
	token, err := issueSession(ctx, tx, user.ID)
	if err != nil {
		return User{}, "", err
	}
	if err := audit(ctx, tx, "login", user, user); err != nil {
		return User{}, "", err
	}
	return user, token, tx.Commit()
}

func (s *Store) Logout(ctx context.Context, token string) error {
	user, err := s.Current(ctx, token)
	if errors.Is(err, ErrUnauthorized) {
		return nil
	}
	if err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	result, err := tx.ExecContext(ctx, "DELETE FROM auth_sessions WHERE token_hash=$1", digestToken(token))
	if err != nil {
		return err
	}
	if rows, err := result.RowsAffected(); err != nil {
		return err
	} else if rows != 0 {
		if err := audit(ctx, tx, "logout", user, user); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) ChangePassword(ctx context.Context, id int64, token, current, next string) (User, string, error) {
	if !validPassword(next) || len(current) > 256 {
		return User{}, "", ErrInvalid
	}
	var username, hash string
	err := s.db.QueryRowContext(ctx, "SELECT username, password_hash FROM auth_users WHERE id=$1 AND active", id).Scan(&username, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, "", ErrUnauthorized
	}
	if err != nil {
		return User{}, "", err
	}
	if err := s.allowLogin(ctx, username); err != nil {
		return User{}, "", err
	}
	matches, err := s.verifyPassword(ctx, current, hash)
	if err != nil {
		return User{}, "", err
	}
	if !matches {
		return User{}, "", ErrCredentials
	}
	if current == next {
		return User{}, "", ErrSamePassword
	}
	newHash, err := s.hashPassword(ctx, next)
	if err != nil {
		return User{}, "", err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return User{}, "", err
	}
	defer tx.Rollback()

	user, err := readUser(tx.QueryRowContext(ctx, `UPDATE auth_users SET password_hash=$3, must_change_password=false
		WHERE id=$1 AND password_hash=$2 AND active RETURNING `+userColumns, id, hash, newHash))
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, "", ErrUnauthorized
	}
	if err != nil {
		return User{}, "", err
	}
	// Lock the current session so a concurrent logout and this rotation are ordered.
	var sessionID int64
	if err := tx.QueryRowContext(ctx, `SELECT user_id FROM auth_sessions
		WHERE token_hash=$1 AND user_id=$2 AND expires_at > now() FOR UPDATE`, digestToken(token), id).Scan(&sessionID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return User{}, "", ErrUnauthorized
		}
		return User{}, "", err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM auth_sessions WHERE user_id=$1", id); err != nil {
		return User{}, "", err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM auth_login_attempts WHERE username=$1", user.Username); err != nil {
		return User{}, "", err
	}
	rotated, err := issueSession(ctx, tx, id)
	if err != nil {
		return User{}, "", err
	}
	if err := audit(ctx, tx, "password_changed", user, user); err != nil {
		return User{}, "", err
	}
	return user, rotated, tx.Commit()
}
