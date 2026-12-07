# Go API

Requires Go 1.23 or newer. From `backend/`, run `go run ./cmd/server`. The API listens on
`127.0.0.1:8080`; Vite proxies `/api` to it. Override the address with `ADDR`
and the state file with `DATA_FILE`. By default, policy settings and the most
recent game run per scene are stored in `backend/data/state.json`.

Package layout:

- `cmd/server`: process entry point and configuration.
- `internal/router`: HTTP routes, request validation and response handling.
- `internal/model`: request, result and persisted data structures.
- `internal/store`: JSON file load/save.
- `internal/game`: pure-strategy solver and best-response trajectory.
- `internal/middleware`: request logging and panic recovery.

Tests live next to the code they cover (`*_test.go`), following Go conventions.

Endpoints:

- `GET /api/health`
- `GET|PUT /api/scenes/{id}/policy`
- `POST /api/scenes/{id}/game`
- `GET /api/scenes/{id}/trace`
- `GET|POST /api/scenes` for custom CSV-backed scenes
- `GET|PUT /api/scenes/{id}/status` for manual status overrides
- `GET|PUT /api/scenes/{id}/documents/{kind}` for optimization, stakeholder,
  incentive, load-response, game-input, policy-tool and runtime-data documents
- `GET|PUT /api/setup-draft`
- `GET|POST /api/tasks` (new tasks remain queued)
- `POST /api/uploads` (`multipart/form-data`, field `file`, up to 5 MB,
  `.csv`, `.bpa` or `.cime`); `GET /api/uploads/{id}` retrieves the file
- `GET /api/models`, `GET /api/reports`
- `GET|POST /api/scenes/{sceneId}/policy-runs` lists or evaluates policies for the six built-in scenes, with paired baseline and candidate results. `GET /api/scenes/{sceneId}/policy-runs/{runId}` returns frozen inputs and model-specific settlements. Inputs and history are isolated by scene. The workspace now submits model=asset-policy with the five policy categories in values and asset-policy-v1 raw scene data. The Python adapter generates operational outcomes and payoffs before solving the constrained game. Explicit payoff-table and paper VPP requests without this model selector remain compatible. Their `market-context` input is required; unavailable data returns 422. Legacy records without sceneId remain VPP records.
- `POST /api/algorithms/topic2-game` evaluates one scene and one policy using
  the paper's RA-HMASAC actors and constrained market clearing. The backend
  starts a local Python worker on demand and reuses it across requests. See the
  [model guide](../simulation/README.md) for setup, inputs, outputs and validation.
- Annual efficacy file upload, NDJSON ingest and result lookup are documented in
  [the Topic 1 guide](../simulation/TOPIC1.md).
- Other registered `POST /api/algorithms/{kind}` routes return `501 not_implemented` until the
  corresponding optimization, simulation, evaluation or report engine is wired

The separate manual-payoff game request contains `actors` plus `before` and `after` arrays of
`{outside, inside, synergy}`. It returns pure-strategy equilibria and the
post-policy sequential best-response trajectory. Policy parameters are stored
as provided; they are **not** automatically mapped to game payoffs. There is
no production authentication or simulation scheduler yet. Annual efficacy scoring uses submitted annual data.
The default localhost bind is intended for local development only. Custom
scenes, manual status, drafts and queued task records are persisted; no worker
advances tasks automatically. The frontend's preset metrics and report
templates are still static examples, not service-generated results. User
management remains frontend-only as requested; no authentication is enforced.
