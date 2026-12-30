// Package flow runs a project's flows (flows/<name>.yaml): commands in its repos, each after the steps it
// needs, at the same time where they can. Every run is kept in the database.
package flow

import (
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk/proc"
)

// States of a run and of a step.
const (
	StateWaiting = "waiting"
	StateRunning = "running"
	StateOK      = "ok"
	StateFailed  = "failed"
	// StateSkipped is a step that wasn't run; its reason says why.
	StateSkipped = "skipped"
	// StateCancelled is one that someone stopped.
	StateCancelled = "cancelled"
	// StateInterrupted is one that ended because devdeck did.
	StateInterrupted = "interrupted"
)

// Repo is a repo of the project a flow runs in.
type Repo struct {
	ID  string
	Dir string
}

// Run is one run of a flow.
type Run struct {
	ID         string     `json:"id"`
	Workspace  string     `json:"workspace"`
	Flow       string     `json:"flow"`
	State      string     `json:"state"`
	StartedAt  time.Time  `json:"started_at"`
	FinishedAt *time.Time `json:"finished_at,omitempty"`
	Steps      []StepRun  `json:"steps"`
}

// StepRun is one step in one repo. Its output is read apart (Runner.Output), since it can be long.
type StepRun struct {
	// Seq is the step's number in the run, from 0.
	Seq     int    `json:"seq"`
	Repo    string `json:"repo"`
	Step    string `json:"step"`
	Command string `json:"command"`
	// OnFailure is a step from the flow's on_failure list.
	OnFailure bool   `json:"on_failure,omitempty"`
	State     string `json:"state"`
	// Reason says why it was skipped or failed.
	Reason     string     `json:"reason,omitempty"`
	ExitCode   *int       `json:"exit_code,omitempty"`
	StartedAt  *time.Time `json:"started_at,omitempty"`
	FinishedAt *time.Time `json:"finished_at,omitempty"`
}

// Ready says why a flow that is written correctly can't run yet, or nil. Leaving such a step out, or
// running it without the approval it asks for, would be worse than not running the flow.
func Ready(f workspace.FlowFile) error {
	for _, st := range allSteps(f) {
		var what string
		switch {
		case st.Uses != "":
			what = "uses the plugin action " + st.Uses
		case st.Approval:
			what = "asks for approval"
		case st.Gate != "":
			what = "has a gate"
		case st.Retries > 0:
			what = "asks for retries"
		default:
			continue
		}
		return refuse("step %q %s, which devdeck can't do yet", st.ID, what)
	}
	return nil
}

// Writes are the ids of the steps that may change something.
func Writes(f workspace.FlowFile) []string {
	out := []string{}
	for _, st := range allSteps(f) {
		if st.Writes() {
			out = append(out, st.ID)
		}
	}
	return out
}

func allSteps(f workspace.FlowFile) []workspace.Step { return slices.Concat(f.Steps, f.OnFailure) }

// job is a step in the repo it runs in.
type job struct {
	row     StepRun
	step    workspace.Step
	dir     string
	args    []string
	timeout time.Duration
}

// lane is one pass through the flow: the only one, or one for each repo.
type lane struct{ steps, onFailure []job }

// ErrRefused is in the chain of every error that says why a flow can't run.
var ErrRefused = errors.New("the flow can't run")

type refusal struct{ error }

func (refusal) Is(target error) bool { return target == ErrRefused }

func refuse(format string, args ...any) error { return refusal{fmt.Errorf(format, args...)} }

var errNoRepo = refuse("this project has no repo for the flow to run in")

// plan lays out every step in every repo it will run in.
func plan(f workspace.FlowFile, repos []Repo) ([]lane, error) {
	if err := Ready(f); err != nil {
		return nil, err
	}
	passes := []*Repo{nil} // nil: each step names its own repo
	if f.ForEach == "repo" {
		passes = nil
		for i := range repos {
			passes = append(passes, &repos[i])
		}
	}
	if len(passes) == 0 {
		return nil, errNoRepo
	}
	var lanes []lane
	seq := 0
	for _, pass := range passes {
		jobs := func(steps []workspace.Step, onFailure bool) ([]job, error) {
			var out []job
			for _, st := range steps {
				repo := pass
				if repo == nil {
					i := slices.IndexFunc(repos, func(r Repo) bool { return r.ID == st.Repo })
					if i < 0 {
						return nil, refuse("step %q runs in the repo %q, which isn't in this project", st.ID, st.Repo)
					}
					repo = &repos[i]
				}
				args, err := proc.SplitCommand(st.Run)
				if err != nil {
					return nil, refuse("step %q: %w", st.ID, err)
				}
				timeout := defaultTimeout
				if d, err := time.ParseDuration(st.Timeout); err == nil && d > 0 {
					timeout = d
				}
				out = append(out, job{step: st, dir: repo.Dir, args: args, timeout: timeout,
					row: StepRun{Seq: seq, Repo: repo.ID, Step: st.ID, Command: st.Run, OnFailure: onFailure, State: StateWaiting}})
				seq++
			}
			return out, nil
		}
		var l lane
		var err error
		if l.steps, err = jobs(f.Steps, false); err != nil {
			return nil, err
		}
		if l.onFailure, err = jobs(f.OnFailure, true); err != nil {
			return nil, err
		}
		lanes = append(lanes, l)
	}
	return lanes, nil
}
