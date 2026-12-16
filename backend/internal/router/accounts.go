package router

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"

	"yuanwanghechu/backend/internal/auth"
)

const sessionCookie = "yuanwanghechu_session"

type accountRoutes struct {
	store           *auth.Store
	secure          bool
	trustSetupProxy bool
}
type accountKey struct{}

func (a accountRoutes) register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/auth/setup", a.setupStatus)
	mux.HandleFunc("POST /api/auth/setup", a.completeSetup)
	mux.HandleFunc("POST /api/auth/login", a.login)
	mux.HandleFunc("POST /api/auth/register", a.registerAccount)
	mux.HandleFunc("POST /api/auth/logout", a.logout)
	mux.HandleFunc("GET /api/auth/session", func(w http.ResponseWriter, r *http.Request) {
		respond(w, http.StatusOK, requestUser(r))
	})
	mux.HandleFunc("POST /api/auth/password", a.changePassword)
	mux.HandleFunc("GET /api/users", a.listUsers)
	mux.HandleFunc("POST /api/users", a.createUser)
	mux.HandleFunc("PATCH /api/users/{id}", a.updateUser)
	mux.HandleFunc("DELETE /api/users/{id}", a.deleteUser)
}

func (a accountRoutes) protect(next *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/health" && (r.Method == http.MethodGet || r.Method == http.MethodHead) {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		readOnly := r.Method == http.MethodGet || r.Method == http.MethodHead
		if !readOnly && !sameOrigin(r) {
			accountError(w, auth.ErrForbidden)
			return
		}
		path := r.URL.Path
		if path == "/api/auth/setup" && (readOnly || r.Method == http.MethodPost) {
			next.ServeHTTP(w, r)
			return
		}
		if r.Method == http.MethodPost && (path == "/api/auth/login" || path == "/api/auth/logout" || path == "/api/auth/register") {
			next.ServeHTTP(w, r)
			return
		}
		user, err := a.store.Current(r.Context(), cookieToken(r))
		if err != nil {
			accountError(w, err)
			return
		}
		if !authorized(user, path) {
			accountError(w, auth.ErrForbidden)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), accountKey{}, user)))
	})
}

func authorized(user auth.User, path string) bool {
	if path == "/api/auth/session" || path == "/api/auth/password" {
		return true
	}
	if user.MustChangePassword {
		return false
	}
	if path == "/api/users" || strings.HasPrefix(path, "/api/users/") {
		return user.Role == auth.Admin
	}
	return user.Role == auth.Admin || user.Role == auth.Researcher
}

func sameOrigin(r *http.Request) bool {
	site := r.Header.Get("Sec-Fetch-Site")
	if site != "" && site != "same-origin" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		// Command-line clients need only send their session cookie.
		return true
	}
	parsed, err := url.Parse(origin)
	return err == nil && (parsed.Scheme == "https" || parsed.Scheme == "http") &&
		strings.EqualFold(parsed.Host, r.Host) && parsed.User == nil && parsed.Path == "" &&
		parsed.RawQuery == "" && parsed.Fragment == ""
}

func requestUser(r *http.Request) auth.User {
	return r.Context().Value(accountKey{}).(auth.User)
}

func cookieToken(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return ""
	}
	return cookie.Value
}

func (a accountRoutes) setCookie(w http.ResponseWriter, r *http.Request, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: token, Path: "/api",
		HttpOnly: true, Secure: a.secure || r.TLS != nil, SameSite: http.SameSiteStrictMode, MaxAge: maxAge})
}

func (a accountRoutes) allowsSetup(r *http.Request) bool {
	host := r.Host
	if name, _, err := net.SplitHostPort(host); err == nil {
		host = name
	}
	if !strings.EqualFold(host, "localhost") && !net.ParseIP(strings.Trim(host, "[]")).IsLoopback() {
		return false
	}
	for _, header := range []string{"Forwarded", "X-Forwarded-For", "X-Forwarded-Host", "X-Real-IP"} {
		if r.Header.Get(header) != "" {
			return false
		}
	}
	if a.trustSetupProxy {
		// Compose keeps the API private and Nginx sets this header only on the loopback setup port.
		return r.Header.Get("X-Platform-Local-Setup") == "1"
	}
	peer, err := netip.ParseAddrPort(r.RemoteAddr)
	return err == nil && peer.Addr().Unmap().IsLoopback()
}

func (a accountRoutes) setupStatus(w http.ResponseWriter, r *http.Request) {
	required, err := a.store.SetupRequired(r.Context())
	if err != nil {
		accountError(w, err)
		return
	}
	respond(w, http.StatusOK, map[string]bool{"required": required, "available": required && a.allowsSetup(r)})
}

func (a accountRoutes) completeSetup(w http.ResponseWriter, r *http.Request) {
	if !a.allowsSetup(r) {
		reject(w, http.StatusForbidden, "请从服务器本机的设置入口创建首个管理员")
		return
	}
	var input auth.RegistrationInput
	if decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	user, token, err := a.store.SetupFirstAdministrator(r.Context(), input)
	if err != nil {
		accountError(w, err)
		return
	}
	a.setCookie(w, r, token, int(auth.SessionLifetime.Seconds()))
	respond(w, http.StatusCreated, user)
}

func (a accountRoutes) login(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Username string
		Password string
	}
	if decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	user, token, err := a.store.Login(r.Context(), input.Username, input.Password, cookieToken(r))
	if err != nil {
		accountError(w, err)
		return
	}
	a.setCookie(w, r, token, int(auth.SessionLifetime.Seconds()))
	respond(w, http.StatusOK, user)
}

func (a accountRoutes) logout(w http.ResponseWriter, r *http.Request) {
	if err := a.store.Logout(r.Context(), cookieToken(r)); err != nil {
		accountError(w, err)
		return
	}
	a.setCookie(w, r, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func (a accountRoutes) registerAccount(w http.ResponseWriter, r *http.Request) {
	var input auth.RegistrationInput
	address, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil || decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	if err := a.store.Register(r.Context(), input, address.Addr()); err != nil {
		if errors.Is(err, auth.ErrThrottled) {
			reject(w, http.StatusTooManyRequests, "注册请求过于频繁，请稍后重试")
			return
		}
		accountError(w, err)
		return
	}
	respond(w, http.StatusCreated, map[string]string{"status": "pending_approval"})
}

func (a accountRoutes) changePassword(w http.ResponseWriter, r *http.Request) {
	var input struct {
		CurrentPassword string
		NewPassword     string
	}
	if decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	user, token, err := a.store.ChangePassword(r.Context(), requestUser(r).ID, cookieToken(r), input.CurrentPassword, input.NewPassword)
	if errors.Is(err, auth.ErrCredentials) {
		reject(w, http.StatusBadRequest, "当前密码错误")
		return
	}
	if err != nil {
		accountError(w, err)
		return
	}
	a.setCookie(w, r, token, int(auth.SessionLifetime.Seconds()))
	respond(w, http.StatusOK, user)
}

func (a accountRoutes) listUsers(w http.ResponseWriter, r *http.Request) {
	users, err := a.store.Users(r.Context())
	if err != nil {
		accountError(w, err)
		return
	}
	respond(w, http.StatusOK, users)
}

func (a accountRoutes) createUser(w http.ResponseWriter, r *http.Request) {
	var input auth.UserInput
	if decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	user, err := a.store.CreateUser(r.Context(), requestUser(r).ID, input)
	if err != nil {
		accountError(w, err)
		return
	}
	respond(w, http.StatusCreated, user)
}

func (a accountRoutes) updateUser(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	var input auth.UserUpdate
	if err != nil || id <= 0 || decode(r, &input) != nil {
		accountError(w, auth.ErrInvalid)
		return
	}
	user, err := a.store.UpdateUser(r.Context(), requestUser(r).ID, id, input)
	if err != nil {
		accountError(w, err)
		return
	}
	respond(w, http.StatusOK, user)
}

func (a accountRoutes) deleteUser(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		accountError(w, auth.ErrInvalid)
		return
	}
	if err := a.store.DeleteUser(r.Context(), requestUser(r).ID, id); err != nil {
		accountError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func accountError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, auth.ErrInvalid):
		reject(w, http.StatusBadRequest, "请检查账号、姓名、角色及密码长度")
	case errors.Is(err, auth.ErrSamePassword):
		reject(w, http.StatusBadRequest, "新密码须与当前密码不同")
	case errors.Is(err, auth.ErrCredentials):
		reject(w, http.StatusUnauthorized, "账号或密码错误，或账号已停用")
	case errors.Is(err, auth.ErrPendingApproval):
		reject(w, http.StatusForbidden, "账号待审核，请在管理员启用后登录")
	case errors.Is(err, auth.ErrSetupRequired):
		reject(w, http.StatusConflict, "请先创建首个管理员")
	case errors.Is(err, auth.ErrSetupComplete):
		reject(w, http.StatusConflict, "管理员初始化已完成，请直接登录")
	case errors.Is(err, auth.ErrUnauthorized):
		reject(w, http.StatusUnauthorized, "请重新登录")
	case errors.Is(err, auth.ErrForbidden):
		reject(w, http.StatusForbidden, "当前账号无权执行此操作")
	case errors.Is(err, auth.ErrSelf):
		reject(w, http.StatusForbidden, "请保留当前管理员的角色和启用状态。修改自己的密码请使用账户菜单。")
	case errors.Is(err, auth.ErrDuplicate):
		reject(w, http.StatusConflict, "账号已存在")
	case errors.Is(err, auth.ErrNotFound):
		reject(w, http.StatusNotFound, "用户不存在")
	case errors.Is(err, auth.ErrThrottled):
		reject(w, http.StatusTooManyRequests, "密码验证请求过于频繁，请稍后重试")
	default:
		log.Printf("account API: %v", err)
		reject(w, http.StatusInternalServerError, "账号服务暂时不可用")
	}
}
