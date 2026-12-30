package flow

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// keepRuns is how many finished runs of one flow are kept.
const keepRuns = 50

// ErrNotFound means there is no such run or step, or it was too old to be kept.
var ErrNotFound = errors.New("no such run: it may be too old to be kept")

// History is the runs in devdeck's database.
type History struct{ DB *sql.DB }

func (h History) create(run Run) error {
	tx, err := h.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.Exec(`INSERT INTO flow_runs (id, workspace, flow, state, started_at) VALUES (?, ?, ?, ?, ?)`,
		run.ID, run.Workspace, run.Flow, run.State, stamp(&run.StartedAt)); err != nil {
		return err
	}
	for _, s := range run.Steps {
		if _, err := tx.Exec(`INSERT INTO flow_steps (run_id, seq, repo, step, command, on_failure, state) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			run.ID, s.Seq, s.Repo, s.Step, s.Command, s.OnFailure, s.State); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (h History) saveStep(run string, s StepRun, output string) error {
	_, err := h.DB.Exec(`UPDATE flow_steps SET state = ?, reason = ?, exit_code = ?, started_at = ?, finished_at = ?, output = ? WHERE run_id = ? AND seq = ?`,
		s.State, s.Reason, s.ExitCode, stamp(s.StartedAt), stamp(s.FinishedAt), output, run, s.Seq)
	return err
}

// finish closes a run and drops the flow's oldest ones beyond keepRuns.
func (h History) finish(run Run) error {
	tx, err := h.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.Exec(`UPDATE flow_runs SET state = ?, finished_at = ? WHERE id = ?`, run.State, stamp(run.FinishedAt), run.ID); err != nil {
		return err
	}
	if err := prune(tx, kindFlow, run.Workspace, run.Flow); err != nil {
		return err
	}
	return tx.Commit()
}

// prune drops the oldest finished runs of one flow or script beyond keepRuns.
func prune(tx *sql.Tx, kind, workspace, name string) error {
	old := `SELECT id FROM flow_runs WHERE kind = ? AND workspace = ? AND flow = ? AND state <> ? ORDER BY rowid DESC LIMIT -1 OFFSET ?`
	for _, q := range []string{`DELETE FROM flow_steps WHERE run_id IN (` + old + `)`, `DELETE FROM flow_runs WHERE id IN (` + old + `)`} {
		if _, err := tx.Exec(q, kind, workspace, name, StateRunning, keepRuns); err != nil {
			return err
		}
	}
	return nil
}

// Interrupt marks the runs, of flows and of scripts, that were still going when devdeck last stopped without closing them. Call it
// once at the start, before any run. They are never picked up again.
func (h History) Interrupt() error {
	now := time.Now()
	tx, err := h.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	open := ` AND run_id IN (SELECT id FROM flow_runs WHERE state = 'running')`
	if _, err := tx.Exec(`UPDATE flow_steps SET state = ?, reason = ?, finished_at = ? WHERE state = ?`+open, StateInterrupted, errClosed.Error(), stamp(&now), StateRunning); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE flow_steps SET state = ?, reason = ? WHERE state = ?`+open, StateSkipped, errClosed.Error(), StateWaiting); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE flow_runs SET state = ?, finished_at = ? WHERE state = ?`, StateInterrupted, stamp(&now), StateRunning); err != nil {
		return err
	}
	return tx.Commit()
}

// Get is one run with its steps, without their output.
func (h History) Get(ctx context.Context, id string) (Run, error) {
	runs, err := h.query(ctx, `WHERE kind = ? AND id = ?`, kindFlow, id)
	if err != nil {
		return Run{}, err
	}
	if len(runs) == 0 {
		return Run{}, ErrNotFound
	}
	return runs[0], nil
}

// List is the newest runs first. An empty workspace or flow means any.
func (h History) List(ctx context.Context, workspace, flow string, limit int) ([]Run, error) {
	return h.query(ctx, `WHERE kind = ? AND (? = '' OR workspace = ?) AND (? = '' OR flow = ?) ORDER BY rowid DESC LIMIT ?`, kindFlow, workspace, workspace, flow, flow, limit)
}

// Latest is the newest run of each flow of a workspace, by the flow's name.
func (h History) Latest(ctx context.Context, workspace string) (map[string]Run, error) {
	runs, err := h.query(ctx, `WHERE rowid IN (SELECT MAX(rowid) FROM flow_runs WHERE kind = ? AND workspace = ? GROUP BY flow)`, kindFlow, workspace)
	out := make(map[string]Run, len(runs))
	for _, r := range runs {
		out[r.Flow] = r
	}
	return out, err
}

func (h History) query(ctx context.Context, where string, args ...any) ([]Run, error) {
	rows, err := h.DB.QueryContext(ctx, `SELECT id, workspace, flow, state, started_at, finished_at FROM flow_runs `+where, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	runs := []Run{}
	for rows.Next() {
		var r Run
		var started, finished sql.NullString
		if err := rows.Scan(&r.ID, &r.Workspace, &r.Flow, &r.State, &started, &finished); err != nil {
			return nil, err
		}
		if t := parseTime(started); t != nil {
			r.StartedAt = *t
		}
		r.FinishedAt = parseTime(finished)
		runs = append(runs, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range runs {
		if runs[i].Steps, err = h.steps(ctx, runs[i].ID); err != nil {
			return nil, err
		}
	}
	return runs, nil
}

func (h History) steps(ctx context.Context, run string) ([]StepRun, error) {
	rows, err := h.DB.QueryContext(ctx, `SELECT seq, repo, step, command, on_failure, state, reason, exit_code, started_at, finished_at FROM flow_steps WHERE run_id = ? ORDER BY seq`, run)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []StepRun{}
	for rows.Next() {
		var s StepRun
		var started, finished sql.NullString
		if err := rows.Scan(&s.Seq, &s.Repo, &s.Step, &s.Command, &s.OnFailure, &s.State, &s.Reason, &s.ExitCode, &started, &finished); err != nil {
			return nil, err
		}
		s.StartedAt, s.FinishedAt = parseTime(started), parseTime(finished)
		out = append(out, s)
	}
	return out, rows.Err()
}

func (h History) output(ctx context.Context, run string, seq int) (string, error) {
	var out string
	err := h.DB.QueryRowContext(ctx, `SELECT output FROM flow_steps WHERE run_id = ? AND seq = ?`, run, seq).Scan(&out)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return out, err
}

func stamp(t *time.Time) any {
	if t == nil {
		return nil
	}
	return t.UTC().Format(time.RFC3339Nano)
}

func parseTime(s sql.NullString) *time.Time {
	t, err := time.Parse(time.RFC3339Nano, s.String)
	if err != nil {
		return nil
	}
	return &t
}
