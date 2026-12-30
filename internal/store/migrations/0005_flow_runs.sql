-- Runs of flows, and each step of a run in each repo, so they survive a restart.
-- Output is masked before it is stored, and only its end is kept.
CREATE TABLE flow_runs (
    id          TEXT PRIMARY KEY,
    workspace   TEXT NOT NULL,
    flow        TEXT NOT NULL,
    state       TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX flow_runs_flow ON flow_runs (workspace, flow);

CREATE TABLE flow_steps (
    run_id      TEXT    NOT NULL REFERENCES flow_runs (id) ON DELETE CASCADE,
    seq         INTEGER NOT NULL,
    repo        TEXT    NOT NULL,
    step        TEXT    NOT NULL,
    command     TEXT    NOT NULL DEFAULT '',
    on_failure  INTEGER NOT NULL DEFAULT 0,
    state       TEXT    NOT NULL,
    reason      TEXT    NOT NULL DEFAULT '',
    exit_code   INTEGER,
    started_at  TEXT,
    finished_at TEXT,
    output      TEXT    NOT NULL DEFAULT '',
    PRIMARY KEY (run_id, seq)
);
