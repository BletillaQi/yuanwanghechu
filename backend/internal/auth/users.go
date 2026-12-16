package auth

import (
	"context"
	"database/sql"
	"errors"
)

func (s *Store) Users(ctx context.Context) ([]User, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT "+userColumns+" FROM auth_users WHERE NOT is_test_account ORDER BY username")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []User{}
	for rows.Next() {
		user, err := readUser(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, user)
	}
	return result, rows.Err()
}

func insertUser(ctx context.Context, tx *sql.Tx, input UserInput, hash string, mustChangePassword bool) (User, error) {
	return readUser(tx.QueryRowContext(ctx, `INSERT INTO auth_users
		(username, display_name, role, password_hash, must_change_password) VALUES ($1, $2, $3, $4, $5) RETURNING `+userColumns,
		input.Username, input.DisplayName, input.Role, hash, mustChangePassword))
}

func (s *Store) CreateUser(ctx context.Context, actorID int64, input UserInput) (User, error) {
	if !input.validate() || !validPassword(input.Password) {
		return User{}, ErrInvalid
	}
	hash, err := s.hashPassword(ctx, input.Password)
	if err != nil {
		return User{}, err
	}
	return s.manage(ctx, actorID, func(tx *sql.Tx, _ User) (User, string, error) {
		user, err := insertUser(ctx, tx, input, hash, true)
		return user, "user_created", err
	})
}

func (s *Store) UpdateUser(ctx context.Context, actorID, targetID int64, input UserUpdate) (User, error) {
	if input.Password != "" && !validPassword(input.Password) {
		return User{}, ErrInvalid
	}
	var hash string
	if input.Password != "" {
		var err error
		hash, err = s.hashPassword(ctx, input.Password)
		if err != nil {
			return User{}, err
		}
	}
	return s.manage(ctx, actorID, func(tx *sql.Tx, actor User) (User, string, error) {
		target, err := readUser(tx.QueryRowContext(ctx, "SELECT "+userColumns+" FROM auth_users WHERE id = $1 FOR UPDATE", targetID))
		if err != nil {
			return User{}, "", err
		}
		updated := UserInput{Username: target.Username, DisplayName: target.DisplayName, Role: target.Role}
		active := target.Active
		if input.Username != nil {
			updated.Username = *input.Username
		}
		if input.DisplayName != nil {
			updated.DisplayName = *input.DisplayName
		}
		if input.Role != nil {
			updated.Role = *input.Role
		}
		if input.Active != nil {
			active = *input.Active
		}
		if !updated.validate() {
			return User{}, "", ErrInvalid
		}
		accessChanged := target.Active != active || target.Role != updated.Role
		if actor.ID == target.ID && (accessChanged || hash != "") {
			return User{}, "", ErrSelf
		}
		user, err := readUser(tx.QueryRowContext(ctx, `UPDATE auth_users
			SET username=$2, display_name=$3, role=$4, active=$5,
			    pending_approval=NOT $5 AND pending_approval,
			    password_hash=COALESCE(NULLIF($6, ''), password_hash),
			    must_change_password=CASE WHEN $6 <> '' THEN true ELSE must_change_password END
			WHERE id=$1 RETURNING `+userColumns, targetID, updated.Username, updated.DisplayName, updated.Role, active, hash))
		if err != nil {
			return User{}, "", err
		}
		action := "user_updated"
		if accessChanged || hash != "" {
			if _, err := tx.ExecContext(ctx, "DELETE FROM auth_sessions WHERE user_id=$1", targetID); err != nil {
				return User{}, "", err
			}
		}
		if hash != "" || (target.PendingApproval && active) {
			if _, err := tx.ExecContext(ctx, "DELETE FROM auth_login_attempts WHERE username IN ($1, $2)", target.Username, user.Username); err != nil {
				return User{}, "", err
			}
		}
		if target.PendingApproval && active {
			action = "user_registration_approved"
		} else if hash != "" {
			action = "user_password_reset"
		} else if target.Active != active {
			action = "user_disabled"
			if active {
				action = "user_enabled"
			}
		} else if target.Role != updated.Role {
			action = "user_role_changed"
		}
		return user, action, nil
	})
}

func (s *Store) DeleteUser(ctx context.Context, actorID, targetID int64) error {
	if actorID == targetID {
		return ErrSelf
	}
	_, err := s.manage(ctx, actorID, func(tx *sql.Tx, _ User) (User, string, error) {
		user, err := readUser(tx.QueryRowContext(ctx, "DELETE FROM auth_users WHERE id=$1 RETURNING "+userColumns, targetID))
		return user, "user_deleted", err
	})
	return err
}

func (s *Store) manage(ctx context.Context, actorID int64, change func(*sql.Tx, User) (User, string, error)) (User, error) {
	tx, err := s.beginUserWrite(ctx)
	if err != nil {
		return User{}, err
	}
	defer tx.Rollback()
	actor, err := readUser(tx.QueryRowContext(ctx, "SELECT "+userColumns+" FROM auth_users WHERE id=$1 FOR UPDATE", actorID))
	if errors.Is(err, sql.ErrNoRows) || (err == nil && (!actor.Active || actor.Role != Admin || actor.MustChangePassword)) {
		return User{}, ErrForbidden
	}
	if err != nil {
		return User{}, err
	}
	target, action, err := change(tx, actor)
	if err != nil {
		return User{}, writeError(err)
	}
	if err := audit(ctx, tx, action, actor, target); err != nil {
		return User{}, err
	}
	return target, tx.Commit()
}
