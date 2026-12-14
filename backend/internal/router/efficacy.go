package router

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log"
	"mime"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"yuanwanghechu/backend/internal/model"
	"yuanwanghechu/backend/internal/store"
)

const efficacyFileLimit = 10 << 20
const efficacyStreamLimit = 24 << 20

func (s *Server) registerEfficacyRoutes(mux *http.ServeMux) {
	slots := make(chan struct{}, 2)
	mux.HandleFunc("GET /api/scenes/{id}/efficacy", s.getEfficacy)
	mux.HandleFunc("POST /api/scenes/{id}/efficacy/file", s.receiveEfficacy("file", slots))
	mux.HandleFunc("POST /api/scenes/{id}/efficacy/stream", s.receiveEfficacy("stream", slots))
}

func (s *Server) getEfficacy(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !policyScenes[id] {
		reject(w, 404, "当前场景尚未配置效能指标目录")
		return
	}
	if s.workspace != nil {
		result, owner, err := s.workspace.LatestEfficacy(r.Context(), id)
		if err == nil {
			if !canReadFile(requestUser(r), owner) {
				result.InputFileID = ""
			}
			respond(w, 200, result)
			return
		}
		if !errors.Is(err, sql.ErrNoRows) {
			reject(w, 500, "无法读取效能核算结果")
			return
		}
	}
	s.mu.Lock()
	result, ok := s.data.EfficacyResults[id]
	s.mu.Unlock()
	if !ok {
		respond(w, 200, nil)
		return
	}
	result.InputFileID = ""
	respond(w, 200, result)
}

func efficacyInput(w http.ResponseWriter, r *http.Request, mode string) (io.ReadCloser, string, int64) {
	if mode == "stream" {
		contentType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || contentType != "application/x-ndjson" {
			reject(w, 415, "流式输入须使用 application/x-ndjson")
			return nil, "", 0
		}
		return http.MaxBytesReader(w, r.Body, efficacyStreamLimit), "", efficacyStreamLimit
	}

	r.Body = http.MaxBytesReader(w, r.Body, efficacyFileLimit+(128<<10))
	form, err := r.MultipartReader()
	if err != nil {
		reject(w, 400, "请上传年度效能核算工作簿")
		return nil, "", 0
	}
	part, err := form.NextPart()
	if err != nil {
		var limit *http.MaxBytesError
		if errors.As(err, &limit) {
			reject(w, 413, "工作簿超过 10 MiB")
		} else {
			reject(w, 400, "请通过 file 字段上传年度效能核算工作簿")
		}
		return nil, "", 0
	}
	name := filepath.Base(part.FileName())
	if part.FormName() != "file" || !strings.EqualFold(filepath.Ext(name), ".xlsx") {
		reject(w, 415, "请通过 file 字段上传 .xlsx 工作簿")
		return nil, "", 0
	}
	return part, name, efficacyFileLimit
}

func (s *Server) receiveEfficacy(mode string, slots chan struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !policyScenes[id] {
			reject(w, 404, "当前场景尚未配置效能指标目录")
			return
		}
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
		default:
			reject(w, 503, "效能核算正在处理其他输入，请稍后重试")
			return
		}
		input, filename, limit := efficacyInput(w, r, mode)
		if input == nil {
			return
		}
		defer r.Body.Close()

		suffix := ".ndjson"
		if mode == "file" {
			suffix = ".xlsx"
		}
		file, err := s.workspace.Stage(input, suffix, limit)
		var sizeErr *http.MaxBytesError
		if errors.Is(err, store.ErrFileTooLarge) || errors.As(err, &sizeErr) {
			reject(w, 413, "效能核算输入大小超限")
			return
		}
		var diskErr *os.PathError
		if errors.As(err, &diskErr) {
			log.Printf("stage efficacy input: %v", diskErr)
			reject(w, 500, "无法暂存效能核算输入")
			return
		}
		if err != nil {
			reject(w, 400, "效能核算输入为空或无法读取")
			return
		}
		defer file.Discard()
		if file.Size == 0 {
			reject(w, 400, "效能核算输入为空或无法读取")
			return
		}
		_ = input.Close()

		ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
		defer cancel()
		reply, err := runEfficacy(ctx, mode, id, file.Path)
		if err != nil {
			if ctx.Err() != nil {
				reject(w, 504, "效能核算超时或取消")
			} else {
				log.Printf("efficacy calculator: %v", err)
				reject(w, 503, "无法运行效能核算，请检查 Python 环境和依赖")
			}
			return
		}
		if reply.Status != 200 {
			respond(w, reply.Status, reply.Data)
			return
		}
		var record model.EfficacyResult
		if err = json.Unmarshal(reply.Data, &record); err != nil || len(record.Result) == 0 ||
			len(record.Catalog) == 0 || record.ScoringVersion == "" {
			reject(w, 502, "效能核算结果格式无效")
			return
		}
		record.SceneID = id
		record.CreatedAt = time.Now().UTC().Format(time.RFC3339Nano)
		record.InputType = mode
		record.FileName = filename
		if filename == "" {
			filename = "annual-input.ndjson"
		}
		if err := s.workspace.SaveEfficacy(r.Context(), file, filename, requestUser(r).ID, &record); err != nil {
			log.Printf("archive efficacy input: %v", err)
			reject(w, 500, "无法归档效能核算输入与结果")
			return
		}
		respond(w, 201, record)
	}
}

func runEfficacy(ctx context.Context, mode, sceneID, path string) (pythonReply, error) {
	dir, python, err := simulationRuntime("TOPIC1")
	if err != nil {
		return pythonReply{}, err
	}
	cmd := exec.CommandContext(ctx, python, "-B", "-X", "utf8", "-m", "topic1_efficacy", mode, sceneID, path)
	cmd.Dir, cmd.Stderr = dir, os.Stderr
	output, err := cmd.Output()
	if err != nil {
		return pythonReply{}, err
	}
	var reply pythonReply
	if err = json.Unmarshal(output, &reply); err != nil {
		return pythonReply{}, err
	}
	if len(reply.Data) == 0 || (reply.Status != 200 && reply.Status != 422) {
		return pythonReply{}, errors.New("invalid efficacy response")
	}
	return reply, nil
}
