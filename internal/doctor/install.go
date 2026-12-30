package doctor

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"runtime"
	"strings"
	"time"

	"github.com/shadovxw/devdeck/sdk/proc"
)

// installWithin is how long one install may take: Docker Desktop is a large download.
const installWithin = 30 * time.Minute

// wingetArgs installs one package without asking anything, since nobody could answer.
func wingetArgs(id string) []string {
	return []string{"install", "--id", id, "-e", "--source", "winget", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"}
}

// Winget is the Install fixer of this computer, or nil when it has no winget.
func Winget() func(ctx context.Context, id string) error {
	if runtime.GOOS != "windows" {
		return nil
	}
	if _, err := exec.LookPath("winget"); err != nil {
		return nil
	}
	return func(ctx context.Context, id string) error {
		res, err := proc.Run(ctx, proc.Cmd{Name: "winget", Args: wingetArgs(id), Timeout: installWithin})
		// An installer adds its folder to the PATH of programs started later. devdeck is already
		// running, so it has to look again, or the tool would still be "not found".
		refreshPath()
		switch {
		case errors.Is(err, proc.ErrTimeout):
			return errors.New("the install didn't finish in time")
		case err != nil:
			return errors.New("winget couldn't be started")
		case !res.OK():
			return fmt.Errorf("winget couldn't install %s: %s", id, lastText(res.Stdout+"\n"+res.Stderr, res.ExitCode))
		}
		return nil
	}
}

// lastText is the last line of a program's output with words in it (winget also draws progress bars).
func lastText(out string, code int) string {
	lines := strings.FieldsFunc(out, func(r rune) bool { return r == '\n' || r == '\r' })
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if strings.ContainsFunc(line, func(r rune) bool { return r >= 'a' && r <= 'z' }) {
			return line
		}
	}
	return fmt.Sprintf("it ended with code %d", code)
}

// addToPath is current with the folders of extra it doesn't have yet at the end. Windows paths
// differ in case and in a closing backslash without being different.
func addToPath(current string, extra ...string) string {
	same := func(p string) string { return strings.ToLower(strings.TrimRight(strings.TrimSpace(p), `\/`)) }
	have := map[string]bool{"": true}
	for _, p := range strings.Split(current, ";") {
		have[same(p)] = true
	}
	for _, list := range extra {
		for _, p := range strings.Split(list, ";") {
			if !have[same(p)] {
				have[same(p)] = true
				current = strings.TrimRight(current, ";") + ";" + strings.TrimSpace(p)
			}
		}
	}
	return current
}
