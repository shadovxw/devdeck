// Package usage reads what this computer is using now: CPU, memory, disks and Docker.
// It only reads: it runs fixed commands and takes nothing from the caller.
package usage

import (
	"context"
	"encoding/json"
	"errors"
	"os/exec"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/mem"

	"github.com/shadovxw/devdeck/sdk/proc"
)

// cpuSample is how long the CPU is watched for one reading.
const cpuSample = 500 * time.Millisecond

// Space is how much of something is used, in bytes.
type Space struct {
	Used  uint64 `json:"used"`
	Total uint64 `json:"total"`
}

// Disk is one drive or mounted disk.
type Disk struct {
	Mount string `json:"mount"`
	Space
}

// Machine is the computer's CPU, memory and disks.
type Machine struct {
	CPUPercent float64 `json:"cpu_percent"`
	CPUThreads int     `json:"cpu_threads"`
	Memory     Space   `json:"memory"`
	Disks      []Disk  `json:"disks"`
}

// ReadMachine reads the CPU, memory and disks. A disk that can't be read is left out.
func ReadMachine(ctx context.Context) (Machine, error) {
	pct, err := cpu.PercentWithContext(ctx, cpuSample, false)
	if err != nil {
		return Machine{}, err
	}
	threads, err := cpu.CountsWithContext(ctx, true)
	if err != nil {
		return Machine{}, err
	}
	vm, err := mem.VirtualMemoryWithContext(ctx)
	if err != nil {
		return Machine{}, err
	}
	m := Machine{CPUThreads: threads, Memory: Space{Used: vm.Total - vm.Available, Total: vm.Total}, Disks: []Disk{}}
	if len(pct) > 0 {
		m.CPUPercent = pct[0]
	}
	parts, err := disk.PartitionsWithContext(ctx, false)
	if err != nil && len(parts) == 0 {
		return Machine{}, err
	}
	for _, p := range parts {
		u, err := disk.UsageWithContext(ctx, p.Mountpoint)
		// An empty card reader or CD drive has no size.
		if err != nil || u.Total == 0 || slices.ContainsFunc(m.Disks, func(d Disk) bool { return d.Mount == p.Mountpoint }) {
			continue
		}
		m.Disks = append(m.Disks, Disk{Mount: p.Mountpoint, Space: Space{Used: u.Used, Total: u.Total}})
	}
	return m, nil
}

// The states Docker can be in.
const (
	DockerOn      = "on"
	DockerOff     = "off"     // installed, but the engine doesn't answer
	DockerMissing = "missing" // there is no docker program
)

// Container is a running container's use, in Docker's own words ("1.2GiB").
type Container struct {
	Name   string `json:"name"`
	CPU    string `json:"cpu"`
	Memory string `json:"memory"`
}

// DockerDisk is one line of `docker system df`: images, containers, volumes or build cache.
type DockerDisk struct {
	Type        string `json:"type"`
	Size        string `json:"size"`
	Reclaimable string `json:"reclaimable"`
	Count       string `json:"count"`
}

// Docker is what Docker is using.
type Docker struct {
	State string `json:"state"`
	// VMBytes is the memory of the WSL virtual machine Docker Desktop runs in (it also holds any
	// other WSL distribution). 0 when there is none or it can't be read.
	VMBytes    uint64       `json:"vm_bytes,omitempty"`
	Containers []Container  `json:"containers"`
	Disk       []DockerDisk `json:"disk"`
	// DiskError says why the disk lines are missing when the rest could be read.
	DiskError string `json:"disk_error,omitempty"`
}

// RunFunc runs a program with fixed arguments; proc.Run is the real one.
type RunFunc func(context.Context, proc.Cmd) (proc.Result, error)

// ReadDocker asks the docker program for the running containers and the disk it takes.
func ReadDocker(ctx context.Context, run RunFunc) Docker {
	d := Docker{State: DockerOn, Containers: []Container{}, Disk: []DockerDisk{}}

	res, err := run(ctx, proc.Cmd{Name: "docker", Args: []string{"stats", "--no-stream", "--format", "{{json .}}"}, Timeout: 20 * time.Second})
	if err != nil || !res.OK() {
		d.State = DockerOff
		if errors.Is(err, exec.ErrNotFound) {
			d.State = DockerMissing
		}
		return d
	}
	for _, line := range jsonLines(res.Stdout) {
		var c struct{ Name, CPUPerc, MemUsage string }
		if json.Unmarshal(line, &c) == nil {
			used, _, _ := strings.Cut(c.MemUsage, " / ")
			d.Containers = append(d.Containers, Container{Name: c.Name, CPU: c.CPUPerc, Memory: used})
		}
	}

	res, err = run(ctx, proc.Cmd{Name: "docker", Args: []string{"system", "df", "--format", "{{json .}}"}, Timeout: time.Minute})
	if err != nil || !res.OK() {
		d.DiskError = "Docker didn't say how much disk it uses"
	} else {
		for _, line := range jsonLines(res.Stdout) {
			var u struct{ Type, Size, Reclaimable, TotalCount string }
			if json.Unmarshal(line, &u) == nil {
				d.Disk = append(d.Disk, DockerDisk{Type: u.Type, Size: u.Size, Reclaimable: reclaimable(u.Reclaimable), Count: u.TotalCount})
			}
		}
	}

	if runtime.GOOS == "windows" {
		d.VMBytes = vmBytes(ctx, run)
	}
	return d
}

// reclaimable is what Docker says can be freed, or a dash when it says something that cannot be
// true: with layers shared between images Docker can report a negative size, in exponent form
// ("-6.012e+09B (-36%)"), which is no use to anyone.
func reclaimable(s string) string {
	s = strings.TrimSpace(s)
	if s == "" || strings.HasPrefix(s, "-") {
		return "–"
	}
	return s
}

func jsonLines(out string) [][]byte {
	var lines [][]byte
	for l := range strings.Lines(out) {
		if l = strings.TrimSpace(l); l != "" {
			lines = append(lines, []byte(l))
		}
	}
	return lines
}

// vmBytes reads the WSL virtual machine's memory with tasklist, which can see it without
// administrator rights (opening the process itself is refused).
func vmBytes(ctx context.Context, run RunFunc) uint64 {
	res, err := run(ctx, proc.Cmd{Name: "tasklist", Args: []string{"/FO", "CSV", "/NH", "/FI", "IMAGENAME eq vmmem*"}, Timeout: 10 * time.Second})
	if err != nil || !res.OK() {
		return 0
	}
	return parseTasklist(res.Stdout)
}

// parseTasklist adds up the memory column ("3,456,789 K") of tasklist's CSV. Only the digits
// count, because the thousands separator follows the user's region.
func parseTasklist(out string) uint64 {
	var total uint64
	for l := range strings.Lines(out) {
		l = strings.TrimSpace(l)
		if !strings.HasPrefix(l, `"vmmem`) {
			continue // "INFO: No tasks are running..."
		}
		fields := strings.Split(l, `","`)
		digits := strings.Map(func(r rune) rune {
			if unicode.IsDigit(r) {
				return r
			}
			return -1
		}, fields[len(fields)-1])
		if kb, err := strconv.ParseUint(digits, 10, 64); err == nil {
			total += kb * 1024
		}
	}
	return total
}
