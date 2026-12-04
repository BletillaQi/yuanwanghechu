package router

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type responseInterval struct {
	BaselineNetKw, ActualNetKw, LoadReductionKw, IncrementalDischargeKw, RecoveryChargeKw, ReboundKw, EndEnergyKwh float64
}
type responsePolicy struct {
	Share, QualifiedMeanKw, DeliveredKwh, GrossCompensationYuan, AggregatorNetYuan, LoadCostYuan, StorageCostYuan float64
	LoadNetYuan, StorageNetYuan, PenaltyYuan, GridNetExpenseYuan                                                  float64
	DistributionConflict                                                                                          bool
	Intervals                                                                                                     []responseInterval
}

func postEvent(t *testing.T, handler http.Handler, name, csv string) string {
	t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", name)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write([]byte(csv)); err != nil {
		t.Fatal(err)
	}
	if err := form.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", "/api/uploads", &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	var upload Upload
	if w.Code != 201 || json.Unmarshal(w.Body.Bytes(), &upload) != nil || upload.ID == "" {
		t.Fatal(w.Code, w.Body.String())
	}
	return upload.ID
}

func callResponse(handler http.Handler, id, unit, rates string) *httptest.ResponseRecorder {
	body := fmt.Sprintf(`{"uploadId":%q,"unit":%q,"rates":%s}`, id, unit, rates)
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("POST", "/api/algorithms/load-response", strings.NewReader(body)))
	return w
}

func TestEventRequestValidation(t *testing.T) {
	handler, err := New(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	id := postEvent(t, handler, "sample.bpa", "")
	for _, tc := range []struct {
		id, unit, rates string
		code            int
	}{
		{id, "kwh", "[1]", 400}, {"unknown", "kwh", "[1]", 404}, {id, "kw", "[1]", 400},
		{id, "kwh", "[]", 400}, {id, "kwh", "[null]", 400}, {id, "kwh", "[-1]", 400},
	} {
		if w := callResponse(handler, tc.id, tc.unit, tc.rates); w.Code != tc.code {
			t.Fatal(w.Code, w.Body.String())
		}
	}
}

func TestEventSolverEndToEnd(t *testing.T) {
	root := filepath.Join("..", "..", "..")
	path := os.Getenv("TOPIC2_SOLVER")
	if path == "" {
		path = filepath.Join("..", "..", responseExecutable())
		if _, err := os.Stat(path); os.IsNotExist(err) {
			t.Skip("build simulation/topic2-response or set TOPIC2_SOLVER")
		}
	}
	absolute, err := filepath.Abs(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("TOPIC2_SOLVER", absolute)
	handler, err := New(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	csv, err := os.ReadFile(filepath.Join(root, "frontend", "public", "examples", "vpp-response.csv"))
	if err != nil {
		t.Fatal(err)
	}
	run := func(id, unit, rates string) []responsePolicy {
		t.Helper()
		w := callResponse(handler, id, unit, rates)
		var result struct{ Policies []responsePolicy }
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &result) != nil || len(result.Policies) == 0 {
			t.Fatal(w.Code, w.Body.String())
		}
		return result.Policies
	}
	check := func(name string, got, want float64) {
		t.Helper()
		if math.Abs(got-want) > 1e-7 {
			t.Fatalf("%s got %g, want %g", name, got, want)
		}
	}
	id := postEvent(t, handler, "example.csv", string(csv))
	power := run(id, "kw-event", "[3,4.5,0]")
	energy := run(id, "kwh", "[1.5,2.25]")
	if len(power) != 3 || len(energy) != 2 {
		t.Fatal("policy count")
	}
	for i, want := range []struct{ share, kw, gross, aggregator float64 }{{.7, 34, 102, 30.6}, {.6, 52, 234, 93.6}} {
		p := power[i]
		check("share", p.Share, want.share)
		check("mean", p.QualifiedMeanKw, want.kw)
		check("delivery", p.DeliveredKwh, 2*want.kw)
		check("compensation", p.GrossCompensationYuan, want.gross)
		check("aggregator", p.AggregatorNetYuan, want.aggregator)
		check("units", energy[i].GrossCompensationYuan, want.gross)
		check("settlement", p.GridNetExpenseYuan, p.AggregatorNetYuan+p.LoadNetYuan+p.StorageNetYuan+p.LoadCostYuan+p.StorageCostYuan)
		if len(p.Intervals) != 9 || !p.DistributionConflict {
			t.Fatal("missing intervals or conflict")
		}
		check("final energy", p.Intervals[8].EndEnergyKwh, 60)
	}
	check("zero price", power[2].DeliveredKwh, 0)
	check("tie, smaller share", power[2].Share, .5)
	// Match the earlier two-hour constant-power example when its optimal offers are in the contract.
	legacy := strings.NewReplacer(
		"100,60,10,30,18", "100,50,10,30,30",
		"shares,0.5,0.6,0.7,0.8", "shares,0.5333333333333333,0.7083333333333333",
	).Replace(string(csv))
	matched := run(postEvent(t, handler, "constant-power.csv", legacy), "kw-event", "[3,4.5]")
	check("earlier low-rate result", matched[0].QualifiedMeanKw, 35)
	check("earlier high-rate result", matched[1].QualifiedMeanKw, 46)
	withPenalty := strings.Replace(string(csv), "30,0.5,40,0", "30,0.5,40,100", 1)
	penalized := run(postEvent(t, handler, "penalty.csv", withPenalty), "kw-event", "[3,0]")
	check("penalty changes strategy", penalized[0].Share, .8)
	check("committed shortfall", penalized[1].PenaltyYuan, 4000)
	check("net of penalty", penalized[1].AggregatorNetYuan, -4000)

	// Shared recovery budgets bind, with unequal costs and a non-idle baseline battery.
	constrained := "vpp-response-v1\ncontract,60,0.5,9,2\nbattery,40,16,5,5,9,0.8,0.5\nshares,1\n" +
		"phase,baselineNetKw,baselineBatteryKw,loadLimitKw,reboundLimitKw,loadA,loadB,storageA,storageB\n" +
		"event,20,1,10,0,0,1,0,1\nevent,18,1,10,0,1,1,0,1\nrecovery,12,-1,0,1,0,1,0,1\n"
	p := run(postEvent(t, handler, "limited.csv", constrained), "kwh", "[10]")[0]
	check("low-cost shift", p.Intervals[0].LoadReductionKw, 1.5)
	check("higher-cost shift", p.Intervals[1].LoadReductionKw, .5)
	check("discharge budget", p.Intervals[0].IncrementalDischargeKw, .8)
	check("qualified energy", p.DeliveredKwh, 3.6)
	check("rebound", p.Intervals[2].ReboundKw, 1)
	check("recharge", p.Intervals[2].RecoveryChargeKw, 4)
	check("recovery meter", p.Intervals[2].ActualNetKw, 17)
	check("baseline restored", p.Intervals[2].EndEnergyKwh, 12.8)
	reserve := strings.Replace(constrained, "40,16,5", "40,16,11", 1)
	p = run(postEvent(t, handler, "reserve.csv", reserve), "kwh", "[10]")[0]
	check("reserve binds", p.Intervals[1].EndEnergyKwh, 11)
	noRecovery := strings.Split(constrained, "recovery,12")[0]
	p = run(postEvent(t, handler, "event-only.csv", noRecovery), "kwh", "[10]")[0]
	check("no recovery headroom", p.DeliveredKwh, 0)
	invalid := strings.Replace(constrained, "40,16,5", "40,16,15", 1)
	w := callResponse(handler, postEvent(t, handler, "invalid.csv", invalid), "kwh", "[10]")
	if w.Code != 422 || !strings.Contains(w.Body.String(), "line 6") {
		t.Fatal(w.Code, w.Body.String())
	}
}
