; Inno Setup script - per-machine install of Music ABC into Program Files.
; Build via build.ps1 (it runs PyInstaller first and passes /DAppVersion), or:
;   ISCC.exe /DAppVersion=0.1.1 installer\MusicABC.iss
; Deliberately no file association and no registry entries beyond Inno's own uninstall record.
; Uninstall removes only the files under {app}. The learner's workspace (Documents\Music ABC) and the
; per-user data in %APPDATA%\MusicABC and %LOCALAPPDATA%\MusicABC are never touched.

#define AppName      "Music ABC"
#define AppExe       "MusicABC.exe"
#ifndef AppVersion
  #define AppVersion "0.1.1"
#endif

[Setup]
AppId={{65F2F1A4-1DA2-484E-85DA-E3D19BF42DC8}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=geocarlos
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
; All users: require elevation and install per machine.
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\dist\installer
OutputBaseFilename=MusicABC-Setup-{#AppVersion}
SetupIconFile=..\src\music_abc\assets\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\dist\MusicABC\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion isreadme
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion
; The offline sound bank is rendered from GeneralUser GS; its license travels with the app.
Source: "GeneralUser-GS-LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent runasoriginaluser

[Code]
// The app renders with Microsoft Edge WebView2 (preinstalled on Windows 11, usually on Windows 10).
function WebView2Installed(): Boolean;
var
  Version: String;
begin
  Result :=
    (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) and (Version <> '') and (Version <> '0.0.0.0')) or
    (RegQueryStringValue(HKLM, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) and (Version <> '') and (Version <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) and (Version <> '') and (Version <> '0.0.0.0'));
end;

function InitializeSetup(): Boolean;
var
  ErrCode: Integer;
begin
  Result := True;
  // Silent installs never prompt or open a browser: they continue, and the app reports the missing runtime.
  if (not WizardSilent()) and (not WebView2Installed()) then
  begin
    if MsgBox('Music ABC requires the Microsoft Edge WebView2 Runtime, which was not found.' + #13#10#13#10 +
              'Open the download page now? (Setup will continue; install the runtime before launching the app.)',
              mbConfirmation, MB_YESNO) = IDYES then
      ShellExec('open', 'https://developer.microsoft.com/microsoft-edge/webview2/', '', '', SW_SHOWNORMAL, ewNoWait, ErrCode);
  end;
end;
