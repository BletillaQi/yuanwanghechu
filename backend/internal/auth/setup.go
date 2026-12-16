package auth

import (
	"context"
	"database/sql"
	"errors"
)

var (
	ErrSetupRequired = errors.New("create the first administrator before creating other accounts")
	ErrSetupComplete = errors.New("administrator setup is already complete")
)

func setupRequired(ctx context.Context, db interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}) (bool, error) {
	var required bool
	err := db.QueryRowContext(ctx, `SELECT NOT EXISTS (SELECT 1 FROM auth_users)
		AND NOT EXISTS (SELECT 1 FROM auth_audit_log WHERE action = 'bootstrap_admin')`).Scan(&required)
	return required, err
}

func (s *Store) SetupRequired(ctx context.Context) (bool, error) {
	return setupRequired(ctx, s.db)
}

func (s *Store) SetupFirstAdministrator(ctx context.Context, setup RegistrationInput) (User, string, error) {
	required, err := s.SetupRequired(ctx)
	if err != nil {
		return User{}, "", err
	}
	if !required {
		return User{}, "", ErrSetupComplete
	}
	input := UserInput{Username: setup.Username, DisplayName: setup.DisplayName, Role: Admin, Password: setup.Password}
	if !input.validate() || !validPassword(input.Password) {
		return User{}, "", ErrInvalid
	}
	hash, err := s.hashPassword(ctx, input.Password)
	if err != nil {
		return User{}, "", err
	}
	tx, err := s.beginUserWrite(ctx)
	if err != nil {
		return User{}, "", err
	}
	defer tx.Rollback()
	required, err = setupRequired(ctx, tx)
	if err != nil {
		return User{}, "", err
	}
	if !required {
		return User{}, "", ErrSetupComplete
	}
	user, err := insertUser(ctx, tx, input, hash, false)
	if err != nil {
		return User{}, "", err
	}
	token, err := issueSession(ctx, tx, user.ID)
	if err != nil {
		return User{}, "", err
	}
	if err := audit(ctx, tx, "bootstrap_admin", user, user); err != nil {
		return User{}, "", err
	}
	return user, token, tx.Commit()
}
