package store

import (
	"path/filepath"
	"testing"
	"yuanwanghechu/backend/internal/model"
)

func TestLoadSave(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	fresh, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	fresh.Policies["island"] = model.Policy{Template: "自定义模板", Values: map[string]any{"storageRatio": 15}}
	if err = Save(path, fresh); err != nil {
		t.Fatal(err)
	}
	restored, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if restored.Policies["island"].Template != "自定义模板" {
		t.Fatal("policy was not persisted")
	}
}
