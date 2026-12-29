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
# the AI that takes noise out of the sound (DeepFilterNet3, MIT or Apache 2.0), see noise.py
$noise = "https://raw.githubusercontent.com/Rikorose/DeepFilterNet/7b14b895fe7fc42cab72b4a4c1e49c982bd6404b"
$to = "$app\Lib\site-packages\ai_video_editor\noise_ai"
New-Item -ItemType Directory build\noise, $to | Out-Null
Invoke-WebRequest "$noise/models/DeepFilterNet3_onnx.tar.gz" -OutFile build\noise.tar.gz
if ((Get-FileHash build\noise.tar.gz -Algorithm SHA256).Hash -ne "C94D91F70911001C946E0FABB4AA9ADC37045F45A03B56008CB0C8244CB63616") { throw "The noise AI is not the file it should be" }
& "$env:SystemRoot\System32\tar.exe" -xzf build\noise.tar.gz -C build\noise
Get-ChildItem build\noise -Recurse -Filter *.onnx | Copy-Item -Destination $to
Invoke-WebRequest "$noise/LICENSE-MIT" -OutFile "$to\LICENSE-MIT"
# the AI that finds faces, 1.2 MB (Ultra-Light-Fast-Generic-Face-Detector-1MB, MIT), see room.py
$faces = "https://raw.githubusercontent.com/Linzaer/Ultra-Light-Fast-Generic-Face-Detector-1MB/master"
$to = "$app\Lib\site-packages\ai_video_editor\face_ai"
New-Item -ItemType Directory $to | Out-Null
Invoke-WebRequest "$faces/models/onnx/version-RFB-320.onnx" -OutFile "$to\face.onnx"
if ((Get-FileHash "$to\face.onnx" -Algorithm SHA256).Hash -ne "34CD7E60AEFF28744C657DE7A3DC64E872D506741DE66987F3426F2B79F88017") { throw "The face AI is not the file it should be" }
Invoke-WebRequest "$faces/LICENSE" -OutFile "$to\LICENSE"
# the speech AI needs these; not every computer has them
Copy-Item "$env:SystemRoot\System32\msvcp140.dll", "$env:SystemRoot\System32\msvcp140_1.dll" $app
Copy-Item windows\plane.ico $app

$version = python -c "import tomllib; print(tomllib.load(open('pyproject.toml', 'rb'))['project']['version'])"
$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
& $iscc /Q "/DVersion=$version" windows\installer.iss
Get-Item dist\*.exe | Select-Object Name, Length
