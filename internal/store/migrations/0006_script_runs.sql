-- Script runs are kept beside the runs of flows. For a script, "flow" holds the script's id.
ALTER TABLE flow_runs ADD COLUMN kind TEXT NOT NULL DEFAULT 'flow';
ALTER TABLE flow_runs ADD COLUMN title TEXT NOT NULL DEFAULT '';
DROP INDEX flow_runs_flow;
CREATE INDEX flow_runs_flow ON flow_runs (workspace, kind, flow);
