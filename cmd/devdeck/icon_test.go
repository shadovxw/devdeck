package main

import (
	"debug/pe"
	"encoding/binary"
	"slices"
	"testing"
)

// Wails loads the window's icon as resource 3 (winc.AppIconID) and its window class's icon as
// 32512 (IDI_APPLICATION). Under other numbers the Windows taskbar preview and Alt+Tab show no
// logo (scripts/make-syso.mjs sets them).
func TestWindowIconIDs(t *testing.T) {
	f, err := pe.Open("rsrc_windows_amd64.syso")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	rsrc, err := f.Section(".rsrc").Data()
	if err != nil {
		t.Fatal(err)
	}
	// A resource directory: a 16-byte header ending in two entry counts, then (id, offset) pairs.
	dir := func(off uint32) (entries [][2]uint32) {
		le := binary.LittleEndian
		n := int(le.Uint16(rsrc[off+12:])) + int(le.Uint16(rsrc[off+14:]))
		for i := range n {
			e := rsrc[int(off)+16+i*8:]
			entries = append(entries, [2]uint32{le.Uint32(e), le.Uint32(e[4:]) &^ (1 << 31)})
		}
		return entries
	}
	const groupIcon = 14
	for _, kind := range dir(0) {
		if kind[0] != groupIcon {
			continue
		}
		var ids []uint32
		for _, icon := range dir(kind[1]) {
			ids = append(ids, icon[0])
		}
		if want := []uint32{3, 32512}; !slices.Equal(ids, want) {
			t.Fatalf("icon resource ids = %v, want %v", ids, want)
		}
		return
	}
	t.Fatal("no icon in the resource file")
}
