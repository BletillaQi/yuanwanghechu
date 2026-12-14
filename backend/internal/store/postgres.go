package store

import (
	"database/sql"
	"errors"

	"github.com/lib/pq"
)

func OpenPostgres(databaseURL string) (*sql.DB, error) {
	if databaseURL == "" {
		return nil, errors.New("DATABASE_URL is required")
	}
	connector, err := pq.NewConnector(databaseURL)
	if err != nil {
		return nil, errors.New("invalid PostgreSQL connection settings in DATABASE_URL")
	}
	db := sql.OpenDB(connector)
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	return db, nil
}
