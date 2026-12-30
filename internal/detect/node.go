package detect

import (
	"bytes"
	"encoding/json"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// lockfiles say which package manager a repo uses.
var lockfiles = []struct{ file, manager string }{
	{"pnpm-lock.yaml", "pnpm"}, {"yarn.lock", "yarn"}, {"bun.lock", "bun"}, {"bun.lockb", "bun"}, {"package-lock.json", "npm"},
}

// node suggests the dev script of package.json, else its start script.
func (f *finder) node(dir string) {
	name := path.Join(dir, "package.json")
	raw, ok := f.read(name)
	if !ok {
		return
	}
	var pkg struct {
		Scripts    map[string]string `json:"scripts"`
		Workspaces any               `json:"workspaces"`
	}
	if err := json.Unmarshal(bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf")), &pkg); err != nil {
		f.note(name + " couldn't be read as JSON.")
		return
	}
	script := "dev"
	if pkg.Scripts[script] == "" {
		script = "start"
	}
	if pkg.Scripts[script] == "" {
		f.note(name + " has no dev or start script.")
		return
	}
	others := slices.ContainsFunc(f.drafts, func(d draft) bool { return d.Kind == "node" })
	if dir == "." && others && (pkg.Workspaces != nil || f.exists("pnpm-workspace.yaml")) {
		f.note(name + ": its " + script + " script was left out, since the apps it starts are listed one by one.")
		return
	}

	manager, lockfile := f.manager(dir)
	from := name
	if lockfile != "" {
		from += ", " + lockfile
	}
	port, portFrom := f.nodePort(dir, name, pkg.Scripts[script])
	f.add(dir, partOf(dir), "node", manager+" run "+script, from, port, portFrom)
	if port == 0 && runsVite.MatchString(pkg.Scripts[script]) && !strings.Contains(pkg.Scripts[script], "vite preview") {
		f.drafts[len(f.drafts)-1].UsualPort = 5173
	}
}

// manager is npm unless a lockfile, in the folder or at the top, says otherwise; and that lockfile.
func (f *finder) manager(dir string) (name, lockfile string) {
	for _, d := range []string{dir, "."} {
		for _, l := range lockfiles {
			if p := path.Join(d, l.file); f.exists(p) {
				return l.manager, p
			}
		}
	}
	return "npm", ""
}

var (
	portArg  = regexp.MustCompile(`(?:^|[\s"'])(?:--port[=\s]\s*|PORT=)(\d{2,5})(?:[\s"'\\]|$)`)
	nextPort = regexp.MustCompile(`(?:^|\s)next\s(?:[^&|;]*\s)?-p\s+(\d{2,5})(?:[\s"'\\]|$)`)
	runsVite = regexp.MustCompile(`(?:^|\s)vite(?::dev)?(?:\s|$)`)
)

// nodePort is the port a script says itself, else the one in the Vite config when it runs Vite,
// else the repo's (port). Vite takes no notice of PORT, so for it the last is not used.
func (f *finder) nodePort(dir, pkg, script string) (int, string) {
	switch said := append(portsIn(portArg, script), portsIn(nextPort, script)...); len(said) {
	case 0:
	case 1:
		return said[0], pkg
	default:
		return 0, "" // it starts several things
	}
	if !runsVite.MatchString(script) {
		return f.port(dir)
	}
	if strings.Contains(script, "vite preview") {
		return 0, ""
	}
	for _, ext := range []string{"ts", "js", "mts", "mjs", "cts", "cjs"} {
		name := path.Join(dir, "vite.config."+ext)
		if src, ok := f.read(name); ok {
			if port := vitePort(string(src)); port > 0 {
				return port, name
			}
			return 0, ""
		}
	}
	return 0, ""
}

// portsIn are the different ports a pattern's first group finds.
func portsIn(re *regexp.Regexp, text string) []int {
	var out []int
	for _, m := range re.FindAllStringSubmatch(text, -1) {
		if n, err := strconv.Atoi(m[1]); err == nil && n > 0 && n <= 65535 && !slices.Contains(out, n) {
			out = append(out, n)
		}
	}
	return out
}

var (
	viteServer = regexp.MustCompile(`\bserver\s*:\s*\{`)
	// vitePlain is a port written as a plain number. An expression, such as one that reads the environment, isn't one.
	vitePlain = regexp.MustCompile(`(?:^|[\s,])port\s*:\s*(\d{2,5})\s*(?:,|$)`)
)

// vitePort is server.port in a Vite config, when it is a plain number and the only one there.
func vitePort(src string) int {
	code := blank(src)
	var ports []int
	for _, at := range viteServer.FindAllStringIndex(code, -1) {
		// Only what is directly in server: its hmr and proxy have ports of their own.
		var own strings.Builder
		depth := 1
		for _, c := range code[at[1]:] {
			switch c {
			case '{', '[', '(':
				depth++
			case '}', ']', ')':
				depth--
			}
			if depth == 0 {
				break
			}
			if depth == 1 {
				own.WriteRune(c)
			}
		}
		for _, p := range portsIn(vitePlain, own.String()) {
			if !slices.Contains(ports, p) {
				ports = append(ports, p)
			}
		}
	}
	if len(ports) != 1 {
		return 0
	}
	return ports[0]
}

// blank replaces the comments and the text of strings in JavaScript with spaces, so a brace or a
// port inside one isn't taken for code.
func blank(src string) string {
	out := []byte(src)
	for i := 0; i < len(out); {
		var end int
		switch rest := src[i:]; {
		case strings.HasPrefix(rest, "//"):
			if end = strings.IndexByte(rest, '\n'); end < 0 {
				end = len(rest)
			}
			end += i
		case strings.HasPrefix(rest, "/*"):
			if end = strings.Index(rest[2:], "*/"); end < 0 {
				end = len(rest) - 4
			}
			end += i + 4
		case rest[0] == '"' || rest[0] == '\'' || rest[0] == '`':
			for end = i + 1; end < len(src) && src[end] != rest[0]; end++ {
				if src[end] == '\\' {
					end++
				}
			}
			end++
		default:
			i++
			continue
		}
		for end = min(end, len(out)); i < end; i++ {
			out[i] = ' '
		}
	}
	return string(out)
}
