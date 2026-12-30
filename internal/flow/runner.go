package flow

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"github.com/rs/zerolog/log"

	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk/proc"
)

const (
	defaultTimeout = 10 * time.Minute
	// atOnce is how many steps run at a time, over all runs. Tests and builds use the whole computer, and
	// the project is often running on it too.
	atOnce = 2
)

// ErrRunning means the flow has a run that hasn't finished.
var ErrRunning = errors.New("this flow is already running")

// Why a run was stopped, as the steps that were left say it.
var (
	errCancelled = errors.New("the run was cancelled")
	errClosed    = errors.New("devdeck was closed")
)

// Runner runs flows and keeps their history.
type Runner struct {
	History
	exec  func(context.Context, proc.Cmd) (proc.Result, error)
	slots chan struct{}
	wg    sync.WaitGroup

	mu      sync.Mutex
	closed  bool
	active  map[string]*active // by run id
	outputs map[stepKey]*output
}

type active struct {
	workspace, flow string
	cancel          context.CancelCauseFunc
}

type stepKey struct {
	run string
	seq int
}

// New makes a runner that keeps its runs in db.
func New(db *sql.DB) *Runner {
	return &Runner{History: History{DB: db}, exec: proc.Run, slots: make(chan struct{}, atOnce), active: map[string]*active{}, outputs: map[stepKey]*output{}}
}

// Start begins a run of f and returns it at once; Get follows it. f has no errors (workspace.LoadDir
// checked it). A flow runs once at a time in a project.
func (r *Runner) Start(ws string, f workspace.FlowFile, repos []Repo) (Run, error) {
	lanes, err := plan(f, repos)
	if err != nil {
		return Run{}, err
	}
	run := Run{ID: newID(), Workspace: ws, Flow: f.Name, State: StateRunning, StartedAt: time.Now().UTC()}
	for _, l := range lanes {
		for _, j := range append(l.steps[:len(l.steps):len(l.steps)], l.onFailure...) {
			run.Steps = append(run.Steps, j.row)
		}
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return Run{}, errClosed
	}
	for _, a := range r.active {
		if a.workspace == ws && a.flow == f.Name {
			return Run{}, ErrRunning
		}
	}
	if err := r.create(run); err != nil {
		return Run{}, fmt.Errorf("save the run: %w", err)
	}
	ctx, cancel := context.WithCancelCause(context.Background())
	r.active[run.ID] = &active{workspace: ws, flow: f.Name, cancel: cancel}
	r.wg.Add(1)
	go r.execute(ctx, run, lanes)
	return run, nil
}

// Cancel stops a run: its commands are killed and its other steps are left out. False means it isn't running.
func (r *Runner) Cancel(id string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	a, ok := r.active[id]
	if ok {
		a.cancel(errCancelled)
	}
	return ok
}

// Close stops every run, marks it as interrupted and waits until that is saved.
func (r *Runner) Close() {
	r.mu.Lock()
	r.closed = true
	for _, a := range r.active {
		a.cancel(errClosed)
	}
	r.mu.Unlock()
	r.wg.Wait()
}

// Output is what a step has printed so far, with secrets masked: the last 64 KB of it.
func (r *Runner) Output(ctx context.Context, run string, seq int) (string, error) {
	r.mu.Lock()
	live := r.outputs[stepKey{run, seq}]
	r.mu.Unlock()
	if live != nil {
		return live.String(), nil
	}
	return r.output(ctx, run, seq)
}

// execution is one run while it runs.
type execution struct {
	r   *Runner
	ctx context.Context
	run string
	// failed is set by a step that failed, stopped by one that a cancel ended or left out.
	failed, stopped atomic.Bool
}

func (r *Runner) execute(ctx context.Context, run Run, lanes []lane) {
	defer r.wg.Done()
	e := &execution{r: r, ctx: ctx, run: run.ID}
	var wg sync.WaitGroup
	for _, l := range lanes {
		wg.Go(func() { e.lane(l) })
	}
	wg.Wait()

	now := time.Now().UTC()
	run.FinishedAt = &now
	switch {
	case e.stopped.Load():
		run.State = stopState(ctx)
	case e.failed.Load():
		run.State = StateFailed
	default:
		run.State = StateOK
	}
	// Saved and forgotten in one go: whoever sees that it has ended can start it again.
	r.mu.Lock()
	defer r.mu.Unlock()
	if err := r.finish(run); err != nil {
		log.Warn().Err(err).Str("flow", run.Flow).Msg("the end of a flow's run couldn't be saved")
	}
	r.active[run.ID].cancel(nil)
	delete(r.active, run.ID)
}

func stopState(ctx context.Context) string {
	if errors.Is(context.Cause(ctx), errClosed) {
		return StateInterrupted
	}
	return StateCancelled
}

func (e *execution) lane(l lane) {
	if ok := e.steps(l.steps); ok || e.ctx.Err() != nil {
		for _, j := range l.onFailure {
			j.row.State, j.row.Reason = StateSkipped, "nothing failed"
			if !ok {
				j.row.Reason = context.Cause(e.ctx).Error()
			}
			e.save(j.row, "")
		}
		return
	}
	e.steps(l.onFailure)
}

// steps runs a list of steps, each once the ones it needs have passed. A step that fails holds back only
// the steps that need it, so one run shows everything that is wrong. False means one failed or was stopped.
func (e *execution) steps(jobs []job) bool {
	type result struct {
		done   chan struct{}
		passed bool // read after done is closed
	}
	results := map[string]*result{}
	for _, j := range jobs {
		results[j.step.ID] = &result{done: make(chan struct{})}
	}
	var wg sync.WaitGroup
	for _, j := range jobs {
		wg.Go(func() {
			res := results[j.step.ID]
			defer close(res.done)
			for _, need := range j.step.Needs {
				n := results[need]
				<-n.done
				if !n.passed && j.row.Reason == "" {
					j.row.Reason = fmt.Sprintf("it needs %s, which didn't pass", need)
				}
			}
			res.passed = e.step(j)
		})
	}
	wg.Wait()
	for _, res := range results {
		if !res.passed {
			return false
		}
	}
	return true
}

// step runs one step and says whether the steps that need it may go on. A reason that is already there is
// why it can't run.
func (e *execution) step(j job) bool {
	end := func(state, reason, out string) bool {
		if j.row.StartedAt != nil {
			now := time.Now().UTC()
			j.row.FinishedAt = &now
		}
		j.row.State, j.row.Reason = state, reason
		if state == StateFailed {
			e.failed.Store(true)
		}
		e.save(j.row, out)
		return state == StateOK
	}
	stopped := func(state, out string) bool {
		e.stopped.Store(true)
		return end(state, context.Cause(e.ctx).Error(), out)
	}

	if e.ctx.Err() != nil {
		return stopped(StateSkipped, "")
	}
	if j.row.Reason != "" {
		return end(StateSkipped, j.row.Reason, "")
	}
	if info, err := os.Stat(j.dir); err != nil || !info.IsDir() {
		return end(StateFailed, "the repo's folder isn't there: "+j.dir, "")
	}
	if f := j.step.IfExists; f != "" {
		if _, err := os.Stat(filepath.Join(j.dir, filepath.FromSlash(f))); err != nil {
			end(StateSkipped, "there is no "+f+" in this repo", "")
			return true
		}
	}
	select {
	case e.r.slots <- struct{}{}:
		defer func() { <-e.r.slots }()
	case <-e.ctx.Done():
		return stopped(StateSkipped, "")
	}

	key, out := stepKey{e.run, j.row.Seq}, newOutput()
	e.r.mu.Lock()
	e.r.outputs[key] = out
	e.r.mu.Unlock()
	defer func() { // after the output is saved
		e.r.mu.Lock()
		delete(e.r.outputs, key)
		e.r.mu.Unlock()
	}()

	now := time.Now().UTC()
	j.row.State, j.row.StartedAt = StateRunning, &now
	e.save(j.row, "")
	res, err := e.r.exec(e.ctx, proc.Cmd{Name: j.args[0], Args: j.args[1:], Dir: j.dir, Timeout: j.timeout,
		OnLine: func(_ proc.Stream, line string) { out.add(line) }})
	switch {
	case e.ctx.Err() != nil && err != nil:
		return stopped(stopState(e.ctx), out.String())
	case errors.Is(err, proc.ErrTimeout):
		return end(StateFailed, fmt.Sprintf("it took longer than %s, so it was stopped", j.timeout), out.String())
	case errors.Is(err, exec.ErrNotFound):
		return end(StateFailed, j.args[0]+" isn't installed or isn't on the PATH", out.String())
	case err != nil:
		return end(StateFailed, "it couldn't be run: "+out.red.Mask(err.Error()), out.String())
	}
	j.row.ExitCode = &res.ExitCode
	if !res.OK() {
		return end(StateFailed, fmt.Sprintf("exit code %d", res.ExitCode), out.String())
	}
	return end(StateOK, "", out.String())
}

func (e *execution) save(s StepRun, out string) {
	if err := e.r.saveStep(e.run, s, out); err != nil {
		log.Warn().Err(err).Str("step", s.Step).Msg("a flow's step couldn't be saved")
	}
}

func newID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
