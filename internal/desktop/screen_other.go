//go:build desktop && !windows

package desktop

// workArea is only read on Windows; elsewhere the saved size is used as it is.
func workArea() Size { return Size{} }
