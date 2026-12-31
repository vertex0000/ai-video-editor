# Installs the app as a user would, lets test.py use it, then does the same over an older version. Only for the build machine: it changes the computer.
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Set-Location "$PSScriptRoot\.."
$out = New-Item -ItemType Directory -Force build\test
$app = "$env:LOCALAPPDATA\Programs\AI Video Editor"
$new = python -c "import tomllib; print(tomllib.load(open('pyproject.toml', 'rb'))['project']['version'])"
function Install($setup, $log) {
  $run = Start-Process $setup "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG=$out\$log.txt" -Wait -PassThru
  if ($run.ExitCode) { throw "$setup ended with $($run.ExitCode)" }
}
function Version { & "$app\python.exe" -c "from importlib.metadata import version; print(version('ai-video-editor'))" }

# a voice, spoken by Windows; a recorded Hindi sentence (Google FLEURS, hi_in, CC BY 4.0); a beat without words
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile("$out\voice.wav")
$voice.Speak("Please cut the pauses and make this video short.")
$voice.SetOutputToWaveFile("$out\talk.wav")
$voice.Speak("Welcome to the video editor. Most people cut their videos by hand, and it takes them the whole day. This program listens to every word and looks at every picture. Then it takes the long pauses out, writes the captions, and puts sounds where they belong. You only say what you want to have, and you can change everything later.")
$voice.Dispose()
python -m pip install --quiet --disable-pip-version-check playwright imageio-ffmpeg pillow
$ffmpeg = python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
& $ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=25" -i "$out\talk.wav" -shortest -pix_fmt yuv420p "$out\talk.mp4"
& $ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=25" -i windows\hindi.ogg -shortest -pix_fmt yuv420p "$out\hindi.mp4"
& $ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=25" -f lavfi -i "aevalsrc='0.7*sin(2*PI*60*mod(t,0.5))*exp(-25*mod(t,0.5))+0.05*sin(2*PI*220*t)':d=12" -shortest -pix_fmt yuv420p "$out\music.mp4"
& $ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=25" -t 8 -pix_fmt yuv420p "$out\mute.mp4"

Install dist\AI-Video-Editor-Setup.exe "install"
if (-not (Test-Path "$([Environment]::GetFolderPath('Desktop'))\AI Video Editor.lnk")) { throw "No icon on the desktop" }
if ((Version) -ne $new) { throw "Not the new version" }
python windows/test.py $out

# the installer that Shivam got first, then the new one while the old app is open
Start-Process "$app\unins000.exe" "/VERYSILENT /SUPPRESSMSGBOXES" -Wait
if (Test-Path "$app\pythonw.exe") { throw "Uninstalling left the app behind" }
curl.exe -sSfL -H "Authorization: Bearer $env:GH_TOKEN" -o build\old.zip "https://api.github.com/repos/vertex0000/ai-video-editor/actions/artifacts/$env:OLD_INSTALLER/zip"
Expand-Archive build\old.zip build\old
Install (Get-ChildItem build\old\*.exe).FullName "install-old"
Write-Host "old version: $(Version)"
$open = Start-Process "$app\pythonw.exe" "-m ai_video_editor.app" -WorkingDirectory $app -PassThru
Start-Sleep 12
if ($open.HasExited) { throw "The old version did not start" }
Install dist\AI-Video-Editor-Setup.exe "install-over"
if ((Version) -ne $new) { throw "The old version is still there" }
if (-not $open.HasExited) { throw "The old app still runs" }
python windows/test.py $out again
