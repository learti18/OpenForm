[Setup]
AppId=OpenForm.Desktop
AppName=OpenForm
AppVersion=0.2.0
AppPublisher=OpenForm contributors
AppPublisherURL=https://github.com/learti18/OpenForm
DefaultDirName={localappdata}\Programs\OpenForm
DefaultGroupName=OpenForm
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
SetupIconFile=openform.ico
UninstallDisplayIcon={app}\OpenForm.exe
LicenseFile=..\LICENSE
OutputDir=..\releases
OutputBaseFilename=OpenForm-0.2.0-Setup-x64
Compression=lzma2
SolidCompression=yes
ChangesAssociations=yes
WizardStyle=modern

[Files]
Source: "..\releases\portable\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{group}\OpenForm"; Filename: "{app}\OpenForm.exe"
Name: "{group}\Uninstall OpenForm"; Filename: "{uninstallexe}"

[Registry]
Root: HKCU; Subkey: "Software\Classes\.openform\OpenWithProgids"; ValueType: string; ValueName: "OpenForm.Document"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\OpenForm.Document"; ValueType: string; ValueData: "OpenForm document"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\OpenForm.Document\DefaultIcon"; ValueType: string; ValueData: "{app}\OpenForm.exe,0"
Root: HKCU; Subkey: "Software\Classes\OpenForm.Document\shell\open\command"; ValueType: string; ValueData: """{app}\OpenForm.exe"" ""%1"""

[Run]
Filename: "{app}\OpenForm.exe"; Description: "Launch OpenForm"; Flags: postinstall nowait skipifsilent unchecked
