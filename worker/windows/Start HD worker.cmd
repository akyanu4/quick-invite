@echo off
rem Quick Invite HD worker: gets the latest code, builds the studio, runs the worker.
rem The worker restarts itself after updates and crashes; if it still ends (no network at start-up, for example),
rem this window starts it again after a minute. Close the window to stop the worker.
title Quick Invite HD worker
cd /d "%~dp0..\.."
:loop
echo.
echo [%date% %time%] Updating and starting the HD worker...
git pull --ff-only
call npm.cmd run build
cd worker
set AUTO_UPDATE=1
node worker.mjs
set CODE=%errorlevel%
cd ..
if "%CODE%"=="3" (
  echo Another HD worker is already running on this PC. This window can be closed.
  timeout /t 15 >nul
  exit /b 0
)
echo [%date% %time%] The worker stopped (code %CODE%). Starting it again in 60 seconds. Close this window to stop it.
timeout /t 60 /nobreak >nul
goto loop
