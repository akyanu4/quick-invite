@echo off
rem Stops the HD worker from starting with Windows. A worker already running keeps running until you close its window.
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Quick Invite HD worker.lnk" 2>nul
echo The HD worker will no longer start with Windows.
timeout /t 5 >nul
