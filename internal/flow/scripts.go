package flow

import (
	"context"
	"database/sql"
	"errors"

	"github.com/shadovxw/devdeck/internal/scripts"
)

// What a row of flow_runs is a run of.
const (
	kindFlow   = "flow"
	kindScript = "script"
)

// ScriptHistory keeps the runs of scripts in the same tables as the runs of flows (it is a scripts.Store).
// Interrupt covers them too. They never show up among the flows.
type ScriptHistory struct{ DB *sql.DB }

// Save writes a run as it stands. A finished one also drops the script's oldest runs.
func (h ScriptHistory) Save(run scripts.Run) error {
	tx, err := h.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.Exec(`INSERT INTO flow_runs (id, workspace, flow, kind, title, state, started_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET state = excluded.state, finished_at = excluded.finished_at`,
		run.ID, run.Workspace, run.Script, kindScript, run.Title, run.State, stamp(&run.Started), stamp(run.Finished)); err != nil {
		return err
	}
	seq := 0
	for _, repo := range run.Repos {
		reason := repo.Reason
		for _, st := range repo.Steps {
			why := ""
			if st.State == repo.State && st.State != scripts.StateOK {
				why, reason = reason, "" // the repo's reason belongs to the first step that ended that way
			}
			if _, err := tx.Exec(`INSERT INTO flow_steps (run_id, seq, repo, step, state, reason, output) VALUES (?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT (run_id, seq) DO UPDATE SET state = excluded.state, reason = excluded.reason, output = excluded.output`,
				run.ID, seq, repo.Repo, st.Label, st.State, why, st.Output); err != nil {
				return err
			}
			seq++
		}
	}
	if run.Finished != nil {
		if err := prune(tx, kindScript, run.Workspace, run.Script); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Get is one run. scripts.ErrNoRun means there is none.
func (h ScriptHistory) Get(ctx context.Context, id string) (scripts.Run, error) {
	runs, err := h.query(ctx, `WHERE kind = ? AND id = ?`, kindScript, id)
	if err != nil {
		return scripts.Run{}, err
	}
	if len(runs) == 0 {
		return scripts.Run{}, scripts.ErrNoRun
	}
	return runs[0], nil
}

// Latest is the newest run of each script of a workspace, by script id.
func (h ScriptHistory) Latest(ctx context.Context, workspace string) (map[string]scripts.Run, error) {
	runs, err := h.query(ctx, `WHERE rowid IN (SELECT MAX(rowid) FROM flow_runs WHERE kind = ? AND workspace = ? GROUP BY flow)`, kindScript, workspace)
	out := make(map[string]scripts.Run, len(runs))
	for _, r := range runs {
		out[r.Script] = r
	}
	return out, err
}

func (h ScriptHistory) query(ctx context.Context, where string, args ...any) ([]scripts.Run, error) {
	rows, err := h.DB.QueryContext(ctx, `SELECT id, workspace, flow, title, state, started_at, finished_at FROM flow_runs `+where, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var runs []scripts.Run
	for rows.Next() {
		var r scripts.Run
		var started, finished sql.NullString
		if err := rows.Scan(&r.ID, &r.Workspace, &r.Script, &r.Title, &r.State, &started, &finished); err != nil {
			return nil, err
		}
		if t := parseTime(started); t != nil {
			r.Started = *t
		}
		r.Finished = parseTime(finished)
		runs = append(runs, r)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return nil, err
	}
	for i := range runs {
		if runs[i].Repos, err = h.repos(ctx, runs[i].ID); err != nil {
			return nil, err
		}
	}
	return runs, nil
}

func (h ScriptHistory) repos(ctx context.Context, run string) ([]scripts.RepoResult, error) {
	rows, err := h.DB.QueryContext(ctx, `SELECT repo, step, state, reason, output FROM flow_steps WHERE run_id = ? ORDER BY seq`, run)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	repos := []scripts.RepoResult{}
	for rows.Next() {
		var repo, reason string
		var st scripts.StepResult
		if err := rows.Scan(&repo, &st.Label, &st.State, &reason, &st.Output); err != nil {
			return nil, err
		}
		if len(repos) == 0 || repos[len(repos)-1].Repo != repo {
			repos = append(repos, scripts.RepoResult{Repo: repo, State: scripts.StateOK})
		}
		r := &repos[len(repos)-1]
		r.Steps = append(r.Steps, st)
		// A repo stops at its first step that isn't ok, so that step says how the repo ended.
		if r.State == scripts.StateOK {
			r.State = st.State
		}
		if r.Reason == "" {
			r.Reason = reason
		}
	}
	return repos, rows.Err()
}
