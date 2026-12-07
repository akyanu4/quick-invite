@echo off
rem Starts the HD worker every time you sign in to Windows (a shortcut in your Startup folder; no admin rights needed).
setlocal
set "TARGET=%~dp0Start HD worker.cmd"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup') + '\Quick Invite HD worker.lnk');" ^
  "$s.TargetPath = $env:TARGET; $s.WorkingDirectory = (Split-Path $env:TARGET); $s.WindowStyle = 7; $s.Description = 'Quick Invite HD worker'; $s.Save()"
if errorlevel 1 (
  echo Could not create the shortcut.
  pause
  exit /b 1
)
echo.
echo Done: the HD worker now starts (minimised) whenever you sign in to Windows.
echo.
echo A sleeping PC cannot make videos. Windows can be told not to sleep while it is plugged in.
choice /c YN /m "Keep this PC awake while plugged in"
if errorlevel 2 goto start
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
echo Sleep while plugged in: off. (The screen can still turn off.)
:start
echo.
choice /c YN /m "Start the HD worker now"
if errorlevel 2 exit /b 0
start "Quick Invite HD worker" /min "%TARGET%"
echo Started. If a worker was already running, the new window closes by itself.
timeout /t 5 >nul
