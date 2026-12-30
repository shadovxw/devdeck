package detect

import (
	"fmt"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"go.yaml.in/yaml/v3"

	"github.com/shadovxw/devdeck/internal/databases"
	"github.com/shadovxw/devdeck/internal/workspace"
)

// composeNames are the files Docker Compose looks for, in its order: it reads the first.
var composeNames = []string{"compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml"}

// queues are the images of message queues, without registry and tag.
var queues = []string{
	"rabbitmq", "kafka", "cp-kafka", "redpanda", "zookeeper", "cp-zookeeper", "nats", "nats-streaming",
	"activemq", "activemq-classic", "activemq-artemis", "pulsar", "eclipse-mosquitto", "elasticmq",
}

type composeFile struct {
	path     string
	services map[string]composeService
}

type composeService struct {
	Image string    `yaml:"image"`
	Build yaml.Node `yaml:"build"`
	Ports []any     `yaml:"ports"`
}

// readCompose reads the folder's compose file and suggests starting its databases and queues.
func (f *finder) readCompose(dir string) {
	for _, n := range composeNames {
		name := path.Join(dir, n)
		raw, ok := f.read(name)
		if !ok {
			continue
		}
		var doc struct {
			Services map[string]composeService `yaml:"services"`
		}
		if err := yaml.Unmarshal(raw, &doc); err != nil {
			f.note(name + " couldn't be read as YAML.")
			return
		}
		f.composes = append(f.composes, composeFile{name, doc.Services})

		start := map[string]bool{}
		dbs, err := databases.ParseCompose(raw, databases.ComposeFile{Repo: f.repo, Path: name, Display: name})
		if err != nil {
			f.note(err.Error() + ".")
			return
		}
		for _, d := range dbs {
			start[d.ID] = true
		}
		c := Compose{Compose: workspace.Compose{Repo: f.repo, File: name}, LeftOut: []string{}}
		for id, s := range doc.Services {
			if start[id] || slices.Contains(queues, imageName(s.Image)) {
				c.Services = append(c.Services, id)
			} else {
				c.LeftOut = append(c.LeftOut, id)
			}
		}
		slices.Sort(c.Services)
		slices.Sort(c.LeftOut)
		if len(c.Services) > 0 {
			f.res.Compose = append(f.res.Compose, c)
		} else if len(c.LeftOut) > 0 {
			f.note(name + " has no database or queue, so nothing is started from it: " + strings.Join(c.LeftOut, ", ") + ".")
		}
		return
	}
}

// imageName is an image without its registry, tag and digest: "docker.io/library/nats:2" is "nats".
func imageName(image string) string {
	name, _, _ := strings.Cut(path.Base(image), "@")
	name, _, _ = strings.Cut(name, ":")
	return name
}

var (
	envPort      = regexp.MustCompile(`(?m)^[ \t]*(?:export[ \t]+)?PORT[ \t]*=[ \t]*["']?(\d{2,5})["']?[ \t]*(?:#.*)?\r?$`)
	envOtherPort = regexp.MustCompile(`(?m)^[ \t]*(?:export[ \t]+)?(?:HTTP|SERVER|APP|API)_PORT[ \t]*=[ \t]*["']?(\d{2,5})["']?[ \t]*(?:#.*)?\r?$`)
)

// port is the port the code in dir listens on, as its .env.example or a compose file that builds
// it says. 0 when neither does, when one names several, or when the two disagree.
func (f *finder) port(dir string) (int, string) {
	env, envFrom := 0, path.Join(dir, ".env.example")
	if raw, ok := f.read(envFrom); ok {
		found := portsIn(envPort, string(raw))
		if len(found) == 0 {
			found = portsIn(envOtherPort, string(raw))
		}
		if len(found) > 1 {
			return 0, ""
		}
		if len(found) == 1 {
			env = found[0]
		}
	}
	built, builtFrom := f.builtPort(dir)
	switch {
	case env == 0:
		return built, builtFrom
	case built != 0 && built != env:
		return 0, ""
	}
	return env, envFrom
}

// builtPort is the container's port of the one compose service built from dir: the port the
// program itself listens on, whatever it is published as.
func (f *finder) builtPort(dir string) (int, string) {
	port, from := 0, ""
	for _, c := range f.composes {
		for _, s := range c.services {
			context, ok := buildContext(s.Build)
			if !ok || path.Join(path.Dir(c.path), context) != dir {
				continue
			}
			ports := containerPorts(s.Ports)
			if len(ports) == 0 {
				continue // such as a worker built from the same code
			}
			if len(ports) > 1 || (port != 0 && port != ports[0]) {
				return 0, ""
			}
			port, from = ports[0], c.path
		}
	}
	return port, from
}

// buildContext is the folder a service is built from: `build: ./api`, or its context.
func buildContext(n yaml.Node) (string, bool) {
	switch n.Kind {
	case yaml.ScalarNode:
		return n.Value, n.Value != ""
	case yaml.MappingNode:
		var b struct {
			Context string `yaml:"context"`
		}
		if n.Decode(&b) != nil {
			return "", false
		}
		if b.Context == "" {
			b.Context = "."
		}
		return b.Context, true
	}
	return "", false
}

var containerPort = regexp.MustCompile(`(?:^|:)(\d{2,5})(?:/tcp)?$`)

func containerPorts(ports []any) []int {
	var out []int
	for _, p := range ports {
		text := fmt.Sprint(p)
		if long, ok := p.(map[string]any); ok {
			text = fmt.Sprint(long["target"])
		}
		if m := containerPort.FindStringSubmatch(text); m != nil {
			if n, err := strconv.Atoi(m[1]); err == nil && n <= 65535 && !slices.Contains(out, n) {
				out = append(out, n)
			}
		}
	}
	return out
}
