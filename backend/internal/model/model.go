package model

import "encoding/json"

type Policy struct {
	Values   map[string]any `json:"values"`
	Template string         `json:"template"`
}
type Payoff struct {
	Outside float64 `json:"outside"`
	Inside  float64 `json:"inside"`
	Synergy float64 `json:"synergy"`
}
type Equilibrium struct {
	Strategies []bool    `json:"strategies"`
	Payoffs    []float64 `json:"payoffs"`
}
type Trajectory struct {
	Rounds [][]bool `json:"rounds"`
	Status string   `json:"status"`
}
type GameRequest struct {
	Actors []string `json:"actors"`
	Before []Payoff `json:"before"`
	After  []Payoff `json:"after"`
}
type GameResult struct {
	Before     []Equilibrium `json:"before"`
	After      []Equilibrium `json:"after"`
	Trajectory Trajectory    `json:"trajectory"`
}
type Trace struct {
	Game   GameRequest `json:"game"`
	Result GameResult  `json:"result"`
	Policy Policy      `json:"policy"`
}
type CustomScene struct {
	ID          string     `json:"id"`
	ShortName   string     `json:"shortName"`
	Name        string     `json:"name"`
	Location    string     `json:"location"`
	Description string     `json:"description"`
	FileName    string     `json:"fileName"`
	Columns     []string   `json:"columns"`
	RowCount    int        `json:"rowCount"`
	Rows        [][]string `json:"rows"`
	Preview     [][]string `json:"preview"`
}
type Task struct {
	ID            string          `json:"id"`
	SceneID       string          `json:"sceneId"`
	Name          string          `json:"name"`
	Status        string          `json:"status"`
	Phase         string          `json:"phase"`
	Progress      int             `json:"progress"`
	Updated       string          `json:"updated"`
	Configuration json.RawMessage `json:"configuration"`
}
type Upload struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Size int64  `json:"size"`
}
type MarketRunInfo struct {
	SceneID      string          `json:"sceneId"`
	ID           string          `json:"id"`
	CreatedAt    string          `json:"createdAt"`
	Scheme       json.RawMessage `json:"scheme"`
	SceneName    string          `json:"sceneName"`
	SceneHash    string          `json:"sceneHash"`
	RuleVersion  string          `json:"ruleVersion"`
	ModelVersion string          `json:"modelVersion"`
	Before       json.RawMessage `json:"before"`
	After        json.RawMessage `json:"after"`
}
type MarketRun struct {
	MarketRunInfo
	Detail  json.RawMessage `json:"detail"`
	OwnerID int64           `json:"ownerId,omitempty"`
}
type EfficacyResult struct {
	SceneID        string            `json:"sceneId"`
	CreatedAt      string            `json:"createdAt"`
	InputType      string            `json:"inputType"`
	FileName       string            `json:"fileName,omitempty"`
	InputHash      string            `json:"inputHash"`
	InputFileID    string            `json:"inputFileId,omitempty"`
	ScoringVersion string            `json:"scoringVersion"`
	Source         map[string]string `json:"source"`
	Catalog        json.RawMessage   `json:"catalog"`
	Result         json.RawMessage   `json:"result"`
}

type Data struct {
	EfficacyResults map[string]EfficacyResult             `json:"efficacyResults,omitempty"`
	MarketRuns      []MarketRun                           `json:"marketRuns,omitempty"`
	Policies        map[string]Policy                     `json:"policies"`
	Traces          map[string]Trace                      `json:"traces"`
	Documents       map[string]map[string]json.RawMessage `json:"documents"`
	Scenes          map[string]CustomScene                `json:"scenes"`
	StatusOverrides map[string]string                     `json:"statusOverrides"`
	Tasks           []Task                                `json:"tasks"`
	SetupDraft      json.RawMessage                       `json:"setupDraft,omitempty"`
	Uploads         map[string]Upload                     `json:"uploads"`
}

func NewData() Data {
	return Data{
		EfficacyResults: map[string]EfficacyResult{}, Policies: map[string]Policy{}, Traces: map[string]Trace{}, Documents: map[string]map[string]json.RawMessage{},
		Scenes: map[string]CustomScene{}, StatusOverrides: map[string]string{}, Tasks: []Task{}, Uploads: map[string]Upload{},
	}
}
func (d *Data) Initialize() {
	if d.EfficacyResults == nil {
		d.EfficacyResults = map[string]EfficacyResult{}
	}
	if d.Policies == nil {
		d.Policies = map[string]Policy{}
	}
	if d.Traces == nil {
		d.Traces = map[string]Trace{}
	}
	if d.Documents == nil {
		d.Documents = map[string]map[string]json.RawMessage{}
	}
	if d.Scenes == nil {
		d.Scenes = map[string]CustomScene{}
	}
	if d.StatusOverrides == nil {
		d.StatusOverrides = map[string]string{}
	}
	if d.Tasks == nil {
		d.Tasks = []Task{}
	}
	if d.Uploads == nil {
		d.Uploads = map[string]Upload{}
	}
}
