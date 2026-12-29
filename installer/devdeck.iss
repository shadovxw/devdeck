; devdeck installer (Inno Setup 6). Built by `mise run package` (scripts/package.ps1), which
; passes the version: ISCC /DAppVersion=1.2.3 installer\devdeck.iss
#ifndef AppVersion
  #define AppVersion "0.0.0-dev"
#endif
#define AppExe "devdeck.exe"
; Names the window lock of the devdeck on the default address (internal/desktop, instanceKey; a
; Go test keeps the two the same). Wails adds the "wails-app-" and the endings used below.
#ifndef InstanceKey
  #define InstanceKey "com.shadovxw.devdeck.127.0.0.1-7070"
#endif

[Setup]
; The id is what makes a newer installer update an installed devdeck instead of adding a second one.
AppId={{8F3B5C1E-6A27-4D0F-9B6E-2D4C7A91E0B5}
AppName=devdeck
AppVersion={#AppVersion}
AppPublisher=devdeck
AppPublisherURL=https://github.com/shadovxw/devdeck
DefaultDirName={autopf}\devdeck
DefaultGroupName=devdeck
DisableProgramGroupPage=yes
; Per user, in %LocalAppData%\Programs: no administrator prompt.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=devdeck-setup-{#AppVersion}
SetupIconFile=..\build\windows\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
; Windows can't replace a program that is running, and every Claude Code session keeps a
; "devdeck mcp" running. So [Code] closes the window itself and moves the old program aside;
; Windows' Restart Manager can't close those connectors and must not try.
CloseApplications=no
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts:"
Name: "autostart"; Description: "Start devdeck when I &sign in to Windows"; GroupDescription: "Startup:"; Flags: unchecked
Name: "addtopath"; Description: "Add devdeck to my &PATH, to use devdeck in a terminal (devdeck status, devdeck up)"; GroupDescription: "Command line:"; Flags: unchecked
Name: "claude"; Description: "Connect devdeck to &Claude Code, so Claude can read your stacks and logs (you choose what on the Claude access page)"; GroupDescription: "Claude Code:"; Flags: unchecked

[Files]
Source: "..\dist\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\devdeck"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\devdeck"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "devdeck"; ValueData: """{app}\{#AppExe}"""; Tasks: autostart; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Environment"; ValueType: expandsz; ValueName: "Path"; ValueData: "{olddata};{app}"; Tasks: addtopath; Check: NeedsAddPath(ExpandConstant('{app}'))

[Run]
; Needs Claude Code's "claude" program on the PATH; when it isn't, nothing is connected and the Doctor page says so.
Filename: "{app}\{#AppExe}"; Parameters: "mcp install"; Tasks: claude; Flags: runhidden waituntilterminated; StatusMsg: "Connecting devdeck to Claude Code..."
Filename: "{app}\{#AppExe}"; Description: "Open devdeck"; Flags: nowait postinstall skipifsilent
; A silent install is an update started by devdeck itself, which quit first: start it again.
Filename: "{app}\{#AppExe}"; Flags: nowait skipifnotsilent

[UninstallRun]
; Takes the connector out of Claude Code, so it doesn't point at a program that is gone.
Filename: "{app}\{#AppExe}"; Parameters: "mcp uninstall"; Flags: runhidden waituntilterminated; RunOnceId: "ClaudeConnectorRemove"

[UninstallDelete]
Type: files; Name: "{app}\devdeck.old-*.exe"

[Code]
const
  WM_CLOSE = $0010;
  // How long the open devdeck gets to stop its stacks and quit.
  QuitTimeoutMs = 90000;
  // The Microsoft Edge WebView2 runtime shows devdeck's window. Windows 11 has it.
  WebView2Key = 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  WebView2Bootstrapper = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';

var
  // Where the program that was installed before is, while this install isn't finished.
  MovedAside: String;

function FindWindowEx(Parent, After: HWND; ClassName: String; Title: Longint): HWND;
  external 'FindWindowExW@user32.dll stdcall';
function GetWindowThreadProcessId(Wnd: HWND; var ProcessId: DWORD): DWORD;
  external 'GetWindowThreadProcessId@user32.dll stdcall';

function DevdeckOpen: Boolean;
begin
  Result := CheckForMutexes('wails-app-{#InstanceKey}sim');
end;

// Closes devdeck's window as its close button does. The hidden window of the lock says which
// process it is, so another program (or a development build) is never closed.
procedure CloseWindow;
var
  lock, wnd: HWND;
  pid, owner: DWORD;
begin
  lock := FindWindowByClassName('wails-app-{#InstanceKey}-sic');
  if lock = 0 then Exit;
  GetWindowThreadProcessId(lock, pid);
  wnd := FindWindowEx(0, 0, 'wailsWindow', 0);
  while wnd <> 0 do begin
    GetWindowThreadProcessId(wnd, owner);
    if owner = pid then PostMessage(wnd, WM_CLOSE, 0, 0);
    wnd := FindWindowEx(0, wnd, 'wailsWindow', 0);
  end;
end;

// Closes devdeck and waits until its process is gone: while it is there, a new devdeck only
// brings the old one forward. After an update from inside devdeck it is already quitting.
function QuitDevdeck: Boolean;
var
  waited: Integer;
begin
  waited := 0;
  if DevdeckOpen then CloseWindow;
  while DevdeckOpen and (waited < QuitTimeoutMs) do begin
    Sleep(250);
    waited := waited + 250;
  end;
  Result := not DevdeckOpen;
  Log(Format('devdeck closed: %d (waited %d ms)', [Ord(Result), waited]));
end;

// Deletes the old programs that nothing runs any more; one still in use stays for next time.
procedure DeleteOldPrograms;
var
  f: TFindRec;
begin
  if not FindFirst(ExpandConstant('{app}\devdeck.old-*.exe'), f) then Exit;
  try
    repeat
      if DeleteFile(ExpandConstant('{app}\') + f.Name) then
        Log('Deleted ' + f.Name)
      else
        Log('Still in use, left for later: ' + f.Name);
    until not FindNext(f);
  finally
    FindClose(f);
  end;
end;

// Windows lets a running program be renamed, so what runs it (Claude Code's connectors) goes on
// undisturbed with the old version, and the new one takes its place.
procedure MoveProgramAside;
var
  exe, old: String;
begin
  exe := ExpandConstant('{app}\{#AppExe}');
  if not FileExists(exe) then Exit;
  old := ExpandConstant('{app}\devdeck.old-') + GetDateTimeString('yyyymmddhhnnss', #0, #0) + '.exe';
  if RenameFile(exe, old) then begin
    MovedAside := old;
    Log('Moved the installed program to ' + old);
  end else
    Log('The installed program could not be moved aside');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if DevdeckOpen and not WizardSilent then
    if MsgBox('devdeck is open. Setup closes it to update it, which stops its running stacks.' + #13#10#13#10 + 'Continue?',
              mbConfirmation, MB_OKCANCEL) <> IDOK then begin
      Result := 'devdeck is still open, so nothing was changed.';
      Exit;
    end;
  if not QuitDevdeck then begin
    Result := 'devdeck did not close. Close it and run this setup again; nothing was changed.';
    Exit;
  end;
  DeleteOldPrograms;
  MoveProgramAside;
end;

procedure DeinitializeSetup;
begin
  // The install stopped before it finished: put the old program back.
  if (MovedAside <> '') and not FileExists(ExpandConstant('{app}\{#AppExe}')) then
    if RenameFile(MovedAside, ExpandConstant('{app}\{#AppExe}')) then
      Log('The install did not finish: the old program is back')
    else
      Log('The old program could not be put back: ' + MovedAside);
end;

function WebView2Installed: Boolean;
var
  v: String;
begin
  Result :=
    (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + WebView2Key, 'pv', v) and (v <> '') and (v <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, WebView2Key, 'pv', v) and (v <> '') and (v <> '0.0.0.0'));
end;

function NeedsAddPath(Param: String): Boolean;
var
  p: String;
begin
  if not RegQueryStringValue(HKCU, 'Environment', 'Path', p) then p := '';
  Result := Pos(';' + Lowercase(Param) + ';', ';' + Lowercase(p) + ';') = 0;
end;

procedure InstallWebView2;
var
  setup: String;
  code: Integer;
begin
  if WebView2Installed then Exit;
  try
    setup := ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe');
    DownloadTemporaryFile(WebView2Bootstrapper, 'MicrosoftEdgeWebview2Setup.exe', '', nil);
    Exec(setup, '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, code);
  except
    // No network or the install failed: say so, since devdeck's window needs it.
    MsgBox('devdeck needs the Microsoft Edge WebView2 runtime to show its window, and it could not be installed now.' + #13#10 +
           'Install it from https://developer.microsoft.com/microsoft-edge/webview2/ and start devdeck again.', mbInformation, MB_OK);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then begin
    DeleteOldPrograms;
    InstallWebView2;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  p, app: String;
  i: Integer;
begin
  // Take devdeck out of the PATH again. Its data (%AppData%\devdeck) is left alone.
  if CurUninstallStep = usUninstall then begin
    if RegQueryStringValue(HKCU, 'Environment', 'Path', p) then begin
      app := ExpandConstant('{app}');
      i := Pos(';' + Lowercase(app), Lowercase(p));
      if i > 0 then begin
        Delete(p, i, Length(app) + 1);
        RegWriteExpandStringValue(HKCU, 'Environment', 'Path', p);
      end;
    end;
  end;
end;
