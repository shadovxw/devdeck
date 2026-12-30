package cli

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"text/tabwriter"
	"time"

	"github.com/shadovxw/devdeck/internal/flow"
	"github.com/shadovxw/devdeck/internal/workspace"
)

const flowHelp = `Usage:
  devdeck flow list [-w <workspace>]           the project's flows and how their last run went
  devdeck flow run <name> [flags]              run one and wait for it
      -w <workspace>                           workspace id (default: your only workspace)
      --repo <id,id>                           only in these repos (a flow with for_each: repo)
      --yes                                    don't ask before steps that can change something
  devdeck flow runs [name] [-w <workspace>]    the last 20 runs
  devdeck flow show <run> [--all]              one run, with the output of what failed (--all: of every step)
  devdeck flow cancel <run>                    stop a run
`

// shownOutput is how many lines of a failed step's output a run prints; "flow show" prints all of it.
const shownOutput = 20

type flowRow struct {
	workspace.FlowFile
	Writes   []string  `json:"writes"`
	Revision string    `json:"revision"`
	Problem  string    `json:"problem"`
	Last     *flow.Run `json:"last"`
}

func flowsPath(ws string) string { return "/api/v1/workspaces/" + url.PathEscape(ws) + "/flows" }

func flowRunPath(id string) string { return "/api/v1/flow-runs/" + url.PathEscape(id) }

// flow runs `devdeck flow ...`, all of it through the running server.
func (a *app) flow(ctx context.Context, args []string) int {
	if len(args) == 0 {
		a.errorf("%s", flowHelp)
		return exitUsage
	}
	rest := args[1:]
	switch args[0] {
	case "help", "-h", "--help":
		a.printf("%s", flowHelp)
		return exitOK
	case "list":
		return a.flowList(ctx, rest)
	case "run":
		return a.flowRun(ctx, rest)
	case "runs":
		return a.flowRuns(ctx, rest)
	case "show":
		return a.flowShow(ctx, rest)
	case "cancel":
		return a.flowCancel(ctx, rest)
	}
	a.errorf("unknown flow command %q\n\n%s", args[0], flowHelp)
	return exitUsage
}

// flowArgs parses a flow command's flags and the words beside them, of which there are least to most.
func (a *app) flowArgs(fs *flag.FlagSet, args []string, least, most int) ([]string, int, bool) {
	pos, code, ok := a.flags(fs, args)
	if ok && (len(pos) < least || len(pos) > most) {
		a.errorf("%s", flowHelp)
		return nil, exitUsage, false
	}
	return pos, code, ok
}

func (a *app) flowList(ctx context.Context, args []string) int {
	fs := flag.NewFlagSet("flow list", flag.ContinueOnError)
	wsFlag := fs.String("w", "", "workspace id")
	if _, code, ok := a.flowArgs(fs, args, 0, 0); !ok {
		return code
	}
	ws, code, ok := a.workspace(ctx, *wsFlag)
	if !ok {
		return code
	}
	var rows []flowRow
	if err := a.api.do(ctx, http.MethodGet, flowsPath(ws), http.StatusOK, &rows); err != nil {
		return a.fail(err)
	}
	if len(rows) == 0 {
		a.printf("%s has no flows yet: add one as flows/<name>.yaml\n", ws)
		return exitOK
	}
	tw := tabwriter.NewWriter(a.env.Stdout, 0, 0, 2, ' ', 0)
	_, _ = fmt.Fprintln(tw, "FLOW\tSTEPS\tLAST RUN\tDESCRIPTION")
	for _, r := range rows {
		last, text := "never", r.Description
		if r.Last != nil {
			last = r.Last.State + " " + ago(a.env.Now().Sub(r.Last.StartedAt))
		}
		if r.Problem != "" {
			text = "can't run: " + r.Problem
		}
		_, _ = fmt.Fprintf(tw, "%s\t%d\t%s\t%s\n", r.Name, len(r.Steps), last, text)
	}
	_ = tw.Flush()
	return exitOK
}

func (a *app) flowRun(ctx context.Context, args []string) int {
	fs := flag.NewFlagSet("flow run", flag.ContinueOnError)
	wsFlag := fs.String("w", "", "workspace id")
	repoFlag := fs.String("repo", "", "only these repos, with commas between them")
	yes := fs.Bool("yes", false, "don't ask before steps that can change something")
	pos, code, ok := a.flowArgs(fs, args, 1, 1)
	if !ok {
		return code
	}
	ws, code, ok := a.workspace(ctx, *wsFlag)
	if !ok {
		return code
	}
	var rows []flowRow
	if err := a.api.do(ctx, http.MethodGet, flowsPath(ws), http.StatusOK, &rows); err != nil {
		return a.fail(err)
	}
	i := slices.IndexFunc(rows, func(r flowRow) bool { return r.Name == pos[0] })
	if i < 0 {
		a.errorf("devdeck: %s has no flow %q\n", ws, pos[0])
		for _, r := range rows {
			a.errorf("  %s\n", r.Name)
		}
		return exitFail
	}
	f := rows[i]
	if f.Problem != "" {
		a.errorf("devdeck: %s can't run: %s\n", f.Name, f.Problem)
		return exitFail
	}
	if len(f.Writes) > 0 && !*yes {
		a.printf("These steps can change something:\n")
		for _, st := range slices.Concat(f.Steps, f.OnFailure) {
			if slices.Contains(f.Writes, st.ID) {
				a.printf("  %s: %s\n", st.ID, st.Run)
			}
		}
		if !a.confirm("Run " + f.Name + "?") {
			a.printf("not run\n")
			return exitFail
		}
	}
	body := map[string]any{"confirm": len(f.Writes) > 0, "revision": f.Revision}
	if only := strings.FieldsFunc(*repoFlag, func(r rune) bool { return r == ',' || r == ' ' }); len(only) > 0 {
		body["repos"] = only
	}
	var run flow.Run
	if err := a.api.send(ctx, http.MethodPost, flowsPath(ws)+"/"+url.PathEscape(f.Name)+"/run", body, http.StatusAccepted, &run); err != nil {
		return a.fail(err)
	}
	a.printf("%s in %s\n", f.Name, ws)
	return a.followFlow(ctx, run.ID)
}

// followFlow prints each step once it has ended, then how the run ended.
func (a *app) followFlow(ctx context.Context, id string) int {
	shown := map[int]bool{}
	for {
		var run flow.Run
		err := a.api.do(ctx, http.MethodGet, flowRunPath(id), http.StatusOK, &run)
		if err != nil && ctx.Err() == nil {
			return a.fail(err)
		}
		for _, s := range run.Steps {
			if shown[s.Seq] || s.State == flow.StateWaiting || s.State == flow.StateRunning {
				continue
			}
			shown[s.Seq] = true
			if s.OnFailure && s.State == flow.StateSkipped {
				continue // on_failure steps are only news when they run
			}
			a.printf("  %s\n", stepLine(s))
			if s.State == flow.StateFailed {
				if code := a.stepOutput(ctx, id, s.Seq, shownOutput); code != exitOK {
					return code
				}
			}
		}
		if run.FinishedAt != nil {
			if run.State != flow.StateOK {
				a.errorf("devdeck: %s %s (devdeck flow show %s)\n", run.Flow, run.State, id)
				return exitFail
			}
			a.printf("%s: ok in %s\n", run.Flow, took(&run.StartedAt, run.FinishedAt))
			return exitOK
		}
		select {
		case <-ctx.Done():
			a.printf("\nstill running in the background: devdeck flow show %s, or devdeck flow cancel %s\n", id, id)
			return exitStop
		case <-time.After(a.env.Poll):
		}
	}
}

func (a *app) flowRuns(ctx context.Context, args []string) int {
	fs := flag.NewFlagSet("flow runs", flag.ContinueOnError)
	wsFlag := fs.String("w", "", "workspace id")
	pos, code, ok := a.flowArgs(fs, args, 0, 1)
	if !ok {
		return code
	}
	q := url.Values{"limit": {"20"}, "workspace": {*wsFlag}}
	if len(pos) == 1 {
		q.Set("flow", pos[0])
	}
	var runs []flow.Run
	if err := a.api.do(ctx, http.MethodGet, "/api/v1/flow-runs?"+q.Encode(), http.StatusOK, &runs); err != nil {
		return a.fail(err)
	}
	if len(runs) == 0 {
		a.printf("no runs yet\n")
		return exitOK
	}
	tw := tabwriter.NewWriter(a.env.Stdout, 0, 0, 2, ' ', 0)
	_, _ = fmt.Fprintln(tw, "RUN\tPROJECT\tFLOW\tSTATE\tSTARTED\tTOOK")
	for _, r := range runs {
		_, _ = fmt.Fprintf(tw, "%s\t%s\t%s\t%s\t%s\t%s\n", r.ID, r.Workspace, r.Flow, r.State, ago(a.env.Now().Sub(r.StartedAt)), took(&r.StartedAt, r.FinishedAt))
	}
	_ = tw.Flush()
	return exitOK
}

func (a *app) flowShow(ctx context.Context, args []string) int {
	fs := flag.NewFlagSet("flow show", flag.ContinueOnError)
	all := fs.Bool("all", false, "print the output of every step")
	pos, code, ok := a.flowArgs(fs, args, 1, 1)
	if !ok {
		return code
	}
	var run flow.Run
	if err := a.api.do(ctx, http.MethodGet, flowRunPath(pos[0]), http.StatusOK, &run); err != nil {
		return a.fail(err)
	}
	a.printf("%s in %s: %s, started %s\n", run.Flow, run.Workspace, run.State, run.StartedAt.Local().Format("2006-01-02 15:04"))
	for _, s := range run.Steps {
		a.printf("  %s\n", stepLine(s))
		if s.State == flow.StateFailed || *all && s.StartedAt != nil {
			if code := a.stepOutput(ctx, run.ID, s.Seq, 0); code != exitOK {
				return code
			}
		}
	}
	return exitOK
}

func (a *app) flowCancel(ctx context.Context, args []string) int {
	pos, code, ok := a.flowArgs(flag.NewFlagSet("flow cancel", flag.ContinueOnError), args, 1, 1)
	if !ok {
		return code
	}
	if err := a.api.do(ctx, http.MethodPost, flowRunPath(pos[0])+"/cancel", http.StatusNoContent, nil); err != nil {
		return a.fail(err)
	}
	a.printf("cancelled\n")
	return exitOK
}

// stepOutput prints a step's output under it: its last lines, or all of it when last is 0.
func (a *app) stepOutput(ctx context.Context, run string, seq, last int) int {
	var v struct {
		Output string `json:"output"`
	}
	if err := a.api.do(ctx, http.MethodGet, fmt.Sprintf("%s/steps/%d/output", flowRunPath(run), seq), http.StatusOK, &v); err != nil {
		if errors.Is(err, context.Canceled) {
			return exitStop
		}
		return a.fail(err)
	}
	if strings.TrimSpace(v.Output) == "" {
		return exitOK
	}
	lines := strings.Split(strings.TrimRight(v.Output, "\n"), "\n")
	if last > 0 && len(lines) > last {
		lines = append([]string{"…"}, lines[len(lines)-last:]...)
	}
	for _, l := range lines {
		a.printf("      %s\n", l)
	}
	return exitOK
}

// stepLine is "api  go-test  failed  12s  exit code 1".
func stepLine(s flow.StepRun) string {
	parts := []string{s.Repo, s.Step, s.State}
	if s.StartedAt != nil {
		parts = append(parts, took(s.StartedAt, s.FinishedAt))
	}
	if s.Reason != "" {
		parts = append(parts, oneLine(s.Reason))
	}
	return strings.Join(parts, "  ")
}

func took(from, to *time.Time) string {
	switch {
	case to == nil:
		return "running"
	case to.Sub(*from) < time.Second:
		return to.Sub(*from).Round(10 * time.Millisecond).String()
	}
	return formatUptime(to.Sub(*from))
}

func ago(d time.Duration) string { return formatUptime(d) + " ago" }
