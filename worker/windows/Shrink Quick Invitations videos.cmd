@echo off
rem Makes the Quick Invitations app's finished videos smaller, in place (same links). Safe to stop any time
rem (close this window) and run again: it continues where it stopped. Log: worker\logs\shrink.log
cd /d "%~dp0.."
echo Shrinking Quick Invitations videos (up to 8 hours, leaving CPU for the HD worker)...
node tools\shrink-videos.mjs --hours 8 --threads 2
echo.
pause
