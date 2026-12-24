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

echo Installing the fonts of the looks, for you only...
set "FONTS=%LOCALAPPDATA%\Microsoft\Windows\Fonts"
if not exist "%FONTS%" mkdir "%FONTS%"
cd /d "%~dp0fonts"
for %%f in (*.ttf) do if not exist "%FONTS%\%%f" copy /y "%%f" "%FONTS%\" >nul
for %%f in (*.ttf) do reg add "HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts" /v "%%~nf (TrueType)" /t REG_SZ /d "%FONTS%\%%f" /f >nul
rem Tells Windows about them now, so that nobody has to sign out first
powershell -NoProfile -Command "$g = Add-Type -Name Gdi -Namespace Fonts -PassThru -MemberDefinition '[DllImport(\"gdi32.dll\", CharSet = CharSet.Unicode)] public static extern int AddFontResourceW(string path);'; Get-ChildItem *.ttf | ForEach-Object { [void]$g::AddFontResourceW((Join-Path $env:FONTS $_.Name)) }" >nul 2>nul

echo.
echo Done. Close After Effects if it is open, start it again, then choose:
echo Window ^> Extensions ^> AI Video Editor
echo If the fonts still look wrong, restart the computer once.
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
