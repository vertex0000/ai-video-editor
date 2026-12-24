@echo off
rem Puts the AI Video Editor panel into After Effects 2024, 2025 and 2026. Double-click it once.
setlocal
cd /d "%~dp0"
set "TO=%APPDATA%\Adobe\CEP\extensions\com.vertex.aivideoeditor"
if not exist "%~dp0..\docs\ae\index.html" goto unzip

echo Copying the panel...
if exist "%TO%" rmdir /s /q "%TO%"
xcopy /e /i /q /y "%~dp0CSXS" "%TO%\CSXS" >nul || goto failed
for %%f in (index.html shell.js host.jsx) do copy /y "%~dp0%%f" "%TO%\" >nul || goto failed
xcopy /e /i /q /y "%~dp0..\docs\ae" "%TO%\web\ae" >nul || goto failed
copy /y "%~dp0..\docs\*.js" "%TO%\web\" >nul || goto failed

echo Allowing panels that are not from the Adobe store...
for %%v in (11 12 13) do reg add "HKCU\Software\Adobe\CSXS.%%v" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul || goto failed

echo.
echo Done. Close After Effects if it is open, start it again,
echo then choose: Window ^> Extensions ^> AI Video Editor
echo.
pause
exit /b 0

:unzip
echo Unzip the whole ZIP file first, then double-click this file in the unzipped folder.
pause
exit /b 1

:failed
echo Something went wrong. Take a picture of this window and send it to Claude.
pause
exit /b 1
