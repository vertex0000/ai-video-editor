# Builds dist\AI-Video-Editor-Setup.exe. Needs Windows, Python 3.12 (64 bit) and Inno Setup 6. GitHub runs it, see windows-app.yml.
# The program is Python's own signed pythonw.exe with the editor beside it, so nothing has to be installed first.
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Set-Location "$PSScriptRoot\.."
$python = "3.12.10"  # the last 3.12 that python.org offers as a ready-made folder
$app = "build\app"
if (Test-Path build) { Remove-Item build -Recurse -Force }
New-Item -ItemType Directory $app | Out-Null

Invoke-WebRequest "https://www.python.org/ftp/python/$python/python-$python-embed-amd64.zip" -OutFile build\python.zip
Expand-Archive build\python.zip $app
Set-Content "$app\python312._pth" "python312.zip`n.`nLib\site-packages`nLib\site-packages\win32`nLib\site-packages\win32\lib"  # the last two for pywin32, whose .pth file is not read here

python -m pip install --disable-pip-version-check --target "$app\Lib\site-packages" ".[app]"
Remove-Item "$app\Lib\site-packages\bin" -Recurse -ErrorAction SilentlyContinue
# the speech AI needs these; not every computer has them
Copy-Item "$env:SystemRoot\System32\msvcp140.dll", "$env:SystemRoot\System32\msvcp140_1.dll" $app
Copy-Item windows\icon.ico $app

$version = python -c "import tomllib; print(tomllib.load(open('pyproject.toml', 'rb'))['project']['version'])"
$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
& $iscc /Q "/DVersion=$version" windows\installer.iss
Get-Item dist\*.exe | Select-Object Name, Length
