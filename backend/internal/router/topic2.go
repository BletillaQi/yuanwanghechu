package router

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

// One process per router. Serial access keeps request/reply pairs together and
// bounds inference memory. EOF on the parent's stdin pipe ends the Python worker.
type topic2Worker struct {
	slot   chan struct{}
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
}

type pythonReply struct {
	Status int             `json:"status"`
	Data   json.RawMessage `json:"data"`
}

func simulationRuntime(prefix string) (string, string, error) {
	dir := os.Getenv(prefix + "_DIR")
	if dir == "" && prefix != "TOPIC2" {
		dir = os.Getenv("TOPIC2_DIR")
	}
	if dir == "" {
		dir = filepath.Join("..", "simulation")
	}
	dir, err := filepath.Abs(dir)
	if err != nil {
		return "", "", err
	}
	python := os.Getenv(prefix + "_PYTHON")
	if python == "" && prefix != "TOPIC2" {
		python = os.Getenv("TOPIC2_PYTHON")
	}
	if python == "" {
		python = filepath.Join(dir, ".venv", "bin", "python")
		if runtime.GOOS == "windows" {
			python = filepath.Join(dir, ".venv", "Scripts", "python.exe")
		}
		if _, err := os.Stat(python); os.IsNotExist(err) {
			python = "python3"
			if runtime.GOOS == "windows" {
				python = "python"
			}
		}
	}
	return dir, python, nil
}

func (w *topic2Worker) start() error {
	dir, python, err := simulationRuntime("TOPIC2")
	if err != nil {
		return err
	}
	cmd := exec.Command(python, "-B", "-u", "-X", "utf8", "-m", "topic2_game", "--worker")
	cmd.Dir, cmd.Stderr = dir, os.Stderr
	input, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	output, err := cmd.StdoutPipe()
	if err != nil {
		input.Close()
		return err
	}
	if err := cmd.Start(); err != nil {
		input.Close()
		output.Close()
		return err
	}
	w.cmd, w.stdin, w.stdout = cmd, input, bufio.NewReader(output)
	return nil
}

func (w *topic2Worker) stop() {
	if w.cmd == nil {
		return
	}
	w.stdin.Close()
	_ = w.cmd.Process.Kill()
	_ = w.cmd.Wait()
	w.cmd, w.stdin, w.stdout = nil, nil, nil
}

func (w *topic2Worker) evaluate(ctx context.Context, body []byte) (pythonReply, error) {
	select {
	case w.slot <- struct{}{}:
	case <-ctx.Done():
		return pythonReply{}, ctx.Err()
	}
	defer func() { <-w.slot }()
	if w.cmd == nil {
		if err := w.start(); err != nil {
			return pythonReply{}, err
		}
	}
	input, output := w.stdin, w.stdout
	type result struct {
		reply pythonReply
		err   error
	}
	done := make(chan result, 1)
	go func() {
		var reply pythonReply
		_, err := input.Write(append(body, '\n'))
		if err == nil {
			var line []byte
			line, err = output.ReadBytes('\n')
			if err == nil {
				err = json.Unmarshal(line, &reply)
			}
			if err == nil && (len(reply.Data) == 0 || (reply.Status != 200 && reply.Status != 400 && reply.Status != 422 && reply.Status != 500)) {
				err = errors.New("invalid topic2 worker response")
			}
		}
		done <- result{reply, err}
	}()
	select {
	case <-ctx.Done():
		w.stop()
		<-done
		return pythonReply{}, ctx.Err()
	case got := <-done:
		if got.err != nil {
			w.stop()
		}
		return got.reply, got.err
	}
}

func (w *topic2Worker) serveHTTP(writer http.ResponseWriter, r *http.Request) {
	input, err := io.ReadAll(http.MaxBytesReader(writer, r.Body, 256<<10))
	if err != nil {
		var limit *http.MaxBytesError
		if errors.As(err, &limit) {
			reject(writer, 413, "场景数据超过 256 KiB")
			return
		}
		reject(writer, 400, "无法读取场景数据")
		return
	}
	if !json.Valid(input) {
		reject(writer, 400, "请求需要有效 JSON")
		return
	}
	// Marshal a RawMessage to compact pretty-printed input onto one protocol line.
	body, err := json.Marshal(json.RawMessage(input))
	if err != nil {
		reject(writer, 400, "请求需要有效 JSON")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
	defer cancel()
	reply, err := w.evaluate(ctx, body)
	if err != nil {
		if ctx.Err() != nil {
			reject(writer, 504, "日内市场推演超时或取消")
			return
		}
		log.Printf("topic2 worker: %v", err)
		reject(writer, 503, "无法运行日内市场模型，请检查 Python 环境、依赖和模型目录")
		return
	}
	respond(writer, reply.Status, reply.Data)
}
