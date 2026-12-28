; Makes the installer from the folder that build.ps1 filled. It installs for one user, so it needs no administrator.
[Setup]
AppId=ai-video-editor-vertex0000
AppName=AI Video Editor
AppVersion={#Version}
AppPublisher=vertex0000
AppPublisherURL=https://github.com/vertex0000/ai-video-editor
DefaultDirName={localappdata}\Programs\AI Video Editor
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\dist
OutputBaseFilename=AI-Video-Editor-Setup
SetupIconFile=plane.ico
UninstallDisplayIcon={app}\plane.ico
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
CloseApplications=force

[InstallDelete]
; files that a new version no longer has
Type: filesandordirs; Name: "{app}\Lib"
Type: files; Name: "{app}\icon.ico"
; the starter that setup-windows.bat made; the program takes its place under the same name
Type: files; Name: "{userdesktop}\AI Video Editor.bat"

[Files]
Source: "..\build\app\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{userdesktop}\AI Video Editor"; Filename: "{app}\pythonw.exe"; Parameters: "-m ai_video_editor.app"; WorkingDir: "{app}"; IconFilename: "{app}\plane.ico"; AppUserModelID: "vertex0000.ai-video-editor"
Name: "{userprograms}\AI Video Editor"; Filename: "{app}\pythonw.exe"; Parameters: "-m ai_video_editor.app"; WorkingDir: "{app}"; IconFilename: "{app}\plane.ico"; AppUserModelID: "vertex0000.ai-video-editor"

[Run]
Filename: "{app}\pythonw.exe"; Parameters: "-m ai_video_editor.app"; WorkingDir: "{app}"; Description: "Open AI Video Editor"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
