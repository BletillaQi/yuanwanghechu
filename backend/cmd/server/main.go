package main

import (
	"context"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"
	"yuanwanghechu/backend/internal/auth"
	"yuanwanghechu/backend/internal/router"
	"yuanwanghechu/backend/internal/store"
)

func main() {
	provisionLocalDev := flag.Bool("provision-local-dev", false, "create the local development account and exit")
	flag.Parse()

	path := os.Getenv("DATA_FILE")
	if path == "" {
		path = filepath.Join("data", "state.json")
	}
	filesDir := os.Getenv("FILE_STORAGE_DIR")
	if filesDir == "" {
		filesDir = filepath.Join(filepath.Dir(path), "uploads")
	}
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		log.Fatal(err)
	}
	secureCookie := host != "localhost" && !net.ParseIP(host).IsLoopback()
	if value := os.Getenv("COOKIE_SECURE"); value != "" {
		secureCookie, err = strconv.ParseBool(value)
		if err != nil {
			log.Fatal("COOKIE_SECURE must be true or false")
		}
	}
	db, err := store.OpenPostgres(os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	accounts, err := auth.Open(ctx, db, os.Getenv("BOOTSTRAP_ADMIN_USERNAME"), os.Getenv("BOOTSTRAP_ADMIN_PASSWORD"))
	// The Python workers inherit this process's environment.
	_ = os.Unsetenv("BOOTSTRAP_ADMIN_PASSWORD")
	_ = os.Unsetenv("DATABASE_URL")
	_ = os.Unsetenv("PGPASSWORD")
	if err != nil {
		cancel()
		log.Fatal(err)
	}
	if *provisionLocalDev {
		err := accounts.ProvisionLocalDeveloper(ctx, os.Getenv("LOCAL_DEV_LOGIN_PASSWORD"))
		cancel()
		if err != nil {
			log.Fatal(err)
		}
		return
	}
	workspace, err := store.OpenWorkspace(ctx, db, filesDir)
	cancel()
	if err != nil {
		log.Fatal(err)
	}
	trustSetupProxy := os.Getenv("ADMIN_SETUP_TRUST_PROXY") == "true"
	handler, err := router.New(path, accounts, workspace, secureCookie, trustSetupProxy)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("API listening on http://%s", addr)
	server := &http.Server{Addr: addr, Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(server.ListenAndServe())
}
