package usage

import (
	"context"
	"fmt"
	"os/exec"
	"testing"

	"github.com/shadovxw/devdeck/sdk/proc"
)

func TestReadDocker(t *testing.T) {
	stats := `{"Name":"demo-db","CPUPerc":"0.50%","MemUsage":"48.2MiB / 7.6GiB"}` + "\n"
	df := `{"Type":"Images","TotalCount":"3","Size":"1.2GB","Reclaimable":"500MB (40%)"}` + "\n"
	tests := []struct {
		name      string
		missing   bool
		fail      string // the docker subcommand that exits with 1
		state     string
		boxes     int
		disk      int
		diskError bool
	}{
		{name: "running", state: DockerOn, boxes: 1, disk: 1},
		{name: "not installed", missing: true, state: DockerMissing},
		{name: "engine off", fail: "stats", state: DockerOff},
		{name: "disk unreadable", fail: "system", state: DockerOn, boxes: 1, diskError: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			d := ReadDocker(context.Background(), func(_ context.Context, c proc.Cmd) (proc.Result, error) {
				switch {
				case tt.missing:
					return proc.Result{}, fmt.Errorf("start docker: %w", exec.ErrNotFound)
				case c.Args[0] == tt.fail:
					return proc.Result{ExitCode: 1}, nil
				case c.Args[0] == "stats":
					return proc.Result{Stdout: stats}, nil
				case c.Args[0] == "system":
					return proc.Result{Stdout: df}, nil
				}
				return proc.Result{}, nil // tasklist: no virtual machine
			})
			if d.State != tt.state || len(d.Containers) != tt.boxes || len(d.Disk) != tt.disk || (d.DiskError != "") != tt.diskError {
				t.Fatalf("got %+v", d)
			}
			if tt.boxes == 1 && d.Containers[0] != (Container{Name: "demo-db", CPU: "0.50%", Memory: "48.2MiB"}) {
				t.Errorf("container = %+v", d.Containers[0])
			}
		})
	}
}

func TestParseTasklist(t *testing.T) {
	tests := []struct {
		name, out string
		want      uint64
	}{
		{"commas", `"vmmemWSL","1234","Services","0","3,456 K"` + "\r\n", 3456 * 1024},
		{"dots and two machines", "\"vmmem\",\"1\",\"Services\",\"0\",\"1.000 K\"\r\n\"vmmemWSL\",\"2\",\"Services\",\"0\",\"24 K\"\r\n", 1024 * 1024},
		{"none running", "INFO: No tasks are running which match the specified criteria.\r\n", 0},
	}
	for _, tt := range tests {
		if got := parseTasklist(tt.out); got != tt.want {
			t.Errorf("%s: got %d, want %d", tt.name, got, tt.want)
		}
	}
}

func TestReadMachine(t *testing.T) {
	m, err := ReadMachine(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if m.CPUThreads < 1 || m.CPUPercent < 0 || m.CPUPercent > 100 || m.Memory.Total == 0 || m.Memory.Used > m.Memory.Total || len(m.Disks) == 0 {
		t.Fatalf("got %+v", m)
	}
}

func TestReclaimable(t *testing.T) {
	tests := []struct{ in, want string }{
		{"500MB (40%)", "500MB (40%)"},
		{"0B (0%)", "0B (0%)"},
		{"-6.012e+09B (-36%)", "–"},
		{"-1.2GB (-5%)", "–"},
		{" ", "–"},
		{"", "–"},
	}
	for _, tt := range tests {
		if got := reclaimable(tt.in); got != tt.want {
			t.Errorf("reclaimable(%q) = %q, want %q", tt.in, got, tt.want)
		}
	}
}
