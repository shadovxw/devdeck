package doctor

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

// maxExample is the largest env example that is copied; real ones are tiny.
const maxExample = 1 << 20

// emptyKey is a line of an env file that names a key and gives it no value: "KEY=", "export KEY=”"
// or "KEY=  # what it is for".
var emptyKey = regexp.MustCompile(`^(\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=)\s*(?:""|'')?\s*(#.*)?$`)

// envAction offers to make a service's missing env file from the example next to it, asking for the
// values the example leaves empty.
func (b *builder) envAction(ctx context.Context, dir, example, target string) *Action {
	if b.in.Fixers == nil {
		return nil
	}
	text, err := readExample(dir, example)
	if err != nil {
		return nil // the advice to copy it by hand stays
	}
	a := &Action{
		Label: "Create " + target,
		Does:  fmt.Sprintf("This copies %s to %s in %s.", example, target, dir),
		run: func(_ context.Context, values map[string]string) error {
			return createEnv(dir, example, target, values)
		},
	}
	for _, key := range emptyKeys(text) {
		a.Fields = append(a.Fields, Field{Name: key, Label: key, Secret: true})
	}
	if ignored, known := b.p.GitIgnores(ctx, dir, target); known && !ignored {
		a.Warning = "Git doesn't ignore " + target + " in this repo, so a commit could include it. Add it to .gitignore."
	}
	return a
}

func readExample(dir, example string) (string, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return "", err
	}
	defer func() { _ = root.Close() }()
	f, err := root.Open(example)
	if err != nil {
		return "", err
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxExample+1))
	if err != nil {
		return "", err
	}
	if len(data) > maxExample {
		return "", errors.New("the example is too large")
	}
	return string(data), nil
}

// emptyKeys lists the keys of an env file that have no value, once each, in order.
func emptyKeys(text string) []string {
	var keys []string
	for line := range strings.SplitSeq(text, "\n") {
		if m := emptyKey.FindStringSubmatch(strings.TrimSuffix(line, "\r")); m != nil && !slices.Contains(keys, m[2]) {
			keys = append(keys, m[2])
		}
	}
	return keys
}

// fillEnv puts values into the empty keys of an env file and leaves every other line as it is.
func fillEnv(text string, values map[string]string) (string, error) {
	lines := strings.Split(text, "\n")
	for i, line := range lines {
		bare := strings.TrimSuffix(line, "\r")
		m := emptyKey.FindStringSubmatch(bare)
		if m == nil || values[m[2]] == "" {
			continue
		}
		v, err := envQuote(m[2], values[m[2]])
		if err != nil {
			return "", err
		}
		out := m[1] + v
		if m[3] != "" {
			out += " " + m[3]
		}
		lines[i] = out + line[len(bare):]
	}
	return strings.Join(lines, "\n"), nil
}

var plainValue = regexp.MustCompile(`^[A-Za-z0-9_./:@%+,=~?&-]*$`)

// envQuote writes a value so that it reads back the same. Single quotes come first: tools that fill in
// $NAME or \n do it in double quotes only.
func envQuote(key, v string) (string, error) {
	switch {
	case plainValue.MatchString(v):
		return v, nil
	case !strings.Contains(v, "'"):
		return "'" + v + "'", nil
	case !strings.ContainsAny(v, "\"$\\`"):
		return `"` + v + `"`, nil
	}
	return "", fmt.Errorf("the value of %s mixes quotes with other special characters: leave it empty here and write it in the file yourself", key)
}

// createEnv writes target from the example, with values filled in. It never writes over a file, and
// it can't leave dir. Its errors never hold a value.
func createEnv(dir, example, target string, values map[string]string) error {
	text, err := readExample(dir, example)
	if err != nil {
		return fmt.Errorf("%s couldn't be read", example)
	}
	if text, err = fillEnv(text, values); err != nil {
		return err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return errors.New("the folder couldn't be opened")
	}
	defer func() { _ = root.Close() }()
	name := filepath.FromSlash(target)
	f, err := root.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if errors.Is(err, os.ErrExist) {
		return fmt.Errorf("%s is already there, so it was left as it is", target)
	}
	if err != nil {
		return fmt.Errorf("%s couldn't be created in %s", target, dir)
	}
	_, err = f.WriteString(text)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		_ = root.Remove(name) // half a file would look like a finished one
		return fmt.Errorf("%s couldn't be written", target)
	}
	return nil
}
