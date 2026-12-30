package flow

import (
	"os"
	"strings"
	"sync"

	"github.com/shadovxw/devdeck/internal/logs"
)

// maxOutput is how much of the end of a step's output is kept.
const maxOutput = 64 << 10

const cutNote = "… the start of the output was left out\n"

// output collects what a step prints, with secrets masked, and keeps the end of it.
type output struct {
	mu  sync.Mutex
	red logs.Redactor
	buf string
	cut bool
}

func newOutput() *output {
	o := &output{}
	o.red.SetEnv(os.Environ()) // a step inherits these, so it can print them
	return o
}

func (o *output) add(line string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.buf += o.red.Redact(logs.Clean(line)) + "\n"
	if len(o.buf) > 2*maxOutput { // cut now and then, not at every line
		o.trim()
	}
}

func (o *output) trim() {
	if len(o.buf) <= maxOutput {
		return
	}
	rest := o.buf[len(o.buf)-maxOutput:]
	if _, whole, ok := strings.Cut(rest, "\n"); ok && whole != "" {
		rest = whole
	}
	o.buf, o.cut = strings.ToValidUTF8(rest, ""), true
}

func (o *output) String() string {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.trim()
	if o.cut {
		return cutNote + o.buf
	}
	return o.buf
}
