package auth

import (
	"context"
	"database/sql"
	"errors"
	"net/netip"
)

type RegistrationInput struct {
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Password    string `json:"password"`
}

func (s *Store) Register(ctx context.Context, registration RegistrationInput, clientIP netip.Addr) error {
	input := UserInput{Username: registration.Username, DisplayName: registration.DisplayName, Role: Researcher, Password: registration.Password}
	if !input.validate() || !validPassword(input.Password) || !clientIP.IsValid() {
		return ErrInvalid
	}
	if err := s.allowRegistration(ctx, clientIP.Unmap().WithZone("")); err != nil {
		return err
	}
	hash, err := s.hashPassword(ctx, input.Password)
	if err != nil {
		return err
	}
	tx, err := s.beginUserWrite(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	required, err := setupRequired(ctx, tx)
	if err != nil {
		return err
	}
	if required {
		return ErrSetupRequired
	}

	user, err := readUser(tx.QueryRowContext(ctx, `INSERT INTO auth_users
		(username, display_name, role, password_hash, active, must_change_password, pending_approval)
		VALUES ($1, $2, $3, $4, false, false, true) RETURNING `+userColumns,
		input.Username, input.DisplayName, input.Role, hash))
	if err != nil {
		return writeError(err)
	}
	if err := audit(ctx, tx, "user_registered", user, user); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) allowRegistration(ctx context.Context, clientIP netip.Addr) error {
	if _, err := s.db.ExecContext(ctx, "DELETE FROM auth_registration_attempts WHERE expires_at <= now()"); err != nil {
		return err
	}
	var attempts int
	err := s.db.QueryRowContext(ctx, `INSERT INTO auth_registration_attempts AS bucket (client_ip, attempts, expires_at)
		VALUES ($1, 1, now() + interval '15 minutes')
		ON CONFLICT (client_ip) DO UPDATE SET
			attempts = CASE WHEN bucket.expires_at <= now() THEN 1 ELSE bucket.attempts + 1 END,
			expires_at = CASE WHEN bucket.expires_at <= now() THEN EXCLUDED.expires_at ELSE bucket.expires_at END
		WHERE bucket.expires_at <= now() OR bucket.attempts < 20
		RETURNING attempts`, clientIP.String()).Scan(&attempts)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrThrottled
	}
	return err
}
