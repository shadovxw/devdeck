// Package mocks holds testify mocks for the tracker's file storage. It replaces
// Mattermost's filestore/mocks package, which the ported app tests used, with the
// same type and method names so those tests run unchanged.
package mocks

import (
	"io"

	"github.com/stretchr/testify/mock"
)

// ReadCloseSeeker is a mock readable, seekable, closable file.
type ReadCloseSeeker struct {
	mock.Mock
}

func (m *ReadCloseSeeker) Read(p []byte) (int, error) {
	ret := m.Called(p)
	return ret.Int(0), ret.Error(1)
}

func (m *ReadCloseSeeker) Seek(offset int64, whence int) (int64, error) {
	ret := m.Called(offset, whence)
	return ret.Get(0).(int64), ret.Error(1)
}

func (m *ReadCloseSeeker) Close() error {
	return m.Called().Error(0)
}

// ReadCloseSeekerIface is what FileBackend.Reader returns.
type ReadCloseSeekerIface = interface {
	io.ReadCloser
	io.Seeker
}

// FileBackend is a mock file store. Return values may be given as values or,
// as mockery-generated mocks allow, as functions of the arguments.
type FileBackend struct {
	mock.Mock
}

func (m *FileBackend) Reader(path string) (ReadCloseSeekerIface, error) {
	ret := m.Called(path)
	var r ReadCloseSeekerIface
	switch v := ret.Get(0).(type) {
	case func(string) ReadCloseSeekerIface:
		r = v(path)
	case ReadCloseSeekerIface:
		r = v
	}
	return r, errorOf(ret, 1, path)
}

func (m *FileBackend) FileExists(path string) (bool, error) {
	ret := m.Called(path)
	var ok bool
	switch v := ret.Get(0).(type) {
	case func(string) bool:
		ok = v(path)
	case bool:
		ok = v
	}
	return ok, errorOf(ret, 1, path)
}

func (m *FileBackend) CopyFile(oldPath, newPath string) error {
	ret := m.Called(oldPath, newPath)
	if f, ok := ret.Get(0).(func(string, string) error); ok {
		return f(oldPath, newPath)
	}
	return ret.Error(0)
}

func (m *FileBackend) MoveFile(oldPath, newPath string) error {
	ret := m.Called(oldPath, newPath)
	if f, ok := ret.Get(0).(func(string, string) error); ok {
		return f(oldPath, newPath)
	}
	return ret.Error(0)
}

func (m *FileBackend) WriteFile(fr io.Reader, path string) (int64, error) {
	ret := m.Called(fr, path)
	var n int64
	switch v := ret.Get(0).(type) {
	case func(io.Reader, string) int64:
		n = v(fr, path)
	case int64:
		n = v
	}
	if f, ok := ret.Get(1).(func(io.Reader, string) error); ok {
		return n, f(fr, path)
	}
	return n, ret.Error(1)
}

func (m *FileBackend) RemoveFile(path string) error {
	ret := m.Called(path)
	if f, ok := ret.Get(0).(func(string) error); ok {
		return f(path)
	}
	return ret.Error(0)
}

func errorOf(ret mock.Arguments, i int, path string) error {
	if f, ok := ret.Get(i).(func(string) error); ok {
		return f(path)
	}
	return ret.Error(i)
}
