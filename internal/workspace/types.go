// Package workspace reads, checks and creates workspace configuration: the YAML
// files that say which repositories devdeck works on, how their services start
// together (stacks) and which checks run on them (flows).
//
// A workspace is a folder:
//
//	<name>/workspace.yaml     repos, connections and account rules
//	<name>/stacks/<stack>.yaml  one stack per file
//	<name>/flows/<flow>.yaml    one flow per file
//
// The files are checked against the JSON Schemas in schemas/ (the same files
// work in VS Code's YAML extension) and then against rules a schema can't
// express, such as "this repo id exists". Every problem is reported as an
// Issue with its file and line.
package workspace

import (
	"go.yaml.in/yaml/v3"

	"github.com/shadovxw/devdeck/internal/logs"
	"github.com/shadovxw/devdeck/internal/scripts"
)

// WorkspaceFile is workspace.yaml.
type WorkspaceFile struct {
	Version     int    `yaml:"version" json:"version"`
	Name        string `yaml:"name" json:"name"`
	Description string `yaml:"description,omitempty" json:"description,omitempty"`
	// Poster is the picture on the project's card: a local .svg or .png (poster.go).
	Poster            string        `yaml:"poster,omitempty" json:"poster,omitempty"`
	Root              string        `yaml:"root" json:"root"`
	DefaultConnection string        `yaml:"default_connection,omitempty" json:"default_connection,omitempty"`
	Repos             []Repo        `yaml:"repos,omitempty" json:"repos,omitempty"`
	Connections       []Connection  `yaml:"connections,omitempty" json:"connections,omitempty"`
	AccountRules      []AccountRule `yaml:"account_rules,omitempty" json:"account_rules,omitempty"`
	Hosts             []Host        `yaml:"hosts,omitempty" json:"hosts,omitempty"`
	// PlansRepo is the private git repository that holds the plans and records of the work done on this workspace.
	PlansRepo *PlansRepo `yaml:"plans_repo,omitempty" json:"plans_repo,omitempty"`
	// Scripts are the project's own commands, run from its Scripts tab (dev-plans/2026-11-22-projects §7).
	Scripts []scripts.Script `yaml:"scripts,omitempty" json:"scripts,omitempty"`
}

// PlansRepo says where the plans repository is. Each feature is a branch plan/<name> in it, and each
// branch can be checked out as its own git worktree under Worktrees. Both paths are resolved like the
// workspace root: absolute, starting with ~, or relative to the workspace folder.
type PlansRepo struct {
	Path      string `yaml:"path" json:"path"`
	Worktrees string `yaml:"worktrees,omitempty" json:"worktrees,omitempty"`
}

// Layer is one layer of a repository (DB, model, handlers, ...). A step of a feature names the layers
// it changes; Paths say which files belong to the layer.
type Layer struct {
	ID    string   `yaml:"id" json:"id"`
	Name  string   `yaml:"name,omitempty" json:"name,omitempty"`
	Paths []string `yaml:"paths,omitempty" json:"paths,omitempty"`
}

// Host is a remote machine that runs `devdeck agent`, reached through a tunnel.
// Its token lives in the OS keychain, never here.
type Host struct {
	ID   string `yaml:"id" json:"id"`
	Name string `yaml:"name,omitempty" json:"name,omitempty"`
	// Type is how the tunnel is opened. Only "aws-ssm" (an SSM port-forwarding session) for now.
	Type string   `yaml:"type" json:"type"`
	AWS  *HostAWS `yaml:"aws,omitempty" json:"aws,omitempty"`
	// AgentPort is the port the agent listens on, on the host's loopback (7071 when zero).
	AgentPort int `yaml:"agent_port,omitempty" json:"agent_port,omitempty"`
}

// HostAWS says which instance an SSM session goes to, and as whom.
type HostAWS struct {
	Instance string `yaml:"instance" json:"instance"`
	Region   string `yaml:"region" json:"region"`
	// Profile is the AWS CLI profile to use ("" means the default one).
	Profile string `yaml:"profile,omitempty" json:"profile,omitempty"`
}

// Repo is one repository in the workspace.
type Repo struct {
	ID            string `yaml:"id" json:"id"`
	Path          string `yaml:"path" json:"path"`
	Type          string `yaml:"type,omitempty" json:"type,omitempty"`
	Remote        string `yaml:"remote,omitempty" json:"remote,omitempty"`
	Connection    string `yaml:"connection,omitempty" json:"connection,omitempty"`
	DefaultBranch string `yaml:"default_branch,omitempty" json:"default_branch,omitempty"`
	// LocalOnly says the folder is not meant to be a git repository: no warning about a missing .git.
	LocalOnly bool `yaml:"local_only,omitempty" json:"local_only,omitempty"`
	// Images are the Docker images built from this repository.
	Images []Image `yaml:"images,omitempty" json:"images,omitempty"`
	// Layers are the parts of the code a change can touch, so a feature can show which are done.
	Layers []Layer `yaml:"layers,omitempty" json:"layers,omitempty"`
}

// Image is one Docker image built from a repository and pushed to a Docker Hub repository.
// Which Docker Hub account does the push is not here: accounts belong to the person, not
// to the workspace, so devdeck picks one by the repository's namespace (Account, when set,
// names one).
type Image struct {
	ID string `yaml:"id" json:"id"`
	// Repository is the Docker Hub repository, namespace/name, without a tag.
	Repository string `yaml:"repository" json:"repository"`
	// Dockerfile is relative to the repository ("Dockerfile" when empty).
	Dockerfile string `yaml:"dockerfile,omitempty" json:"dockerfile,omitempty"`
	// Context is the build context, relative to the repository ("." when empty).
	Context string `yaml:"context,omitempty" json:"context,omitempty"`
	// Platforms are what the image is built for (linux/amd64 when empty).
	Platforms []string `yaml:"platforms,omitempty" json:"platforms,omitempty"`
	// Account is the id of a Docker account on this machine, to use instead of picking by namespace.
	Account string `yaml:"account,omitempty" json:"account,omitempty"`
	// Secrets are build secrets the Dockerfile asks for (RUN --mount=type=secret,id=...).
	// Only where each comes from is written here, never its value.
	Secrets []ImageSecret `yaml:"secrets,omitempty" json:"secrets,omitempty"`
}

// Where an image's build secret comes from.
const (
	// SecretFromGitHub is the token of the GitHub account devdeck's rules pick for the repository.
	SecretFromGitHub = "github"
	// SecretFromKeyring is a named build secret saved in the OS keyring.
	SecretFromKeyring = "keyring"
)

// ImageSecret is one build secret of an image.
type ImageSecret struct {
	// ID is what the Dockerfile asks for: --mount=type=secret,id=<ID>.
	ID string `yaml:"id" json:"id"`
	// From is "github" or "keyring".
	From string `yaml:"from" json:"from"`
	// Name is the keyring entry when From is "keyring" (the ID when empty).
	Name string `yaml:"name,omitempty" json:"name,omitempty"`
}

// Connection is a configured account or service. Secrets are never stored here.
type Connection struct {
	ID       string            `yaml:"id" json:"id"`
	Type     string            `yaml:"type" json:"type"`
	Identity *Identity         `yaml:"identity,omitempty" json:"identity,omitempty"`
	Settings map[string]string `yaml:"settings,omitempty" json:"settings,omitempty"`
}

// Identity is the name and email used for commits made through a connection.
type Identity struct {
	Name  string `yaml:"name" json:"name"`
	Email string `yaml:"email" json:"email"`
}

// AccountRule maps a remote pattern to the connection that owns it.
type AccountRule struct {
	Match      string `yaml:"match" json:"match"`
	Connection string `yaml:"connection" json:"connection"`
}

// StackFile is stacks/<name>.yaml.
type StackFile struct {
	Version     int      `yaml:"version" json:"version"`
	Name        string   `yaml:"name" json:"name"`
	Description string   `yaml:"description,omitempty" json:"description,omitempty"`
	Compose     Composes `yaml:"compose,omitempty" json:"compose,omitempty"`
	// Requires are things outside devdeck's control that must answer before the stack starts.
	Requires []Require `yaml:"requires,omitempty" json:"requires,omitempty"`
	Services []Service `yaml:"services,omitempty" json:"services"`
	// File is the file name it was read from (set by the loader, not in YAML).
	File string `yaml:"-" json:"file"`
}

// Composes are a stack's Docker Compose files. In YAML it is one file
// (`compose: {repo, file}`) or a list of them.
type Composes []Compose

// UnmarshalYAML accepts a single file or a list of files.
func (c *Composes) UnmarshalYAML(n *yaml.Node) error {
	if n.Kind == yaml.SequenceNode {
		var list []Compose
		if err := n.Decode(&list); err != nil {
			return err
		}
		*c = list
		return nil
	}
	var one Compose
	if err := n.Decode(&one); err != nil {
		return err
	}
	*c = Composes{one}
	return nil
}

// Require is something the stack needs but doesn't start, such as a database
// that runs on this machine. devdeck checks that it answers on tcp (a loopback
// host:port) and refuses to start the stack when it doesn't.
type Require struct {
	Name string `yaml:"name" json:"name"`
	TCP  string `yaml:"tcp" json:"tcp"`
}

// Compose points at a Docker Compose file that provides dependencies.
type Compose struct {
	// ID names the file in the start order, so services and other compose files can
	// wait for it. Give every compose file an id, or none: without ids every service
	// waits for all of them, as always.
	ID       string   `yaml:"id,omitempty" json:"id,omitempty"`
	Repo     string   `yaml:"repo" json:"repo"`
	File     string   `yaml:"file" json:"file"`
	Services []string `yaml:"services,omitempty" json:"services,omitempty"`
	// After lists the services and compose files (by id) that must be done first.
	After []string `yaml:"after,omitempty" json:"after,omitempty"`
	// Optional means: if this file fails, say so and carry on, and don't hold back
	// what comes after it.
	Optional bool `yaml:"optional,omitempty" json:"optional,omitempty"`
	// Logs sets which output lines of the file's containers are stored, keyed by the
	// compose service name. A container with no entry stores everything.
	Logs map[string]logs.Rule `yaml:"logs,omitempty" json:"logs,omitempty"`
}

// Service is one process in a stack.
type Service struct {
	ID        string            `yaml:"id" json:"id"`
	Repo      string            `yaml:"repo" json:"repo"`
	Kind      string            `yaml:"kind" json:"kind"`
	Cmd       string            `yaml:"cmd,omitempty" json:"cmd,omitempty"`
	Dir       string            `yaml:"dir,omitempty" json:"dir,omitempty"`
	Port      int               `yaml:"port,omitempty" json:"port,omitempty"`
	EnvFile   string            `yaml:"env_file,omitempty" json:"env_file,omitempty"`
	Env       map[string]string `yaml:"env,omitempty" json:"env,omitempty"`
	After     []string          `yaml:"after,omitempty" json:"after,omitempty"`
	Ready     *Ready            `yaml:"ready,omitempty" json:"ready,omitempty"`
	LogParser string            `yaml:"log_parser,omitempty" json:"log_parser,omitempty"`
	// Logs says which of the service's output lines are stored (default: all).
	Logs    *logs.Rule `yaml:"logs,omitempty" json:"logs,omitempty"`
	Restart string     `yaml:"restart,omitempty" json:"restart,omitempty"`
}

// Ready says how to tell that a service is up: exactly one of HTTP, TCP or Log.
type Ready struct {
	HTTP    string `yaml:"http,omitempty" json:"http,omitempty"`
	TCP     string `yaml:"tcp,omitempty" json:"tcp,omitempty"`
	Log     string `yaml:"log,omitempty" json:"log,omitempty"`
	Timeout string `yaml:"timeout,omitempty" json:"timeout,omitempty"`
}

// FlowFile is flows/<name>.yaml.
type FlowFile struct {
	Version     int      `yaml:"version" json:"version"`
	Name        string   `yaml:"name" json:"name"`
	Description string   `yaml:"description,omitempty" json:"description,omitempty"`
	Trigger     *Trigger `yaml:"trigger,omitempty" json:"trigger,omitempty"`
	// ForEach is "repo" to run the whole flow once for every repo of the project.
	ForEach string `yaml:"for_each,omitempty" json:"for_each,omitempty"`
	Steps   []Step `yaml:"steps" json:"steps"`
	// OnFailure are the steps to run when one of Steps failed.
	OnFailure []Step `yaml:"on_failure,omitempty" json:"on_failure,omitempty"`
	File      string `yaml:"-" json:"file"`
}

// Trigger says when a flow runs.
type Trigger struct {
	Manual        bool   `yaml:"manual,omitempty" json:"manual,omitempty"`
	Schedule      string `yaml:"schedule,omitempty" json:"schedule,omitempty"`
	WorkItemStage string `yaml:"work_item_stage,omitempty" json:"work_item_stage,omitempty"`
}

// Step is one thing a flow does: a command (Run) or a plugin action (Uses).
type Step struct {
	ID   string `yaml:"id" json:"id"`
	Uses string `yaml:"uses,omitempty" json:"uses,omitempty"`
	// Run is a command run in a repo's folder, without a shell.
	Run string `yaml:"run,omitempty" json:"run,omitempty"`
	// Repo is where Run runs. A flow with for_each: repo leaves it out.
	Repo string `yaml:"repo,omitempty" json:"repo,omitempty"`
	// IfExists is a file or folder of the repo; without it there, the step is skipped.
	IfExists string `yaml:"if_exists,omitempty" json:"if_exists,omitempty"`
	// WritesSet is writes: as written; Writes says what it means when it is left out.
	WritesSet *bool          `yaml:"writes,omitempty" json:"writes,omitempty"`
	Inputs    map[string]any `yaml:"inputs,omitempty" json:"inputs,omitempty"`
	Needs     []string       `yaml:"needs,omitempty" json:"needs,omitempty"`
	Gate      string         `yaml:"gate,omitempty" json:"gate,omitempty"`
	Approval  bool           `yaml:"approval,omitempty" json:"approval,omitempty"`
	Timeout   string         `yaml:"timeout,omitempty" json:"timeout,omitempty"`
	Retries   int            `yaml:"retries,omitempty" json:"retries,omitempty"`
}

// Writes says whether the step may change something. It does unless the file says writes: false.
func (s Step) Writes() bool { return s.WritesSet == nil || *s.WritesSet }
