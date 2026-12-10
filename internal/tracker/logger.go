package tracker

import (
	"bufio"
	"bytes"
	"encoding/json"

	"github.com/mattermost/mattermost/server/public/shared/mlog"
	"github.com/rs/zerolog"
)

// newLogger returns the Mattermost logger the ported code expects, with its
// records forwarded to devdeck's zerolog logger. Debug and trace are not forwarded.
func newLogger(log zerolog.Logger) (*mlog.Logger, error) {
	l, err := mlog.NewLogger()
	if err != nil {
		return nil, err
	}
	w := &zerologWriter{log: log.With().Str("component", "tracker").Logger()}
	if err := mlog.AddWriterTarget(l, w, true, mlog.LvlInfo, mlog.LvlWarn, mlog.LvlError, mlog.LvlCritical, mlog.LvlFatal); err != nil {
		_ = l.Shutdown()
		return nil, err
	}
	return l, nil
}

// zerologWriter turns mlog's JSON lines into zerolog events.
type zerologWriter struct {
	log zerolog.Logger
}

func (w *zerologWriter) Write(p []byte) (int, error) {
	sc := bufio.NewScanner(bytes.NewReader(p))
	sc.Buffer(make([]byte, 0, 64*1024), 1<<20)
	for sc.Scan() {
		line := sc.Bytes()
		var rec map[string]any
		if err := json.Unmarshal(line, &rec); err != nil {
			w.log.Info().Msg(string(line))
			continue
		}
		level, _ := rec["level"].(string)
		msg, _ := rec["msg"].(string)
		delete(rec, "level")
		delete(rec, "msg")
		delete(rec, "timestamp")
		ev := w.log.Info()
		switch level {
		case "warn":
			ev = w.log.Warn()
		case "error", "critical", "fatal":
			ev = w.log.Error()
		}
		ev.Fields(rec).Msg(msg)
	}
	return len(p), nil
}
