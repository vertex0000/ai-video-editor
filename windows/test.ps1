# Installs the app as a user would, then lets test.py use it. Only for the build machine: it changes the computer.
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Set-Location "$PSScriptRoot\.."
$out = New-Item -ItemType Directory -Force build\test
Start-Process dist\AI-Video-Editor-Setup.exe "/VERYSILENT /SUPPRESSMSGBOXES /LOG=$out\install.txt" -Wait
if (-not (Test-Path "$([Environment]::GetFolderPath('Desktop'))\AI Video Editor.lnk")) { throw "No icon on the desktop" }

# a short talking video, spoken by Windows
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile("$out\voice.wav")
$voice.Speak("Welcome to the video editor. This is a short test of the speech.")
$voice.Dispose()
python -m pip install --quiet --disable-pip-version-check playwright imageio-ffmpeg pillow
$ffmpeg = python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
& $ffmpeg -v error -y -f lavfi -i "testsrc2=s=640x360:r=25" -i "$out\voice.wav" -shortest -pix_fmt yuv420p "$out\talk.mp4"
python windows/test.py $out
