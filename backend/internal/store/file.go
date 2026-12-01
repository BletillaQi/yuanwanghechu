package store

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"yuanwanghechu/backend/internal/model"
)

func Load(path string) (model.Data, error) {
	data := model.NewData()
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return data, nil
	}
	if err != nil {
		return model.Data{}, err
	}
	if err = json.Unmarshal(raw, &data); err != nil {
		return model.Data{}, err
	}
	data.Initialize()
	return data, nil
}

func Save(path string, data model.Data) error {
	raw, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	temporary := path + ".tmp"
	if err = os.WriteFile(temporary, raw, 0600); err != nil {
		return err
	}
	return os.Rename(temporary, path)
}
