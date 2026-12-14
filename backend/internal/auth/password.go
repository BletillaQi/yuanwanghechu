package auth

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
)

const passwordVersion = "argon2id-v1"

func validPassword(password string) bool {
	return len(password) <= 256 && utf8.RuneCountInString(password) >= 15
}

func derivePassword(password string, salt []byte) []byte {
	return argon2.IDKey([]byte(password), salt, 2, 19*1024, 1, 32)
}

func (s *Store) takePasswordSlot(ctx context.Context) error {
	select {
	case s.passwordSlots <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	default:
		return ErrThrottled
	}
}

func (s *Store) hashPassword(ctx context.Context, password string) (string, error) {
	if err := s.takePasswordSlot(ctx); err != nil {
		return "", err
	}
	defer func() { <-s.passwordSlots }()

	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	b64 := base64.RawStdEncoding
	return passwordVersion + "$" + b64.EncodeToString(salt) + "$" + b64.EncodeToString(derivePassword(password, salt)), nil
}

func (s *Store) verifyPassword(ctx context.Context, password, encoded string) (bool, error) {
	if err := s.takePasswordSlot(ctx); err != nil {
		return false, err
	}
	defer func() { <-s.passwordSlots }()

	// Use the same KDF for unknown users to reduce timing differences.
	salt, expected := make([]byte, 16), make([]byte, 32)
	parts := strings.Split(encoded, "$")
	valid := false
	if len(parts) == 3 && parts[0] == passwordVersion {
		b64 := base64.RawStdEncoding
		storedSalt, saltErr := b64.DecodeString(parts[1])
		storedKey, keyErr := b64.DecodeString(parts[2])
		if saltErr == nil && keyErr == nil && len(storedSalt) == len(salt) && len(storedKey) == len(expected) {
			salt, expected, valid = storedSalt, storedKey, true
		}
	}
	matches := subtle.ConstantTimeCompare(derivePassword(password, salt), expected) == 1
	return matches && valid, nil
}
