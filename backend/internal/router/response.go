package router

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

type eventRequest struct {
	UploadID string     `json:"uploadId"`
	Unit     string     `json:"unit"`
	Rates    []*float64 `json:"rates"`
}

func responseExecutable() string {
	if path := os.Getenv("TOPIC2_SOLVER"); path != "" {
		return path
	}
	name := "topic2-response"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join("..", "simulation", "build", name)
}

func (s *Server) runLoadResponse(w http.ResponseWriter, r *http.Request) {
	var req eventRequest
	if err := decode(r, &req); err != nil || !validID(req.UploadID) ||
		(req.Unit != "kw-event" && req.Unit != "kwh") || len(req.Rates) < 1 || len(req.Rates) > 4 {
		reject(w, 400, "需要 uploadId、结算单位 kw-event 或 kwh，以及 1 至 4 个补偿单价")
		return
	}
	args := []string{"-", req.Unit}
	for _, rate := range req.Rates {
		if rate == nil || *rate < 0 || *rate > 1e6 {
			reject(w, 400, "补偿单价须为 0 至 1000000 之间的数值")
			return
		}
		args = append(args, strconv.FormatFloat(*rate, 'g', -1, 64))
	}
	s.mu.Lock()
	item, ok := s.data.Uploads[req.UploadID]
	s.mu.Unlock()
	if !ok {
		reject(w, 404, "找不到事件文件")
		return
	}
	if !strings.EqualFold(filepath.Ext(item.Name), ".csv") {
		reject(w, 400, "需求响应事件须上传为 CSV")
		return
	}
	file, err := os.Open(filepath.Join(filepath.Dir(s.path), "uploads", item.ID))
	if err != nil {
		reject(w, 500, "无法读取已上传的事件文件")
		return
	}
	defer file.Close()
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, responseExecutable(), args...)
	cmd.Stdin = file
	result, err := cmd.Output()
	if err != nil {
		var exitErr *exec.ExitError
		switch {
		case ctx.Err() != nil:
			reject(w, 504, "事件求解已超时或取消")
		case errors.As(err, &exitErr) && exitErr.ExitCode() == 2:
			reject(w, 422, "事件数据校验失败："+strings.TrimSpace(string(exitErr.Stderr)))
		case errors.As(err, &exitErr):
			reject(w, 500, "事件求解器运行失败")
		default:
			reject(w, 503, "无法启动课题二求解器，请检查 TOPIC2_SOLVER 或 simulation/build")
		}
		return
	}
	if !json.Valid(result) {
		reject(w, 500, "事件求解器返回的数据格式异常")
		return
	}
	respond(w, 200, json.RawMessage(result))
}
