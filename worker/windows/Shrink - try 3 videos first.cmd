@echo off
rem Tries the shrinking on the 3 oldest Quick Invitations videos only. Their originals stay on this PC
rem (worker\logs\shrink-originals). Compare them, then run "Shrink Quick Invitations videos.cmd" for the rest,
rem or put these 3 back with: node tools\shrink-videos.mjs --restore all
cd /d "%~dp0.."
node tools\shrink-videos.mjs --limit 3 --threads 2
echo.
echo Originals: %cd%\logs\shrink-originals   (open one next to the same video in the app to compare)
pause
