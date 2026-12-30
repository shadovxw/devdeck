package doctor

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/shadovxw/devdeck/internal/gitx"
	"github.com/shadovxw/devdeck/sdk"
)

// Action is a fix devdeck can make itself, offered next to the advice of a failed check. It says what
// will happen, so the person can agree to it. What runs is decided here: a caller names the check
// and fills in Fields, and never sends a command or a path.
type Action struct {
	// Label is the button's text.
	Label string `json:"label"`
	// Does says what will happen, in a sentence or two.
	Does string `json:"does"`
	// Command is the exact command, when the fix is one.
	Command string `json:"command,omitempty"`
	// Warning is something to know before agreeing.
	Warning string `json:"warning,omitempty"`
	// Fields are what to ask for first.
	Fields []Field `json:"fields,omitempty"`

	run func(ctx context.Context, values map[string]string) error
}

// Field is one value a fix asks for.
type Field struct {
	Name     string `json:"name"`
	Label    string `json:"label"`
	Required bool   `json:"required,omitempty"`
	// Secret values are typed masked, and are never logged or sent back.
	Secret bool `json:"secret,omitempty"`
}

// Fixers make the changes that reach beyond a repo's own files. One that is nil isn't offered. Without
// Fixers a run offers no fix at all, as before a stack starts.
type Fixers struct {
	// Install installs a winget package by its id.
	Install func(ctx context.Context, id string) error
	// Clone clones an https address into dir.
	Clone func(ctx context.Context, remote, dir string) error
	// SetIdentity writes git's name and email, for the repo in dir or, with dir "", for this computer.
	// An empty value is left alone.
	SetIdentity func(ctx context.Context, dir, name, email string) error
	// ConnectClaude adds devdeck's connector to Claude Code; again replaces one that is there.
	ConnectClaude func(ctx context.Context, again bool) error
	// SignInAWS opens the AWS sign-in page for a host of the workspace, and waits for it.
	SignInAWS func(ctx context.Context, host string) error
}

// ErrNoFix means the check is fine by now, isn't there, or has no fix devdeck can make.
var ErrNoFix = errors.New("there is nothing to fix there any more: check again")

// Fix makes the fix one check offers. The check is run again first, so what happens fits how things
// are now and not how they were when the page was drawn.
func Fix(ctx context.Context, in Input, checkID string, values map[string]string) error {
	b, err := newBuilder(in)
	if err != nil {
		return err
	}
	c, ok := b.one(ctx, checkID)
	if !ok || c.Action == nil {
		return ErrNoFix
	}
	if err := c.Action.accepts(values); err != nil {
		return err
	}
	return c.Action.run(ctx, values)
}

// one runs the checks side by side and returns the named one as soon as it is known. The rest are
// told to stop.
func (b *builder) one(ctx context.Context, id string) (Check, bool) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	jobs := b.jobs()
	done := make(chan Check, len(jobs))
	for _, job := range jobs {
		go func() { done <- job(ctx) }()
	}
	for range jobs {
		if c := <-done; c.ID == id {
			return c, true
		}
	}
	return Check{}, false
}

// accepts checks the values against the fields. Its errors name a field and never a value.
func (a *Action) accepts(values map[string]string) error {
	known := map[string]bool{}
	for _, f := range a.Fields {
		known[f.Name] = true
		if f.Required && strings.TrimSpace(values[f.Name]) == "" {
			return fmt.Errorf("fill in %s", f.Label)
		}
	}
	for name, v := range values {
		if !known[name] {
			return errors.New("that fix doesn't ask for this value: check again")
		}
		if strings.ContainsFunc(v, func(r rune) bool { return r < ' ' && r != '\t' || r == 0x7f }) {
			return fmt.Errorf("%s has to be one line of plain text", name)
		}
	}
	return nil
}

// wingetCommand is the one form of command taken from a manifest. Only the package's id is used.
var wingetCommand = regexp.MustCompile(`^winget install --id ([A-Za-z0-9][A-Za-z0-9.+_-]*) -e$`)

// installAction offers to install a tool with winget, when its manifest names a package.
func (b *builder) installAction(name string, n sdk.Need) *Action {
	f := b.in.Fixers
	if f == nil || f.Install == nil {
		return nil
	}
	for _, m := range n.Install {
		match := wingetCommand.FindStringSubmatch(m.Command)
		if m.Method != "winget" || match == nil {
			continue
		}
		id := match[1]
		return &Action{
			Label:   "Install " + name,
			Does:    "This downloads and installs " + name + ", and accepts its license terms for you. Windows may ask for permission. It can take a few minutes.",
			Command: "winget " + strings.Join(wingetArgs(id), " "),
			run:     func(ctx context.Context, _ map[string]string) error { return f.Install(ctx, id) },
		}
	}
	return nil
}

// cloneURL is the https address of a repo's remote, or false when devdeck doesn't clone it (anything
// that isn't on github.com).
func cloneURL(remote string) (string, bool) {
	if !strings.Contains(remote, "://") {
		remote = "https://" + remote
	}
	return gitx.CloneAddress(remote)
}

func (b *builder) cloneAction(remote, dir string) *Action {
	f := b.in.Fixers
	url, ok := cloneURL(remote)
	if f == nil || f.Clone == nil || !ok {
		return nil
	}
	return &Action{
		Label:   "Clone it",
		Does:    "This downloads the repo into the folder the project expects.",
		Command: gitx.CloneCommand(url, dir),
		run:     func(ctx context.Context, _ map[string]string) error { return f.Clone(ctx, url, dir) },
	}
}

// identityAction asks for the parts of the computer's git identity that are missing.
func (b *builder) identityAction(name, email string) *Action {
	f := b.in.Fixers
	if f == nil || f.SetIdentity == nil {
		return nil
	}
	a := &Action{Label: "Set it", Does: "This is written to git's settings for this computer. Commits carry it, so others can see it."}
	if name == "" {
		a.Fields = append(a.Fields, Field{Name: "name", Label: "Name", Required: true})
	}
	if email == "" {
		a.Fields = append(a.Fields, Field{Name: "email", Label: "Email", Required: true})
	}
	a.run = func(ctx context.Context, v map[string]string) error {
		email := strings.TrimSpace(v["email"])
		if email != "" && !strings.Contains(email, "@") {
			return errors.New("that email has no @ in it")
		}
		return f.SetIdentity(ctx, "", strings.TrimSpace(v["name"]), email)
	}
	return a
}

func (b *builder) repoIdentityAction(dir, name, email string) *Action {
	f := b.in.Fixers
	if f == nil || f.SetIdentity == nil {
		return nil
	}
	return &Action{
		Label: "Use " + email,
		Does:  "This sets the name and email of commits in this repo to " + name + " <" + email + ">. Other repos stay as they are.",
		run:   func(ctx context.Context, _ map[string]string) error { return f.SetIdentity(ctx, dir, name, email) },
	}
}

func (b *builder) claudeAction(again bool) *Action {
	f := b.in.Fixers
	if f == nil || f.ConnectClaude == nil {
		return nil
	}
	return &Action{
		Label:   "Connect it",
		Does:    "This adds devdeck to Claude Code's settings. Claude can then read what devdeck shows, and can't change anything. Sessions that are open see it once they are restarted.",
		Command: "devdeck mcp install",
		run:     func(ctx context.Context, _ map[string]string) error { return f.ConnectClaude(ctx, again) },
	}
}

func (b *builder) signInAction(host, command string) *Action {
	f := b.in.Fixers
	if f == nil || f.SignInAWS == nil {
		return nil
	}
	return &Action{
		Label:   "Sign in",
		Does:    "This opens the AWS sign-in page in your browser and waits until you have finished there. devdeck never sees your password.",
		Command: command,
		run:     func(ctx context.Context, _ map[string]string) error { return f.SignInAWS(ctx, host) },
	}
}
