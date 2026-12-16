package auth

import (
	"context"
	"database/sql"
	"errors"
)

const localDeveloperUsername = "local-dev"

// ProvisionLocalDeveloper runs from the local setup command and preserves existing accounts.
func (s *Store) ProvisionLocalDeveloper(ctx context.Context, password string) error {
	if !validPassword(password) {
		return errors.New("set LOCAL_DEV_LOGIN_PASSWORD to a password of at least 15 characters")
	}
	hash, err := s.hashPassword(ctx, password)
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
		(username, display_name, role, password_hash, must_change_password, is_test_account)
		VALUES ($1, $2, $3, $4, false, true) ON CONFLICT (username) DO NOTHING RETURNING `+userColumns,
		localDeveloperUsername, "本地开发", Researcher, hash))
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := audit(ctx, tx, "local_developer_provisioned", user, user); err != nil {
		return err
	}
	return tx.Commit()
}
