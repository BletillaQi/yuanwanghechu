package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"yuanwanghechu/backend/internal/router"
)

func main() {
	path := os.Getenv("DATA_FILE")
	if path == "" {
		path = filepath.Join("data", "state.json")
	}
	handler, err := router.New(path)
	if err != nil {
		log.Fatal(err)
	}
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	log.Printf("API listening on http://%s", addr)
	log.Fatal(http.ListenAndServe(addr, handler))
}
