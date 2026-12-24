@echo off
rem Puts the AI Video Editor panel into After Effects 2024 to 2027. Double-click it once.
setlocal
cd /d "%~dp0"
set "TO=%APPDATA%\Adobe\CEP\extensions\com.vertex.aivideoeditor"
if not exist "%~dp0panel\META-INF\signatures.xml" goto unzip

echo Copying the panel...
if exist "%TO%" rmdir /s /q "%TO%"
if exist "%TO%" goto running
xcopy /e /i /h /q /y "%~dp0panel" "%TO%" >nul
if errorlevel 1 goto failed
if not exist "%TO%\META-INF\signatures.xml" goto failed

echo Allowing panels that are not from the Adobe store...
rem 11 is for After Effects 2024, 14 and 15 were needed for 2027
for %%v in (11 12 13 14 15) do reg add "HKCU\Software\Adobe\CSXS.%%v" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
reg query "HKCU\Software\Adobe\CSXS.15" /v PlayerDebugMode >nul
if errorlevel 1 goto failed

echo.
echo Done. Close After Effects if it is open, start it again, then choose:
echo Window ^> Extensions ^> AI Video Editor
echo.
pause
exit /b 0

:unzip
echo Unzip the whole ZIP file first, then double-click this file in the unzipped folder.
pause
exit /b 1

:running
echo The old panel is in use. Save your work, close After Effects, then double-click this file again.
pause
exit /b 1

:failed
echo Something went wrong. Take a picture of this window before you close it.
pause
exit /b 1
