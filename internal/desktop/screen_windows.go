//go:build desktop

package desktop

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

// workArea is the main screen without the taskbar, in scaled units, or zero when it
// can't be read. It is asked of Windows directly because it is needed before there is
// a window, and Wails can only describe screens once there is one.
func workArea() Size {
	user32, shcore := windows.NewLazySystemDLL("user32.dll"), windows.NewLazySystemDLL("shcore.dll")
	fromPoint, monitorInfo := user32.NewProc("MonitorFromPoint"), user32.NewProc("GetMonitorInfoW")
	monitorDpi := shcore.NewProc("GetDpiForMonitor")
	if fromPoint.Find() != nil || monitorInfo.Find() != nil || monitorDpi.Find() != nil {
		return Size{}
	}
	const toPrimary = 1 // MONITOR_DEFAULTTOPRIMARY; the point 0,0 is passed as one zero
	monitor, _, _ := fromPoint.Call(0, toPrimary)
	type rect struct{ Left, Top, Right, Bottom int32 }
	info := struct {
		size          uint32
		monitor, work rect
		flags         uint32
	}{}
	info.size = uint32(unsafe.Sizeof(info))
	if ok, _, _ := monitorInfo.Call(monitor, uintptr(unsafe.Pointer(&info))); ok == 0 { // #nosec G103 -- a Win32 out parameter
		return Size{}
	}
	// The screen's own scale as it is now, which is what Wails sizes the window with. A
	// process that isn't DPI aware gets an area already scaled, and 96 here; either
	// way this gives scaled units.
	const effective = 0 // MDT_EFFECTIVE_DPI
	var dpiX, dpiY uint32
	if failed, _, _ := monitorDpi.Call(monitor, effective, uintptr(unsafe.Pointer(&dpiX)), uintptr(unsafe.Pointer(&dpiY))); failed != 0 || dpiX == 0 || dpiY == 0 { // #nosec G103 -- Win32 out parameters
		return Size{}
	}
	return Size{
		Width:  int(info.work.Right-info.work.Left) * 96 / int(dpiX),
		Height: int(info.work.Bottom-info.work.Top) * 96 / int(dpiY),
	}
}
