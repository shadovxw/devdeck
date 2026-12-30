package doctor

import (
	"os"

	"golang.org/x/sys/windows/registry"
)

// refreshPath adds the folders that Windows gives new programs to this program's own PATH. Nothing is
// taken off it, and Windows' own setting is only read.
func refreshPath() {
	read := func(k registry.Key, path string) string {
		key, err := registry.OpenKey(k, path, registry.QUERY_VALUE)
		if err != nil {
			return ""
		}
		defer func() { _ = key.Close() }()
		v, _, err := key.GetStringValue("Path")
		if err != nil {
			return ""
		}
		if full, err := registry.ExpandString(v); err == nil {
			return full
		}
		return v
	}
	_ = os.Setenv("PATH", addToPath(os.Getenv("PATH"),
		read(registry.LOCAL_MACHINE, `SYSTEM\CurrentControlSet\Control\Session Manager\Environment`),
		read(registry.CURRENT_USER, `Environment`)))
}
