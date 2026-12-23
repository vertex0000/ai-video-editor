@echo off
rem Sets up AI Video Editor on Windows. Double-click it once. It can be run again to update.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "HOME_DIR=%LOCALAPPDATA%\ai-video-editor"
set "CHECK=import sys; sys.exit(sys.version_info < (3, 10))"

echo.
echo [1/4] Python
set "PY="
py -3 -c "%CHECK%" >nul 2>nul && set "PY=py -3"
if not defined PY python -c "%CHECK%" >nul 2>nul && set "PY=python"
if not defined PY (
  winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
  set PY="%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
)
%PY% -c "%CHECK%" || goto failed

echo.
echo [2/4] The editor. This downloads about 200 MB the first time.
if not exist "%HOME_DIR%\Scripts\python.exe" %PY% -m venv "%HOME_DIR%" || goto failed
"%HOME_DIR%\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check --upgrade --force-reinstall --no-deps . || goto failed
"%HOME_DIR%\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check . || goto failed

echo.
echo [3/4] Claude Code, which lets Claude edit by itself
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
where claude >nul 2>nul || powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex"
where claude >nul 2>nul || goto noclaude
call claude auth status >nul 2>nul || call claude auth login
goto connect
:noclaude
echo Claude Code could not be installed. The editor still works through the Claude app.

:connect
echo.
echo [4/4] Claude app and desktop starter
"%HOME_DIR%\Scripts\python.exe" -m ai_video_editor setup || goto failed
echo.
echo All done. Double-click "AI Video Editor" on your desktop.
pause
exit /b 0

:failed
echo.
echo Something went wrong. Take a picture of this window and send it to Claude.
pause
exit /b 1
